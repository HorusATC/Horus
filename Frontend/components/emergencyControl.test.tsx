import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmergencyControl from "./emergencyControl";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as emergencyApi from "@/utility/api/emergency";

jest.mock("@/utility/api/emergency", () => ({
  postEmergency: jest.fn(),
}));

const postEmergency = emergencyApi.postEmergency as jest.MockedFunction<
  typeof emergencyApi.postEmergency
>;

function CallsignSetter({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function mount(callsign: string | null) {
  return render(
    <SelectedAircraftProvider>
      <CallsignSetter callsign={callsign} />
      <EmergencyControl />
    </SelectedAircraftProvider>
  );
}

describe("EmergencyControl", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    postEmergency.mockReset();
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  it("prompts to select aircraft when none is selected", () => {
    view = mount(null);
    expect(screen.getByText("EMERGENCY")).toBeInTheDocument();
    expect(
      screen.getByText("Select aircraft to set emergency flag")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "MAYDAY" })
    ).not.toBeInTheDocument();
  });

  it("posts MAYDAY for the selected aircraft", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: true,
      data: { success: true, callsign: "JAL505", emergency: "MAYDAY" },
    });
    view = mount("JAL505");

    await user.click(screen.getByRole("button", { name: "MAYDAY" }));

    await waitFor(() => {
      expect(postEmergency).toHaveBeenCalledWith("JAL505", "MAYDAY");
    });
    expect(await screen.findByText("Emergency MAYDAY")).toBeInTheDocument();
  });

  it("posts PAN_PAN when PAN PAN is clicked", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: true,
      data: { success: true, callsign: "JAL505", emergency: "PAN_PAN" },
    });
    view = mount("JAL505");

    await user.click(screen.getByRole("button", { name: "PAN PAN" }));

    await waitFor(() => {
      expect(postEmergency).toHaveBeenCalledWith("JAL505", "PAN_PAN");
    });
    expect(await screen.findByText("Emergency PAN PAN")).toBeInTheDocument();
  });

  it("posts NONE when CLEAR is clicked", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: true,
      data: { success: true, callsign: "JAL505", emergency: "NONE" },
    });
    view = mount("JAL505");

    await user.click(screen.getByRole("button", { name: "CLEAR" }));

    await waitFor(() => {
      expect(postEmergency).toHaveBeenCalledWith("JAL505", "NONE");
    });
    expect(await screen.findByText("Emergency CLEARED")).toBeInTheDocument();
  });

  it("shows a 409 alert for tower handoff conflicts", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: false,
      status: 409,
      message: "ignored body",
    });
    view = mount("JAL505");

    await user.click(screen.getByRole("button", { name: "MAYDAY" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Aircraft released from approach control");
    expect(alert).toHaveClass("text-red-400");
  });

  it("shows a 404 alert when the aircraft is missing", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: false,
      status: 404,
      message: "ignored body",
    });
    view = mount("JAL505");

    await user.click(screen.getByRole("button", { name: "MAYDAY" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Aircraft not found");
  });

  it("resets feedback when the selected callsign changes", async () => {
    const user = userEvent.setup();
    postEmergency.mockResolvedValue({
      ok: true,
      data: { success: true, callsign: "JAL505", emergency: "MAYDAY" },
    });

    function Switchable() {
      const [cs, setCs] = React.useState<string | null>("JAL505");
      return (
        <SelectedAircraftProvider>
          <CallsignSetter callsign={cs} />
          <EmergencyControl />
          <button type="button" onClick={() => setCs("ANA123")}>
            switch
          </button>
        </SelectedAircraftProvider>
      );
    }

    view = render(<Switchable />);
    await user.click(screen.getByRole("button", { name: "MAYDAY" }));
    expect(await screen.findByText("Emergency MAYDAY")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "switch" }));

    await waitFor(() => {
      expect(screen.queryByText("Emergency MAYDAY")).not.toBeInTheDocument();
    });
  });
});
