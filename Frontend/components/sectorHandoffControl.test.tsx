import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SectorHandoffControl from "./sectorHandoffControl";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as sectorHandoffApi from "@/utility/api/sectorHandoff";

jest.mock("@/utility/api/sectorHandoff", () => ({
  postSectorHandoff: jest.fn(),
}));

const postSectorHandoff =
  sectorHandoffApi.postSectorHandoff as jest.MockedFunction<
    typeof sectorHandoffApi.postSectorHandoff
  >;

function CallsignSetter({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function mockLocationFlags(flags: {
  sectorHandoff?: boolean;
  towerHandoff?: boolean;
  callsign?: string;
}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: () =>
      Promise.resolve([
        {
          callsign: flags.callsign ?? "JAL505",
          sectorHandoff: flags.sectorHandoff ?? false,
          towerHandoff: flags.towerHandoff ?? false,
        },
      ]),
  }) as unknown as typeof fetch;
}

function mount(callsign: string | null) {
  return render(
    <SelectedAircraftProvider>
      <CallsignSetter callsign={callsign} />
      <SectorHandoffControl />
    </SelectedAircraftProvider>
  );
}

describe("SectorHandoffControl", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    postSectorHandoff.mockReset();
    mockLocationFlags({});
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.restoreAllMocks();
  });

  it("prompts to select aircraft when none is selected", () => {
    view = mount(null);
    expect(screen.getByText("SECTOR HANDOFF")).toBeInTheDocument();
    expect(
      screen.getByText("Select aircraft to set sector handoff")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "HAND OFF TO SECTOR" })
    ).not.toBeInTheDocument();
  });

  it("shows IN SECTOR badge when sectorHandoff is false", async () => {
    mockLocationFlags({ sectorHandoff: false });
    view = mount("JAL505");
    expect(
      await screen.findByTestId("sector-handoff-status")
    ).toHaveTextContent("IN SECTOR");
  });

  it("shows HANDED OFF badge when sectorHandoff is true", async () => {
    mockLocationFlags({ sectorHandoff: true });
    view = mount("JAL505");
    expect(
      await screen.findByTestId("sector-handoff-status")
    ).toHaveTextContent("HANDED OFF");
  });

  it("posts handedOff true and updates badge from confirmed response", async () => {
    const user = userEvent.setup();
    mockLocationFlags({ sectorHandoff: false });
    postSectorHandoff.mockResolvedValue({
      ok: true,
      status: 200,
      sectorHandoff: true,
    });
    view = mount("JAL505");
    await screen.findByTestId("sector-handoff-status");

    await user.click(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    );

    await waitFor(() => {
      expect(postSectorHandoff).toHaveBeenCalledWith("JAL505", true);
    });
    expect(await screen.findByText("Handed off to sector")).toBeInTheDocument();
    expect(screen.getByTestId("sector-handoff-status")).toHaveTextContent(
      "HANDED OFF"
    );
  });

  it("posts handedOff false when CLEAR HANDOFF is clicked", async () => {
    const user = userEvent.setup();
    mockLocationFlags({ sectorHandoff: true });
    postSectorHandoff.mockResolvedValue({
      ok: true,
      status: 200,
      sectorHandoff: false,
    });
    view = mount("JAL505");
    await screen.findByText("HANDED OFF");

    await user.click(screen.getByRole("button", { name: "CLEAR HANDOFF" }));

    await waitFor(() => {
      expect(postSectorHandoff).toHaveBeenCalledWith("JAL505", false);
    });
    expect(
      await screen.findByText("Sector handoff cleared")
    ).toBeInTheDocument();
    expect(screen.getByTestId("sector-handoff-status")).toHaveTextContent(
      "IN SECTOR"
    );
  });

  it("disables HAND OFF when already handed off", async () => {
    mockLocationFlags({ sectorHandoff: true });
    view = mount("JAL505");
    await screen.findByText("HANDED OFF");
    expect(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "CLEAR HANDOFF" })
    ).not.toBeDisabled();
  });

  it("disables CLEAR when still in sector", async () => {
    mockLocationFlags({ sectorHandoff: false });
    view = mount("JAL505");
    await screen.findByText("IN SECTOR");
    expect(
      screen.getByRole("button", { name: "CLEAR HANDOFF" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    ).not.toBeDisabled();
  });

  it("disables both actions with a hint when towerHandoff is true", async () => {
    mockLocationFlags({ sectorHandoff: false, towerHandoff: true });
    view = mount("JAL505");
    expect(
      await screen.findByText("Tower handoff already released approach control")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "CLEAR HANDOFF" })
    ).toBeDisabled();
  });

  it("shows a 409 alert for tower handoff conflicts", async () => {
    const user = userEvent.setup();
    mockLocationFlags({ sectorHandoff: false });
    postSectorHandoff.mockResolvedValue({
      ok: false,
      status: 409,
      message: "ignored body",
    });
    view = mount("JAL505");
    await screen.findByText("IN SECTOR");

    await user.click(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Aircraft released from approach control");
    expect(alert).toHaveClass("text-red-400");
  });

  it("shows a 404 alert when the aircraft is missing", async () => {
    const user = userEvent.setup();
    mockLocationFlags({ sectorHandoff: false });
    postSectorHandoff.mockResolvedValue({
      ok: false,
      status: 404,
      message: "ignored body",
    });
    view = mount("JAL505");
    await screen.findByText("IN SECTOR");

    await user.click(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Aircraft not found");
  });

  it("resets feedback when the selected callsign changes", async () => {
    const user = userEvent.setup();
    mockLocationFlags({ sectorHandoff: false });
    postSectorHandoff.mockResolvedValue({
      ok: true,
      status: 200,
      sectorHandoff: true,
    });

    function Switchable() {
      const [cs, setCs] = React.useState<string | null>("JAL505");
      return (
        <SelectedAircraftProvider>
          <CallsignSetter callsign={cs} />
          <SectorHandoffControl />
          <button type="button" onClick={() => setCs("ANA123")}>
            switch
          </button>
        </SelectedAircraftProvider>
      );
    }

    view = render(<Switchable />);
    await screen.findByText("IN SECTOR");
    await user.click(
      screen.getByRole("button", { name: "HAND OFF TO SECTOR" })
    );
    expect(await screen.findByText("Handed off to sector")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "switch" }));

    await waitFor(() => {
      expect(
        screen.queryByText("Handed off to sector")
      ).not.toBeInTheDocument();
    });
  });
});
