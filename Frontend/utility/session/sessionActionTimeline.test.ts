import {
  countSessionActions,
  formatSessionActionCountSummary,
  formatSessionActionRow,
  parseSessionActions,
} from "@/utility/session/sessionActionTimeline";

function operatorInput(overrides: Record<string, unknown>) {
  return {
    kind: "OPERATOR_INPUT",
    simTimeSeconds: 65,
    wallTime: "2026-12-28T00:01:05Z",
    method: "POST",
    pathPattern: "/api/aircraft/control/{callsign}",
    path: "/api/aircraft/control/JAL1",
    callsign: "JAL1",
    status: 200,
    body: "",
    bodyTruncated: false,
    ...overrides,
  };
}

function line(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

describe("parseSessionActions", () => {
  it("summarizes control with GS and single-digit sim time", () => {
    const events = parseSessionActions(
      `${line(
        operatorInput({
          simTimeSeconds: 9,
          body: JSON.stringify({
            instructedHeading: 270,
            instructedAltitude: 8000,
            instructedGroundSpeed: 220,
            instructedIndicatedAirspeed: null,
            instructedMach: null,
          }),
        })
      )}\n`
    );
    expect(events).toHaveLength(1);
    expect(formatSessionActionRow(events[0]!)).toBe(
      "00:00:09 JAL1 HDG 270 ALT 8000 GS 220"
    );
  });

  it("summarizes control with IAS and Mach branches", () => {
    const ias = parseSessionActions(
      line(
        operatorInput({
          body: JSON.stringify({
            instructedHeading: 90,
            instructedAltitude: 5000,
            instructedGroundSpeed: 180,
            instructedIndicatedAirspeed: 250,
            instructedMach: null,
          }),
        })
      )
    );
    expect(ias[0]!.summary).toBe("HDG 90 ALT 5000 IAS 250");

    const mach = parseSessionActions(
      line(
        operatorInput({
          body: JSON.stringify({
            instructedHeading: 180,
            instructedAltitude: 35000,
            instructedGroundSpeed: 450,
            instructedIndicatedAirspeed: null,
            instructedMach: 0.78,
          }),
        })
      )
    );
    expect(mach[0]!.summary).toBe("HDG 180 ALT 35000 M0.78");
  });

  it("summarizes direct-to and control direct path", () => {
    const directTo = parseSessionActions(
      line(
        operatorInput({
          pathPattern: "/api/aircraft/{callsign}/direct-to",
          path: "/api/aircraft/JAL1/direct-to",
          body: JSON.stringify({ fixName: "XAC", resumeFlightPlan: false }),
        })
      )
    );
    expect(directTo[0]!.summary).toBe("DIRECT TO XAC");

    const resume = parseSessionActions(
      line(
        operatorInput({
          pathPattern: "/api/aircraft/{callsign}/direct-to",
          path: "/api/aircraft/JAL1/direct-to",
          body: JSON.stringify({ fixName: "XAC", resumeFlightPlan: true }),
        })
      )
    );
    expect(resume[0]!.summary).toBe("DIRECT TO XAC RESUME");

    const legacy = parseSessionActions(
      line(
        operatorInput({
          pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
          path: "/api/aircraft/control/JAL1/direct/ABENO",
          body: "",
        })
      )
    );
    expect(legacy[0]!.summary).toBe("DIRECT TO ABENO");
  });

  it("summarizes hold final go-around depart tower and altitude", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ABENO",
              turnDirection: "RIGHT",
              inboundCourseDeg: 209,
              legMinutes: 1.5,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ABENO R INB 209 LEG 1.5MIN");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ELGAR",
              asPublished: true,
              efcTime: "1430",
              eatTime: "1445",
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ELGAR AS PUBLISHED EFC 1430 EAT 1445");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/final-approach",
            path: "/api/aircraft/JAL1/final-approach",
            body: JSON.stringify({
              airportIcao: "RJTT",
              runwayDesignator: "34L",
            }),
          })
        )
      )[0]!.summary
    ).toBe("FINAL RJTT 34L");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/go-around",
            path: "/api/aircraft/JAL1/go-around",
            body: JSON.stringify({
              airportIcao: "RJTT",
              runwayDesignator: "34L",
              climbAltitudeFt: 3000,
            }),
          })
        )
      )[0]!.summary
    ).toBe("GA RJTT 34L CLB 3000");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/depart",
            path: "/api/aircraft/JAL1/depart",
            body: JSON.stringify({
              airportIcao: "RJTT",
              runwayDesignator: "34R",
              climbAltitudeFt: 5000,
              initialHeadingDeg: 160,
            }),
          })
        )
      )[0]!.summary
    ).toBe("DEP RJTT 34R CLB 5000 HDG 160");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/tower-handoff",
            path: "/api/aircraft/JAL1/tower-handoff",
            body: JSON.stringify({
              airportIcao: "RJTT",
              runwayDesignator: "34L",
            }),
          })
        )
      )[0]!.summary
    ).toBe("TOWER RJTT 34L");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
            path: "/api/aircraft/JAL1/altitude-constraint",
            body: JSON.stringify({
              fix: "XAC",
              constraint: "AT",
              altitudeFt: 8000,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ALT AT XAC 8000");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
            path: "/api/aircraft/JAL1/altitude-constraint",
            body: JSON.stringify({
              fix: "XAC",
              constraint: "NONE",
            }),
          })
        )
      )[0]!.summary
    ).toBe("ALT NONE XAC");
  });

  it("summarizes procedure flight plan clearance squawk emergency sector", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/assign-procedure",
            path: "/api/aircraft/JAL1/assign-procedure",
            body: JSON.stringify({
              procedureId: "VAMOS4",
              transitionId: "ADDUM",
              cruiseAltitude: 10000,
              cruiseSpeed: 250,
            }),
          })
        )
      )[0]!.summary
    ).toBe("PROC VAMOS4 VIA ADDUM CRZ 10000/250");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/flightplan",
            path: "/api/aircraft/JAL1/flightplan",
            body: JSON.stringify({
              callsign: "JAL1",
              departureAirport: "RJTT",
              arrivalAirport: "RJAA",
              cruiseAltitude: 10000,
              cruiseSpeed: 250,
              route: [{ fix: "A" }, { fix: "B" }, { fix: "C" }],
            }),
          })
        )
      )[0]!.summary
    ).toBe("FPL RJTT-RJAA CRZ 10000/250 RTE 3");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/atc-clearance",
            path: "/api/aircraft/JAL1/atc-clearance",
            body: JSON.stringify({
              instructedHeading: 270,
              instructedAltitude: 8000,
              instructedGroundSpeed: 220,
            }),
          })
        )
      )[0]!.summary
    ).toBe("CLR HDG 270 ALT 8000 GS 220");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/squawk",
            path: "/api/aircraft/JAL1/squawk",
            body: JSON.stringify({ squawk: "7700" }),
          })
        )
      )[0]!.summary
    ).toBe("SQUAWK 7700");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/emergency",
            path: "/api/aircraft/JAL1/emergency",
            body: JSON.stringify({ emergency: "MAYDAY" }),
          })
        )
      )[0]!.summary
    ).toBe("EMERG MAYDAY");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/sector-handoff",
            path: "/api/aircraft/JAL1/sector-handoff",
            body: JSON.stringify({ handedOff: true }),
          })
        )
      )[0]!.summary
    ).toBe("SECTOR HO");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/sector-handoff",
            path: "/api/aircraft/JAL1/sector-handoff",
            body: JSON.stringify({ handedOff: false }),
          })
        )
      )[0]!.summary
    ).toBe("SECTOR HO CLR");
  });

  it("summarizes atis auto-spawn and simulation controls", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/RJTT",
            callsign: null,
            body: JSON.stringify({
              runwayInUse: "34L",
              informationIdent: "A",
              wind: { directionDeg: 360, speedKt: 10 },
              qnhHpa: 1013,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS RJTT RWY 34L INFO A WIND 360/10 QNH 1013");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/scenario/auto-spawn/start",
            path: "/api/scenario/auto-spawn/start",
            callsign: null,
            body: JSON.stringify({
              intervalSeconds: 60,
              maxAircraft: 20,
              templates: [{}, {}, {}],
            }),
          })
        )
      )[0]!
    ).toMatchObject({
      callsign: "—",
      summary: "AUTO-SPAWN START INT 60 MAX 20 TPL 3",
    });

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/scenario/auto-spawn/stop",
            path: "/api/scenario/auto-spawn/stop",
            callsign: null,
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("AUTO-SPAWN STOP");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/simulation/start",
            path: "/simulation/start",
            callsign: null,
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("SIM START");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/simulation/pause",
            path: "/simulation/pause",
            callsign: null,
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("SIM PAUSE");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/simulation/speed",
            path: "/simulation/speed",
            callsign: null,
            body: JSON.stringify({ speedMultiplier: 2 }),
          })
        )
      )[0]!.summary
    ).toBe("SIM SPEED 2x");
  });

  it("marks non-2xx instructions as FAILED with status boundaries", () => {
    const body = JSON.stringify({
      instructedHeading: 270,
      instructedAltitude: 8000,
      instructedGroundSpeed: 220,
    });
    expect(
      parseSessionActions(line(operatorInput({ status: 199, body })))[0]!
    ).toMatchObject({
      failed: true,
      summary: "FAILED 199 HDG 270 ALT 8000 GS 220",
    });
    expect(
      parseSessionActions(line(operatorInput({ status: 200, body })))[0]!
    ).toMatchObject({
      failed: false,
      summary: "HDG 270 ALT 8000 GS 220",
    });
    expect(
      parseSessionActions(line(operatorInput({ status: 299, body })))[0]!
    ).toMatchObject({
      failed: false,
      summary: "HDG 270 ALT 8000 GS 220",
    });
    expect(
      parseSessionActions(line(operatorInput({ status: 300, body })))[0]!
    ).toMatchObject({
      failed: true,
      summary: "FAILED 300 HDG 270 ALT 8000 GS 220",
    });
  });

  it("falls back to action name for truncated empty or invalid body", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            bodyTruncated: true,
            body: '{"instructedHeading":270',
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: "{not-json",
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");

    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: JSON.stringify({ instructedHeading: 270 }),
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");
  });

  it("formats STCA and MSAW alerts with null MSAW side as dash", () => {
    const stca = parseSessionActions(
      line({
        kind: "CONFLICT_ALERT_CHANGE",
        simTimeSeconds: 120,
        wallTime: "2026-12-28T00:02:00Z",
        callsignA: "JAL1",
        callsignB: "ANA2",
        from: "SAFE",
        to: "WHITE_CONFLICT",
        currentSeparationViolation: false,
      })
    );
    expect(formatSessionActionRow(stca[0]!)).toBe(
      "00:02:00 — STCA JAL1/ANA2 SAFE → WHITE_CONFLICT"
    );

    const msaw = parseSessionActions(
      line({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: 121,
        wallTime: "2026-12-28T00:02:01Z",
        callsign: "JAL1",
        from: null,
        to: "LOW",
      })
    );
    expect(formatSessionActionRow(msaw[0]!)).toBe("00:02:01 JAL1 MSAW — → LOW");

    const clear = parseSessionActions(
      line({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: 122,
        wallTime: "2026-12-28T00:02:02Z",
        callsign: "JAL1",
        from: "MSA",
        to: null,
      })
    );
    expect(clear[0]!.summary).toBe("MSAW MSA → —");
  });

  it("excludes weather operator inputs and weather alert changes", () => {
    const text = [
      line(
        operatorInput({
          method: "PUT",
          pathPattern: "/api/scenario/weather",
          path: "/api/scenario/weather",
          callsign: null,
          body: JSON.stringify({ cells: [] }),
        })
      ),
      line(
        operatorInput({
          method: "PUT",
          pathPattern: "/api/scenario/wind-profile",
          path: "/api/scenario/wind-profile",
          callsign: null,
          body: JSON.stringify({ levels: [] }),
        })
      ),
      line(
        operatorInput({
          pathPattern: "/api/scenario/load",
          path: "/api/scenario/load",
          callsign: null,
          body: JSON.stringify({ aircraft: [] }),
        })
      ),
      line({
        kind: "WEATHER_ALERT_CHANGE",
        simTimeSeconds: 1,
        wallTime: "2026-12-28T00:00:01Z",
        callsign: "JAL1",
        fromIntensity: null,
        fromTrigger: null,
        toIntensity: "HEAVY",
        toTrigger: "INSIDE",
      }),
      line(
        operatorInput({
          pathPattern: "/api/aircraft/{callsign}/resume-navigation",
          path: "/api/aircraft/JAL1/resume-navigation",
          body: "",
        })
      ),
    ].join("\n");
    expect(parseSessionActions(text)).toEqual([]);
  });

  it("skips unreadable lines and keeps recorded order", () => {
    const text = [
      "not-json",
      line(
        operatorInput({
          simTimeSeconds: 1,
          body: JSON.stringify({
            instructedHeading: 10,
            instructedAltitude: 1000,
            instructedGroundSpeed: 200,
          }),
        })
      ),
      "",
      line({
        kind: "CONFLICT_ALERT_CHANGE",
        simTimeSeconds: 2,
        wallTime: "2026-12-28T00:00:02Z",
        callsignA: "AAA",
        callsignB: "BBB",
        from: "SAFE",
        to: "RED_CONFLICT",
        currentSeparationViolation: true,
      }),
      line({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: -1,
        wallTime: "bad",
        callsign: "X",
        from: "MSA",
        to: "LOW",
      }),
      line(
        operatorInput({
          simTimeSeconds: 3,
          pathPattern: "/simulation/start",
          path: "/simulation/start",
          callsign: null,
          body: "",
        })
      ),
    ].join("\n");
    const events = parseSessionActions(text);
    expect(events.map((event) => event.simTimeSeconds)).toEqual([1, 2, 3]);
    expect(events.map((event) => event.category)).toEqual([
      "instruction",
      "alert",
      "instruction",
    ]);
  });
});

describe("countSessionActions and formatSessionActionCountSummary", () => {
  it("pluralizes instruction and alert labels at the singular boundary", () => {
    expect(
      formatSessionActionCountSummary({
        instructions: 1,
        failed: 0,
        alerts: 1,
      })
    ).toBe("1 instruction / 0 failed / 1 alert");
    expect(
      formatSessionActionCountSummary({
        instructions: 2,
        failed: 1,
        alerts: 0,
      })
    ).toBe("2 instructions / 1 failed / 0 alerts");
  });

  it("counts instructions failed and alerts from parsed events", () => {
    const events = parseSessionActions(
      [
        line(
          operatorInput({
            status: 200,
            body: JSON.stringify({
              instructedHeading: 1,
              instructedAltitude: 1,
              instructedGroundSpeed: 1,
            }),
          })
        ),
        line(
          operatorInput({
            status: 500,
            body: JSON.stringify({
              instructedHeading: 1,
              instructedAltitude: 1,
              instructedGroundSpeed: 1,
            }),
          })
        ),
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 2,
          wallTime: "2026-12-28T00:00:02Z",
          callsignA: "A",
          callsignB: "B",
          from: "SAFE",
          to: "WHITE_CONFLICT",
          currentSeparationViolation: false,
        }),
      ].join("\n")
    );
    expect(countSessionActions(events)).toEqual({
      instructions: 2,
      failed: 1,
      alerts: 1,
    });
  });
});
