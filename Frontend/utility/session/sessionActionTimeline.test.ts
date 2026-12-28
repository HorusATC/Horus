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

describe("parseSessionActions boundary cases", () => {
  const controlBody = JSON.stringify({
    instructedHeading: 270,
    instructedAltitude: 8000,
    instructedGroundSpeed: 220,
  });

  it("accepts finite numeric wallTime including 0 and rejects empty or non-finite values", () => {
    expect(
      parseSessionActions(
        line(operatorInput({ wallTime: 1_735_344_065, body: controlBody }))
      )[0]!
    ).toMatchObject({ wallTime: "1735344065" });
    expect(
      parseSessionActions(
        line(operatorInput({ wallTime: 0, body: controlBody }))
      )[0]!
    ).toMatchObject({ wallTime: "0" });
    expect(
      parseSessionActions(
        line(operatorInput({ wallTime: "", body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ wallTime: null, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ wallTime: true, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        `${JSON.stringify(operatorInput({ body: controlBody })).slice(0, -1)},"wallTime":1e999}`
      )
    ).toEqual([]);
  });

  it("accepts simTimeSeconds 0 and rejects negative float or non-number values", () => {
    expect(
      parseSessionActions(
        line(operatorInput({ simTimeSeconds: 0, body: controlBody }))
      )[0]!
    ).toMatchObject({ simTimeSeconds: 0 });
    expect(
      parseSessionActions(
        line(operatorInput({ simTimeSeconds: -1, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ simTimeSeconds: 1.5, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ simTimeSeconds: "0", body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            simTimeSeconds: Number.MAX_SAFE_INTEGER + 1,
            body: controlBody,
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 0,
          wallTime: "2026-12-28T00:00:00Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )[0]!
    ).toMatchObject({ simTimeSeconds: 0 });
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 0,
          wallTime: 0,
          callsign: "JAL1",
          from: null,
          to: null,
        })
      )[0]!
    ).toMatchObject({
      simTimeSeconds: 0,
      wallTime: "0",
      summary: "MSAW — → —",
    });
  });

  it("rejects non-number status and formats status 0 as FAILED 0", () => {
    expect(
      parseSessionActions(
        line(operatorInput({ status: "200", body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ status: 200.5, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ status: 0, body: controlBody }))
      )[0]!
    ).toMatchObject({
      failed: true,
      summary: "FAILED 0 HDG 270 ALT 8000 GS 220",
    });
  });

  it("uses a dash when callsign is empty or missing", () => {
    expect(
      parseSessionActions(
        line(operatorInput({ callsign: "", body: controlBody }))
      )[0]!.callsign
    ).toBe("—");
    expect(
      parseSessionActions(
        line(operatorInput({ callsign: null, body: controlBody }))
      )[0]!.callsign
    ).toBe("—");
    expect(
      parseSessionActions(
        line(operatorInput({ callsign: undefined, body: controlBody }))
      )[0]!.callsign
    ).toBe("—");
  });

  it("summarizes hold LEFT with legNm and defaults omitted turnDirection to RIGHT", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ABENO",
              turnDirection: "LEFT",
              legNm: 5,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ABENO L LEG 5NM");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ABENO",
              inboundCourseDeg: 0,
              efcTime: "1430",
              eatTime: "1445",
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ABENO R INB 0 EFC 1430 EAT 1445");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ELGAR",
              asPublished: true,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ELGAR AS PUBLISHED");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ABENO",
              turnDirection: "LEFT",
              legMinutes: 1,
              legNm: 9,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ABENO L LEG 1MIN");
  });

  it("summarizes depart without initialHeadingDeg and procedure with only procedureId", () => {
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
            }),
          })
        )
      )[0]!.summary
    ).toBe("DEP RJTT 34R CLB 5000");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/assign-procedure",
            path: "/api/aircraft/JAL1/assign-procedure",
            body: JSON.stringify({ procedureId: "VAMOS4" }),
          })
        )
      )[0]!.summary
    ).toBe("PROC VAMOS4");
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
            }),
          })
        )
      )[0]!.summary
    ).toBe("PROC VAMOS4 VIA ADDUM");
  });

  it("covers ATIS null wind qnh direction and missing airport or runway", () => {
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
              wind: null,
              qnhHpa: null,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS RJTT RWY 34L WIND — QNH —");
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
              wind: { directionDeg: null, speedKt: 12 },
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS RJTT RWY 34L WIND VRB/12");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/RJTT",
            callsign: null,
            body: JSON.stringify({ informationIdent: "A" }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/",
            callsign: null,
            body: JSON.stringify({ runwayInUse: "34L" }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/weather/RJTT",
            callsign: null,
            body: JSON.stringify({ runwayInUse: "34L" }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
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
              wind: { directionDeg: 0, speedKt: 0 },
              qnhHpa: 0,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS RJTT RWY 34L WIND 0/0 QNH 0");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/RJTT/extra",
            callsign: null,
            body: JSON.stringify({
              runwayInUse: "34L",
              wind: "calm",
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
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
              wind: { directionDeg: 180 },
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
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
              qnhHpa: "1013",
            }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
  });

  it("rejects a double-slash segment in the control direct path", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: "/api/aircraft/control/JAL1/direct//ABENO",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
  });

  it("summarizes hold with explicit RIGHT turn direction", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({
              fixName: "ABENO",
              turnDirection: "RIGHT",
              inboundCourseDeg: 90,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD ABENO R INB 90");
  });

  it("falls back to DIRECT TO when the control direct path has no usable fix", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: "/api/aircraft/control/JAL1/direct/",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: "/api/aircraft/control/JAL1",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: "/api/aircraft/control/JAL1/direct/ABENO/extra",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO ABENO");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: 12,
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
  });

  it("uses the action name when bodyTruncated is true even if the body looks parseable", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            bodyTruncated: true,
            body: controlBody,
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            status: 503,
            bodyTruncated: true,
            body: controlBody,
          })
        )
      )[0]!
    ).toMatchObject({
      failed: true,
      summary: "FAILED 503 CONTROL",
    });
    expect(
      parseSessionActions(
        line(
          operatorInput({
            bodyTruncated: 1,
            body: controlBody,
          })
        )
      )[0]!.summary
    ).toBe("HDG 270 ALT 8000 GS 220");
  });

  it("falls back to the action name when the body is a JSON array or a non-string", () => {
    expect(
      parseSessionActions(line(operatorInput({ body: "[]" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "null" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(operatorInput({ body: { instructedHeading: 270 } }))
      )[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/simulation/start",
            path: "/simulation/start",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("SIM START");
  });

  it("skips operator inputs whose pathPattern is not a string or whose method does not match", () => {
    expect(
      parseSessionActions(
        line(operatorInput({ pathPattern: 1, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ pathPattern: null, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(operatorInput({ method: "PUT", body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "POST",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/RJTT",
            body: JSON.stringify({ runwayInUse: "34L" }),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "POST",
            pathPattern: "/simulation/speed",
            path: "/simulation/speed",
            body: JSON.stringify({ speedMultiplier: 2 }),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "GET",
            pathPattern: "/api/scenario/weather",
            path: "/api/scenario/weather",
            body: "",
          })
        )
      )
    ).toEqual([]);
  });

  it("parses STCA RED_CONFLICT and skips invalid levels or empty callsigns", () => {
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 10,
          wallTime: "2026-12-28T00:00:10Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "WHITE_CONFLICT",
          to: "RED_CONFLICT",
          currentSeparationViolation: true,
        })
      )[0]!
    ).toMatchObject({
      category: "alert",
      summary: "STCA JAL1/ANA2 WHITE_CONFLICT → RED_CONFLICT",
    });
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 11,
          wallTime: "2026-12-28T00:00:11Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "SAFE",
          to: "CLEAR",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 12,
          wallTime: "2026-12-28T00:00:12Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "AMBER",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 13,
          wallTime: "2026-12-28T00:00:13Z",
          callsignA: "",
          callsignB: "ANA2",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 14,
          wallTime: "2026-12-28T00:00:14Z",
          callsignA: "JAL1",
          callsignB: "",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 15,
          wallTime: "",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 1.25,
          wallTime: "2026-12-28T00:00:15Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);
  });

  it("skips MSAW records with invalid sides and formats both-null sides as dashes", () => {
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 20,
          wallTime: "2026-12-28T00:00:20Z",
          callsign: "JAL1",
          from: null,
          to: null,
        })
      )[0]!.summary
    ).toBe("MSAW — → —");
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 21,
          wallTime: "2026-12-28T00:00:21Z",
          callsign: "JAL1",
          from: "HIGH",
          to: "LOW",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 22,
          wallTime: "2026-12-28T00:00:22Z",
          callsign: "JAL1",
          from: "MSA",
          to: 1,
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 23,
          wallTime: "2026-12-28T00:00:23Z",
          callsign: "",
          from: "MSA",
          to: "LOW",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: -1,
          wallTime: "2026-12-28T00:00:24Z",
          callsign: "JAL1",
          from: "MSA",
          to: "LOW",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 24,
          wallTime: null,
          callsign: "JAL1",
          from: "MSA",
          to: "LOW",
        })
      )
    ).toEqual([]);
  });

  it("skips whitespace-only lines and still parses padded JSON", () => {
    const padded = `  ${line(operatorInput({ body: controlBody }))}  `;
    const events = parseSessionActions(`   \n\t\n${padded}\n  \n`);
    expect(events).toHaveLength(1);
    expect(events[0]!.summary).toBe("HDG 270 ALT 8000 GS 220");
    expect(parseSessionActions("   \n\t  \n")).toEqual([]);
  });

  it("falls back when auto-spawn start templates or sim speed multiplier are missing", () => {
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
            }),
          })
        )
      )[0]!.summary
    ).toBe("AUTO-SPAWN START");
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
              templates: {},
            }),
          })
        )
      )[0]!.summary
    ).toBe("AUTO-SPAWN START");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/simulation/speed",
            path: "/simulation/speed",
            callsign: null,
            body: JSON.stringify({}),
          })
        )
      )[0]!.summary
    ).toBe("SIM SPEED");
  });

  it("summarizes emergency NONE altitude bounds clearance sector and final fallbacks", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/emergency",
            path: "/api/aircraft/JAL1/emergency",
            body: JSON.stringify({ emergency: "NONE" }),
          })
        )
      )[0]!.summary
    ).toBe("EMERG NONE");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
            path: "/api/aircraft/JAL1/altitude-constraint",
            body: JSON.stringify({
              fix: "XAC",
              constraint: "AT_OR_ABOVE",
              altitudeFt: 8000,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ALT AT_OR_ABOVE XAC 8000");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
            path: "/api/aircraft/JAL1/altitude-constraint",
            body: JSON.stringify({
              fix: "XAC",
              constraint: "AT_OR_BELOW",
              altitudeFt: 6000,
            }),
          })
        )
      )[0]!.summary
    ).toBe("ALT AT_OR_BELOW XAC 6000");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
            path: "/api/aircraft/JAL1/altitude-constraint",
            body: JSON.stringify({
              fix: "XAC",
              constraint: "AT",
            }),
          })
        )
      )[0]!.summary
    ).toBe("ALT");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/atc-clearance",
            path: "/api/aircraft/JAL1/atc-clearance",
            body: JSON.stringify({ instructedHeading: 270 }),
          })
        )
      )[0]!.summary
    ).toBe("CLR");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/sector-handoff",
            path: "/api/aircraft/JAL1/sector-handoff",
            body: JSON.stringify({}),
          })
        )
      )[0]!.summary
    ).toBe("SECTOR");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/sector-handoff",
            path: "/api/aircraft/JAL1/sector-handoff",
            body: JSON.stringify({ handedOff: "true" }),
          })
        )
      )[0]!.summary
    ).toBe("SECTOR");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/final-approach",
            path: "/api/aircraft/JAL1/final-approach",
            body: JSON.stringify({ airportIcao: "RJTT" }),
          })
        )
      )[0]!.summary
    ).toBe("FINAL");
  });

  it("falls back for incomplete remaining instruction bodies and zero finite fields", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: JSON.stringify({
              instructedHeading: 0,
              instructedAltitude: 0,
              instructedGroundSpeed: 0,
              instructedIndicatedAirspeed: 0,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HDG 0 ALT 0 IAS 0");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: JSON.stringify({
              instructedHeading: 90,
              instructedAltitude: 5000,
              instructedGroundSpeed: 180,
              instructedIndicatedAirspeed: "250",
              instructedMach: 0,
            }),
          })
        )
      )[0]!.summary
    ).toBe("HDG 90 ALT 5000 M0");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: '{"instructedHeading":1e999,"instructedAltitude":8000,"instructedGroundSpeed":220}',
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/direct-to",
            path: "/api/aircraft/JAL1/direct-to",
            body: JSON.stringify({ fixName: "" }),
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/direct-to",
            path: "/api/aircraft/JAL1/direct-to",
            body: JSON.stringify({ fixName: "XAC", resumeFlightPlan: 1 }),
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO XAC");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/go-around",
            path: "/api/aircraft/JAL1/go-around",
            body: JSON.stringify({
              airportIcao: "RJTT",
              runwayDesignator: "34L",
            }),
          })
        )
      )[0]!.summary
    ).toBe("GA");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/tower-handoff",
            path: "/api/aircraft/JAL1/tower-handoff",
            body: JSON.stringify({ airportIcao: "RJTT" }),
          })
        )
      )[0]!.summary
    ).toBe("TOWER");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/flightplan",
            path: "/api/aircraft/JAL1/flightplan",
            body: JSON.stringify({
              departureAirport: "RJTT",
              arrivalAirport: "RJAA",
              cruiseAltitude: 10000,
              cruiseSpeed: 250,
              route: "A B",
            }),
          })
        )
      )[0]!.summary
    ).toBe("FPL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/squawk",
            path: "/api/aircraft/JAL1/squawk",
            body: JSON.stringify({ squawk: "" }),
          })
        )
      )[0]!.summary
    ).toBe("SQUAWK");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/emergency",
            path: "/api/aircraft/JAL1/emergency",
            body: JSON.stringify({ emergency: 7700 }),
          })
        )
      )[0]!.summary
    ).toBe("EMERG");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/hold",
            path: "/api/aircraft/JAL1/hold",
            body: JSON.stringify({ fixName: "" }),
          })
        )
      )[0]!.summary
    ).toBe("HOLD");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/{callsign}/assign-procedure",
            path: "/api/aircraft/JAL1/assign-procedure",
            body: JSON.stringify({ procedureId: "" }),
          })
        )
      )[0]!.summary
    ).toBe("PROC");
  });

  it("falls back to the action name when the body is not valid JSON for each route", () => {
    const routes: Array<{
      pathPattern: string;
      path: string;
      method?: string;
      actionName: string;
    }> = [
      {
        pathPattern: "/api/aircraft/control/{callsign}",
        path: "/api/aircraft/control/JAL1",
        actionName: "CONTROL",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
        actionName: "HOLD",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/final-approach",
        path: "/api/aircraft/JAL1/final-approach",
        actionName: "FINAL",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/go-around",
        path: "/api/aircraft/JAL1/go-around",
        actionName: "GA",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/depart",
        path: "/api/aircraft/JAL1/depart",
        actionName: "DEP",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/tower-handoff",
        path: "/api/aircraft/JAL1/tower-handoff",
        actionName: "TOWER",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
        path: "/api/aircraft/JAL1/altitude-constraint",
        actionName: "ALT",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/assign-procedure",
        path: "/api/aircraft/JAL1/assign-procedure",
        actionName: "PROC",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/flightplan",
        path: "/api/aircraft/JAL1/flightplan",
        actionName: "FPL",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/atc-clearance",
        path: "/api/aircraft/JAL1/atc-clearance",
        actionName: "CLR",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/squawk",
        path: "/api/aircraft/JAL1/squawk",
        actionName: "SQUAWK",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/emergency",
        path: "/api/aircraft/JAL1/emergency",
        actionName: "EMERG",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/sector-handoff",
        path: "/api/aircraft/JAL1/sector-handoff",
        actionName: "SECTOR",
      },
      {
        pathPattern: "/api/atis/{airportIcao}",
        path: "/api/atis/RJTT",
        method: "PUT",
        actionName: "ATIS",
      },
      {
        pathPattern: "/api/scenario/auto-spawn/start",
        path: "/api/scenario/auto-spawn/start",
        actionName: "AUTO-SPAWN START",
      },
      {
        pathPattern: "/simulation/speed",
        path: "/simulation/speed",
        method: "PUT",
        actionName: "SIM SPEED",
      },
      {
        pathPattern: "/api/aircraft/{callsign}/direct-to",
        path: "/api/aircraft/JAL1/direct-to",
        actionName: "DIRECT TO",
      },
    ];
    for (const route of routes) {
      expect(
        parseSessionActions(
          line(
            operatorInput({
              method: route.method ?? "POST",
              pathPattern: route.pathPattern,
              path: route.path,
              body: "{not-json",
            })
          )
        )[0]!.summary
      ).toBe(route.actionName);
    }
  });

  it("skips non-object JSON lines unknown kinds and incomplete operator records", () => {
    const valid = line(operatorInput({ body: controlBody }));
    expect(
      parseSessionActions(
        ["null", "[]", "1", '"OPERATOR_INPUT"', "{}", valid].join("\n")
      )
    ).toHaveLength(1);
    expect(
      parseSessionActions(
        line(operatorInput({ kind: undefined, body: controlBody }))
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          wallTime: "2026-12-28T00:00:30Z",
          callsignA: "JAL1",
          callsignB: "ANA2",
          from: "SAFE",
          to: "WHITE_CONFLICT",
        })
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          wallTime: "2026-12-28T00:00:31Z",
          callsign: "JAL1",
          from: "MSA",
          to: "LOW",
        })
      )
    ).toEqual([]);
    expect(parseSessionActions("")).toEqual([]);
  });
});

function omitKey(
  body: Record<string, unknown>,
  key: string
): Record<string, unknown> {
  const next = { ...body };
  delete next[key];
  return next;
}

function expectSummary(
  overrides: Record<string, unknown>,
  body: Record<string, unknown>,
  expected: string
) {
  expect(
    parseSessionActions(
      line(operatorInput({ ...overrides, body: JSON.stringify(body) }))
    )[0]!.summary
  ).toBe(expected);
}

describe("summarize field guards and coerce boundaries", () => {
  const controlFull = {
    instructedHeading: 270,
    instructedAltitude: 8000,
    instructedGroundSpeed: 220,
  };

  it("falls back when hold or direct-to fixName is missing", () => {
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
      },
      { turnDirection: "LEFT", inboundCourseDeg: 90 },
      "HOLD"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/direct-to",
        path: "/api/aircraft/JAL1/direct-to",
      },
      { resumeFlightPlan: false },
      "DIRECT TO"
    );
  });

  it("falls back to CONTROL when each required control field is missing alone", () => {
    expectSummary({}, omitKey(controlFull, "instructedHeading"), "CONTROL");
    expectSummary({}, omitKey(controlFull, "instructedAltitude"), "CONTROL");
    expectSummary({}, omitKey(controlFull, "instructedGroundSpeed"), "CONTROL");
  });

  it("falls back when each final go-around depart and tower field is missing alone", () => {
    const finalFull = {
      airportIcao: "RJTT",
      runwayDesignator: "34L",
    };
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/final-approach",
        path: "/api/aircraft/JAL1/final-approach",
      },
      omitKey(finalFull, "airportIcao"),
      "FINAL"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/final-approach",
        path: "/api/aircraft/JAL1/final-approach",
      },
      omitKey(finalFull, "runwayDesignator"),
      "FINAL"
    );

    const gaFull = { ...finalFull, climbAltitudeFt: 3000 };
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/go-around",
        path: "/api/aircraft/JAL1/go-around",
      },
      omitKey(gaFull, "airportIcao"),
      "GA"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/go-around",
        path: "/api/aircraft/JAL1/go-around",
      },
      omitKey(gaFull, "runwayDesignator"),
      "GA"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/go-around",
        path: "/api/aircraft/JAL1/go-around",
      },
      omitKey(gaFull, "climbAltitudeFt"),
      "GA"
    );

    const depFull = { ...gaFull, initialHeadingDeg: 160 };
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/depart",
        path: "/api/aircraft/JAL1/depart",
      },
      omitKey(depFull, "airportIcao"),
      "DEP"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/depart",
        path: "/api/aircraft/JAL1/depart",
      },
      omitKey(depFull, "runwayDesignator"),
      "DEP"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/depart",
        path: "/api/aircraft/JAL1/depart",
      },
      omitKey(depFull, "climbAltitudeFt"),
      "DEP"
    );

    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/tower-handoff",
        path: "/api/aircraft/JAL1/tower-handoff",
      },
      omitKey(finalFull, "airportIcao"),
      "TOWER"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/tower-handoff",
        path: "/api/aircraft/JAL1/tower-handoff",
      },
      omitKey(finalFull, "runwayDesignator"),
      "TOWER"
    );
  });

  it("falls back when altitude constraint flightplan and auto-spawn fields are missing alone", () => {
    const altFull = {
      fix: "XAC",
      constraint: "AT",
      altitudeFt: 8000,
    };
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
        path: "/api/aircraft/JAL1/altitude-constraint",
      },
      omitKey(altFull, "fix"),
      "ALT"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
        path: "/api/aircraft/JAL1/altitude-constraint",
      },
      omitKey(altFull, "constraint"),
      "ALT"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/altitude-constraint",
        path: "/api/aircraft/JAL1/altitude-constraint",
      },
      omitKey(altFull, "altitudeFt"),
      "ALT"
    );

    const fplFull = {
      departureAirport: "RJTT",
      arrivalAirport: "RJAA",
      cruiseAltitude: 10000,
      cruiseSpeed: 250,
      route: [{ fix: "A" }],
    };
    for (const key of [
      "departureAirport",
      "arrivalAirport",
      "cruiseAltitude",
      "cruiseSpeed",
    ] as const) {
      expectSummary(
        {
          pathPattern: "/api/aircraft/{callsign}/flightplan",
          path: "/api/aircraft/JAL1/flightplan",
        },
        omitKey(fplFull, key),
        "FPL"
      );
    }
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/flightplan",
        path: "/api/aircraft/JAL1/flightplan",
      },
      omitKey(fplFull, "route"),
      "FPL"
    );

    const spawnFull = {
      intervalSeconds: 60,
      maxAircraft: 20,
      templates: [{}],
    };
    expectSummary(
      {
        pathPattern: "/api/scenario/auto-spawn/start",
        path: "/api/scenario/auto-spawn/start",
        callsign: null,
      },
      omitKey(spawnFull, "intervalSeconds"),
      "AUTO-SPAWN START"
    );
    expectSummary(
      {
        pathPattern: "/api/scenario/auto-spawn/start",
        path: "/api/scenario/auto-spawn/start",
        callsign: null,
      },
      omitKey(spawnFull, "maxAircraft"),
      "AUTO-SPAWN START"
    );
    expectSummary(
      {
        pathPattern: "/api/scenario/auto-spawn/start",
        path: "/api/scenario/auto-spawn/start",
        callsign: null,
      },
      omitKey(spawnFull, "templates"),
      "AUTO-SPAWN START"
    );
  });

  it("covers hold published EFC-only EAT-only and unpublished timing branches", () => {
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
      },
      { fixName: "ELGAR", asPublished: true, efcTime: "1430" },
      "HOLD ELGAR AS PUBLISHED EFC 1430"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
      },
      { fixName: "ELGAR", asPublished: true, eatTime: "1445" },
      "HOLD ELGAR AS PUBLISHED EAT 1445"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
      },
      { fixName: "ABENO", turnDirection: "LEFT", eatTime: "1200" },
      "HOLD ABENO L EAT 1200"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/hold",
        path: "/api/aircraft/JAL1/hold",
      },
      { fixName: "ABENO", turnDirection: "LEFT", efcTime: "1300" },
      "HOLD ABENO L EFC 1300"
    );
  });

  it("falls back on ATIS runway and partial wind or qnh payloads", () => {
    expectSummary(
      {
        method: "PUT",
        pathPattern: "/api/atis/{airportIcao}",
        path: "/api/atis/RJTT",
        callsign: null,
      },
      { informationIdent: "B" },
      "ATIS"
    );
    expectSummary(
      {
        method: "PUT",
        pathPattern: "/api/atis/{airportIcao}",
        path: "/api/atis/RJTT",
        callsign: null,
      },
      {
        runwayInUse: "34L",
        wind: { directionDeg: 90 },
      },
      "ATIS"
    );
    expectSummary(
      {
        method: "PUT",
        pathPattern: "/api/atis/{airportIcao}",
        path: "/api/atis/RJTT",
        callsign: null,
      },
      {
        runwayInUse: "34L",
        qnhHpa: "1013",
      },
      "ATIS"
    );
  });

  it("keeps STCA and MSAW alerts non-failed and rejects partial invalid sides", () => {
    const stca = parseSessionActions(
      line({
        kind: "CONFLICT_ALERT_CHANGE",
        simTimeSeconds: 50,
        wallTime: "2026-12-28T00:00:50Z",
        callsignA: "JAL1",
        callsignB: "ANA2",
        from: "SAFE",
        to: "WHITE_CONFLICT",
      })
    )[0]!;
    expect(stca).toMatchObject({
      category: "alert",
      failed: false,
      summary: "STCA JAL1/ANA2 SAFE → WHITE_CONFLICT",
    });

    expect(
      parseSessionActions(
        line({
          kind: "CONFLICT_ALERT_CHANGE",
          simTimeSeconds: 51,
          wallTime: "2026-12-28T00:00:51Z",
          callsignA: "JAL1",
          callsignB: "",
          from: "SAFE",
          to: "RED_CONFLICT",
        })
      )
    ).toEqual([]);

    const msaw = parseSessionActions(
      line({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: 52,
        wallTime: "2026-12-28T00:00:52Z",
        callsign: "JAL1",
        from: "MSA",
        to: "LOW",
      })
    )[0]!;
    expect(msaw).toMatchObject({ failed: false, summary: "MSAW MSA → LOW" });

    expect(
      parseSessionActions(
        line({
          kind: "MSAW_ALERT_CHANGE",
          simTimeSeconds: 53,
          wallTime: "2026-12-28T00:00:53Z",
          callsign: "JAL1",
          from: "MSA",
          to: "HIGH",
        })
      )
    ).toEqual([]);
  });

  it("parses JSON lines with leading and trailing spaces in the file line", () => {
    const padded = `  ${line(operatorInput({ body: JSON.stringify(controlFull) }))}  `;
    const events = parseSessionActions(`${padded}\n`);
    expect(events).toHaveLength(1);
    expect(events[0]!.summary).toBe("HDG 270 ALT 8000 GS 220");
  });

  it("requires string method and pathPattern for route match and weather exclusion", () => {
    const body = JSON.stringify(controlFull);
    const keep = line(operatorInput({ body }));
    const weather = line(
      operatorInput({
        method: "PUT",
        pathPattern: "/api/scenario/weather",
        path: "/api/scenario/weather",
        callsign: null,
        body: JSON.stringify({ cells: [] }),
      })
    );
    expect(
      parseSessionActions(
        [
          weather,
          line(operatorInput({ method: 1, body })),
          line(operatorInput({ pathPattern: 1, body })),
          line(
            operatorInput({
              method: 1,
              pathPattern: "/api/scenario/weather",
              path: "/api/scenario/weather",
              callsign: null,
              body: JSON.stringify({ cells: [] }),
            })
          ),
          line(
            operatorInput({
              method: "PUT",
              pathPattern: 1,
              path: "/api/scenario/weather",
              callsign: null,
              body: JSON.stringify({ cells: [] }),
            })
          ),
          keep,
        ].join("\n")
      ).map((event) => event.summary)
    ).toEqual(["HDG 270 ALT 8000 GS 220"]);
  });

  it("skips operator input when the top-level JSON value is not an object record", () => {
    const keep = line(operatorInput({ body: JSON.stringify(controlFull) }));
    expect(parseSessionActions(["true", "1", keep].join("\n"))).toHaveLength(1);
  });

  it("falls back to sim speed when speedMultiplier is missing", () => {
    expectSummary(
      {
        method: "PUT",
        pathPattern: "/simulation/speed",
        path: "/simulation/speed",
        callsign: null,
      },
      {},
      "SIM SPEED"
    );
  });

  it("does not add cruise segment when only one of cruise altitude or speed is set", () => {
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/assign-procedure",
        path: "/api/aircraft/JAL1/assign-procedure",
      },
      { procedureId: "VAMOS4", cruiseAltitude: 10000 },
      "PROC VAMOS4"
    );
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/assign-procedure",
        path: "/api/aircraft/JAL1/assign-procedure",
      },
      { procedureId: "VAMOS4", cruiseSpeed: 250 },
      "PROC VAMOS4"
    );
  });

  it("falls back on clearance when control fields are incomplete inside clearance body", () => {
    expectSummary(
      {
        pathPattern: "/api/aircraft/{callsign}/atc-clearance",
        path: "/api/aircraft/JAL1/atc-clearance",
      },
      omitKey(controlFull, "instructedGroundSpeed"),
      "CLR"
    );
  });

  it("keeps ATIS runway summary when wind and qnh keys are absent", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: "/api/atis/RJTT",
            callsign: null,
            body: JSON.stringify({ runwayInUse: "34L" }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS RJTT RWY 34L");
  });

  it("falls back when control body is a non-string or the JSON null literal", () => {
    expect(
      parseSessionActions(line(operatorInput({ body: 1 })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: null })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "null" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "[1]" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "" })))[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(line(operatorInput({ body: "{not-json" })))[0]!
        .summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            body: {
              instructedHeading: 270,
              instructedAltitude: 8000,
              instructedGroundSpeed: 220,
            },
          })
        )
      )[0]!.summary
    ).toBe("HDG 270 ALT 8000 GS 220");
  });

  it("falls back when summarizeParsed routes receive a non-string path", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            path: null,
            body: JSON.stringify(controlFull),
          })
        )
      )[0]!.summary
    ).toBe("CONTROL");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            method: "PUT",
            pathPattern: "/api/atis/{airportIcao}",
            path: null,
            callsign: null,
            body: JSON.stringify({ runwayInUse: "34L" }),
          })
        )
      )[0]!.summary
    ).toBe("ATIS");
  });

  it("returns fixed action names for sim and auto-spawn stop even with object bodies", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/simulation/start",
            path: "/simulation/start",
            callsign: null,
            body: JSON.stringify({ ignored: true }),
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
            body: JSON.stringify({ ignored: true }),
          })
        )
      )[0]!.summary
    ).toBe("SIM PAUSE");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/scenario/auto-spawn/stop",
            path: "/api/scenario/auto-spawn/stop",
            callsign: null,
            body: JSON.stringify({ ignored: true }),
          })
        )
      )[0]!.summary
    ).toBe("AUTO-SPAWN STOP");
  });

  it("falls back when control-direct path is missing or not a string", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: 12,
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
    expect(
      parseSessionActions(
        line(
          operatorInput({
            pathPattern: "/api/aircraft/control/{callsign}/direct/{fixName}",
            path: "/api/aircraft/control/JAL1/direct/",
            body: "",
          })
        )
      )[0]!.summary
    ).toBe("DIRECT TO");
  });

  it("skips top-level JSON null arrays and msaw-shaped non-msaw kinds", () => {
    const keep = line(operatorInput({ body: JSON.stringify(controlFull) }));
    expect(
      parseSessionActions(["null", "[]", "{}", keep].join("\n"))
    ).toHaveLength(1);
    expect(
      parseSessionActions(
        line({
          kind: "WEATHER_ALERT_CHANGE",
          simTimeSeconds: 4,
          wallTime: "2026-12-28T00:00:04Z",
          callsign: "JAL1",
          from: "MSA",
          to: "LOW",
        })
      )
    ).toEqual([]);
  });

  it("tags conflict and msaw rows as alert category", () => {
    const stca = parseSessionActions(
      line({
        kind: "CONFLICT_ALERT_CHANGE",
        simTimeSeconds: 5,
        wallTime: "2026-12-28T00:00:05Z",
        callsignA: "JAL1",
        callsignB: "ANA2",
        from: "SAFE",
        to: "WHITE_CONFLICT",
        currentSeparationViolation: false,
      })
    )[0]!;
    expect(stca.category).toBe("alert");
    expect(stca.failed).toBe(false);
    expect(stca.summary).toBe("STCA JAL1/ANA2 SAFE → WHITE_CONFLICT");

    const msaw = parseSessionActions(
      line({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: 6,
        wallTime: "2026-12-28T00:00:06Z",
        callsign: "JAL1",
        from: null,
        to: "LOW",
      })
    )[0]!;
    expect(msaw.category).toBe("alert");
    expect(msaw.summary).toBe("MSAW — → LOW");
  });

  it("rejects negative sim time and non-finite wall time for instructions", () => {
    expect(
      parseSessionActions(
        line(
          operatorInput({
            simTimeSeconds: -1,
            body: JSON.stringify(controlFull),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            wallTime: Number.NaN,
            body: JSON.stringify(controlFull),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            wallTime: "",
            body: JSON.stringify(controlFull),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            wallTime: null,
            body: JSON.stringify(controlFull),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            wallTime: true,
            body: JSON.stringify(controlFull),
          })
        )
      )
    ).toEqual([]);
    expect(
      parseSessionActions(
        line(
          operatorInput({
            wallTime: 42,
            body: JSON.stringify(controlFull),
          })
        )
      )[0]!.wallTime
    ).toBe("42");
  });

  it("skips invalid JSON lines without inventing placeholder events", () => {
    const keep = line(operatorInput({ body: JSON.stringify(controlFull) }));
    expect(parseSessionActions(["{", keep].join("\n"))).toHaveLength(1);
    expect(parseSessionActions(["", keep].join("\n"))).toHaveLength(1);
  });
});

describe("formatSessionActionCountSummary zero counts", () => {
  it("pluralizes instruction and alert labels at zero", () => {
    expect(
      formatSessionActionCountSummary({
        instructions: 0,
        failed: 0,
        alerts: 0,
      })
    ).toBe("0 instructions / 0 failed / 0 alerts");
    expect(countSessionActions([])).toEqual({
      instructions: 0,
      failed: 0,
      alerts: 0,
    });
    expect(
      formatSessionActionRow({
        simTimeSeconds: 0,
        wallTime: "0",
        callsign: "—",
        category: "instruction",
        failed: true,
        summary: "FAILED 0 CONTROL",
      })
    ).toBe("00:00:00 — FAILED 0 CONTROL");
  });
});
