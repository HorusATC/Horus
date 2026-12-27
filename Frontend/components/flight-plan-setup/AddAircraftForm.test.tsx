import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { AddAircraftForm } from "./AddAircraftForm";
import type { AirportOption } from "./airportOption";

const airports: AirportOption[] = [
  {
    icaoCode: "RJAA",
    name: "Narita International Airport",
    iataCode: "NRT",
    latitude: 35.7,
    longitude: 140.3,
  },
  {
    icaoCode: "RJTT",
    name: "Tokyo International Airport",
    iataCode: "HND",
    latitude: 35.5,
    longitude: 139.7,
  },
];

describe("AddAircraftForm", () => {
  it("places a flight from a callsign and two airports", async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    renderWithLocale(
      <AddAircraftForm
        existingCallsigns={[]}
        airports={airports}
        onSubmit={onSubmit}
      />
    );

    expect(screen.queryByPlaceholderText(/lat|緯度/i)).not.toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("JAL101"), "jal101");

    const comboboxes = screen.getAllByRole("combobox");
    const origin = comboboxes[0];
    const destination = comboboxes[1];
    if (!origin || !destination) {
      throw new Error("expected origin and destination comboboxes");
    }
    await user.click(origin);
    await user.type(origin, "nari{Enter}");
    await user.click(destination);
    await user.type(destination, "hnd{Enter}");
    await user.click(
      screen.getByRole("button", { name: translate("ja", "fps.add.place") })
    );

    expect(onSubmit).toHaveBeenCalledWith({
      callsign: "JAL101",
      departureAirport: "RJAA",
      arrivalAirport: "RJTT",
    });
  });

  it("reports localized errors through onStatus without submitting", async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    const onStatus = jest.fn();
    renderWithLocale(
      <AddAircraftForm
        existingCallsigns={["JAL101"]}
        airports={airports}
        onSubmit={onSubmit}
        onStatus={onStatus}
      />
    );
    const place = screen.getByRole("button", { name: "チャートに配置" });
    const origin = screen.getByLabelText("出発地");
    const destination = screen.getByLabelText("目的地");

    await user.click(place);
    expect(onStatus).toHaveBeenLastCalledWith({
      error: true,
      lines: [{ key: "fps.add.error.required" }],
    });

    await user.type(screen.getByPlaceholderText("JAL101"), "jal101");
    await user.type(origin, "nari{Enter}");
    await user.type(destination, "nari{Enter}");
    await user.click(place);
    expect(onStatus).toHaveBeenLastCalledWith({
      error: true,
      lines: [{ key: "fps.add.error.odDiffer" }],
    });

    await user.type(destination, "hnd{Enter}");
    await user.click(place);
    expect(onStatus).toHaveBeenLastCalledWith({
      error: true,
      lines: [
        {
          key: "fps.add.error.callsignExists",
          vars: { callsign: "JAL101" },
        },
      ],
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
