"use client";

import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SelectFixMode from "./selectFixMode";
import {
  SelectFixModeProvider,
  useSelectFixMode,
} from "@/context/selectFixModeContext";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as flightPlanApi from "@/utility/api/flightPlan";
import type { HoldAtFixParams } from "@/utility/api/flightPlan";

function StateSetter({ callsign }: { callsign: string | null }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

function FixModeActivator({ fixName }: { fixName: string }) {
  const { setSelectedFixName, setIsSelectFixMode } = useSelectFixMode();
  useEffect(() => {
    setSelectedFixName(fixName);
    setIsSelectFixMode({ selectFixMode: true });
  }, [fixName, setSelectedFixName, setIsSelectFixMode]);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
});

jest.mock("@/utility/api/flightPlan");

function renderWithProviders(callsign: string | null) {
  return render(
    <SelectedAircraftProvider>
      <SelectFixModeProvider>
        <StateSetter callsign={callsign} />
        <SelectFixMode />
      </SelectFixModeProvider>
    </SelectedAircraftProvider>
  );
}

describe("SelectFixMode", () => {
  it("shows No fixes selected by default", () => {
    renderWithProviders("JAL123");

    expect(screen.getByText(/No fixes selected/i)).toBeInTheDocument();
  });

  it("shows DIRECT TO FIX button when not in fix mode", () => {
    renderWithProviders("JAL123");

    expect(
      screen.getByRole("button", { name: /DIRECT TO FIX/i })
    ).toBeInTheDocument();
  });

  it("shows Select aircraft first when clicking without callsign", async () => {
    const user = userEvent.setup();
    renderWithProviders(null);

    await user.click(screen.getByRole("button", { name: /DIRECT TO FIX/i }));

    await waitFor(() => {
      expect(screen.getByText(/Select aircraft first/i)).toBeInTheDocument();
    });
  });

  it("enters fix mode and shows CONFIRM/CANCEL when DIRECT TO FIX clicked with callsign", async () => {
    const user = userEvent.setup();
    renderWithProviders("JAL123");

    await user.click(screen.getByRole("button", { name: /DIRECT TO FIX/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /CONFIRM/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /CANCEL/i })
      ).toBeInTheDocument();
    });
  });

  it("CANCEL exits fix mode and resets selected fix name", async () => {
    const user = userEvent.setup();
    renderWithProviders("JAL123");

    await user.click(screen.getByRole("button", { name: /DIRECT TO FIX/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /CANCEL/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /CANCEL/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DIRECT TO FIX/i })
      ).toBeInTheDocument();
      expect(screen.getByText(/No fixes selected/i)).toBeInTheDocument();
    });
  });

  it("CONFIRM calls directToFix when direct command is selected", async () => {
    const user = userEvent.setup();
    (flightPlanApi.directToFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /CONFIRM/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.directToFix).toHaveBeenCalledWith(
        "JAL123",
        "ABENO",
        false
      );
    });
  });

  it("CONFIRM calls holdAtFix when hold command is selected", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(params.turnDirection).toBe("RIGHT");
      expect(typeof params.inboundCourseDeg).toBe("number");
      expect(params.leg?.kind).toBe("minutes");
    });
  });

  it("HOLD form sends LEFT turn and NM leg when selected", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("button", { name: /^NM$/i }));
    await user.clear(screen.getByLabelText(/Leg \(NM\)/i));
    await user.type(screen.getByLabelText(/Leg \(NM\)/i), "7");
    await user.click(screen.getByRole("button", { name: /^LEFT$/i }));
    await user.clear(screen.getByLabelText(/Inbound course/i));
    await user.type(screen.getByLabelText(/Inbound course/i), "209");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledWith("JAL123", {
        fixName: "ABENO",
        turnDirection: "LEFT",
        inboundCourseDeg: 209,
        leg: { kind: "nm", legNm: 7 },
      });
    });
  });

  it("HOLD form sends efcTime when a valid HHMM is entered", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.type(screen.getByLabelText(/^EFC \(HHMM\)$/i), "1430");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(params.efcTime).toBe("1430");
    });
  });

  it("HOLD form omits efcTime when the EFC field is left blank", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    expect(screen.getByLabelText(/^EFC \(HHMM\)$/i)).toHaveValue("");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(Object.prototype.hasOwnProperty.call(params, "efcTime")).toBe(
        false
      );
    });
  });

  it("HOLD form shows alert and does not call holdAtFix for invalid EFC", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    const efcInput = screen.getByLabelText(/^EFC \(HHMM\)$/i);
    expect(efcInput).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.type(efcInput, "2400");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "EFC must be HHMM (0000–2359)"
      );
    });
    expect(efcInput).toHaveAttribute("aria-invalid", "true");
    expect(flightPlanApi.holdAtFix).not.toHaveBeenCalled();
  });

  it("HOLD form sends eatTime when a valid HHMM is entered", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.type(screen.getByLabelText(/^EAT \(HHMM\)$/i), "1445");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(params.eatTime).toBe("1445");
      expect(Object.prototype.hasOwnProperty.call(params, "efcTime")).toBe(
        false
      );
    });
  });

  it("HOLD form sends both efcTime and eatTime when both are entered", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.type(screen.getByLabelText(/^EFC \(HHMM\)$/i), "1430");
    await user.type(screen.getByLabelText(/^EAT \(HHMM\)$/i), "1445");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(params.efcTime).toBe("1430");
      expect(params.eatTime).toBe("1445");
    });
  });

  it("HOLD form omits eatTime when the EAT field is left blank", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    expect(screen.getByLabelText(/^EAT \(HHMM\)$/i)).toHaveValue("");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledTimes(1);
      const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock
        .calls[0] as [string, HoldAtFixParams];
      expect(params.fixName).toBe("ABENO");
      expect(Object.prototype.hasOwnProperty.call(params, "eatTime")).toBe(
        false
      );
    });
  });

  it("HOLD form shows alert and does not call holdAtFix for invalid EAT", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    const eatInput = screen.getByLabelText(/^EAT \(HHMM\)$/i);
    expect(eatInput).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.type(eatInput, "2400");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "EAT must be HHMM (0000–2359)"
      );
    });
    expect(eatInput).toHaveAttribute("aria-invalid", "true");
    expect(flightPlanApi.holdAtFix).not.toHaveBeenCalled();
  });

  it("HOLD form validates both EFC and EAT together and blocks holdAtFix", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    const efcInput = screen.getByLabelText(/^EFC \(HHMM\)$/i);
    const eatInput = screen.getByLabelText(/^EAT \(HHMM\)$/i);
    await user.type(efcInput, "2400");
    await user.type(eatInput, "1460");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(alerts).toHaveLength(2);
      expect(alerts[0]).toHaveTextContent("EFC must be HHMM (0000–2359)");
      expect(alerts[1]).toHaveTextContent("EAT must be HHMM (0000–2359)");
    });
    expect(efcInput).toHaveAttribute("aria-invalid", "true");
    expect(eatInput).toHaveAttribute("aria-invalid", "true");
    expect(flightPlanApi.holdAtFix).not.toHaveBeenCalled();
  });

  it("AS PUBLISHED checkbox disables inbound turn and leg controls", async () => {
    const user = userEvent.setup();

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    const asPublished = screen.getByRole("checkbox", {
      name: /AS PUBLISHED/i,
    });
    expect(asPublished).not.toBeChecked();
    expect(screen.getByLabelText(/Inbound course/i)).not.toBeDisabled();

    await user.click(asPublished);

    expect(asPublished).toBeChecked();
    expect(screen.getByLabelText(/Inbound course/i)).toBeDisabled();
    expect(screen.getByLabelText(/Leg \(min\)/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: /^MINUTES$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^NM$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^RIGHT$/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^LEFT$/i })).toBeDisabled();
    expect(screen.getByLabelText(/^EFC \(HHMM\)$/i)).not.toBeDisabled();
    expect(screen.getByLabelText(/^EAT \(HHMM\)$/i)).not.toBeDisabled();
  });

  it("CONFIRM with AS PUBLISHED sends asPublished true without turn inbound leg", async () => {
    const user = userEvent.setup();
    (flightPlanApi.holdAtFix as jest.Mock).mockResolvedValue(true);

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("checkbox", { name: /AS PUBLISHED/i }));
    await user.type(screen.getByLabelText(/^EFC \(HHMM\)$/i), "1430");
    await user.type(screen.getByLabelText(/^EAT \(HHMM\)$/i), "1445");
    await user.click(screen.getByRole("button", { name: /CONFIRM/i }));

    await waitFor(() => {
      expect(flightPlanApi.holdAtFix).toHaveBeenCalledWith("JAL123", {
        fixName: "ABENO",
        asPublished: true,
        efcTime: "1430",
        eatTime: "1445",
      });
    });
    const [, params] = (flightPlanApi.holdAtFix as jest.Mock).mock.calls[0] as [
      string,
      HoldAtFixParams,
    ];
    expect(Object.prototype.hasOwnProperty.call(params, "turnDirection")).toBe(
      false
    );
    expect(
      Object.prototype.hasOwnProperty.call(params, "inboundCourseDeg")
    ).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(params, "leg")).toBe(false);
  });

  it("unchecking AS PUBLISHED restores hold field defaults", async () => {
    const user = userEvent.setup();

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("button", { name: /^NM$/i }));
    await user.clear(screen.getByLabelText(/Leg \(NM\)/i));
    await user.type(screen.getByLabelText(/Leg \(NM\)/i), "7");
    await user.click(screen.getByRole("button", { name: /^LEFT$/i }));

    const asPublished = screen.getByRole("checkbox", {
      name: /AS PUBLISHED/i,
    });
    await user.click(asPublished);
    await user.click(asPublished);

    expect(asPublished).not.toBeChecked();
    expect(screen.getByLabelText(/Inbound course/i)).not.toBeDisabled();
    expect(screen.getByLabelText(/Leg \(min\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^RIGHT$/i })).not.toBeDisabled();
  });

  it("CANCEL resets AS PUBLISHED to unchecked", async () => {
    const user = userEvent.setup();

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("checkbox", { name: /AS PUBLISHED/i }));
    expect(
      screen.getByRole("checkbox", { name: /AS PUBLISHED/i })
    ).toBeChecked();

    await user.click(screen.getByRole("button", { name: /CANCEL/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DIRECT TO FIX/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /DIRECT TO FIX/i }));
    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    expect(
      screen.getByRole("checkbox", { name: /AS PUBLISHED/i })
    ).not.toBeChecked();
  });

  it("changing fix resets AS PUBLISHED to unchecked", async () => {
    const user = userEvent.setup();

    function FixChanger() {
      const { setSelectedFixName } = useSelectFixMode();
      return (
        <button type="button" onClick={() => setSelectedFixName("XAC")}>
          Change fix
        </button>
      );
    }

    render(
      <SelectedAircraftProvider>
        <SelectFixModeProvider>
          <StateSetter callsign="JAL123" />
          <FixModeActivator fixName="ABENO" />
          <FixChanger />
          <SelectFixMode />
        </SelectFixModeProvider>
      </SelectedAircraftProvider>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /^HOLD$/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^HOLD$/i }));
    await user.click(screen.getByRole("checkbox", { name: /AS PUBLISHED/i }));
    expect(
      screen.getByRole("checkbox", { name: /AS PUBLISHED/i })
    ).toBeChecked();

    await user.click(screen.getByRole("button", { name: /Change fix/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("checkbox", { name: /AS PUBLISHED/i })
      ).not.toBeChecked();
    });
  });
});
