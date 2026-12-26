import {
  AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS,
  AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS,
  AUTO_SPAWN_TEMPLATE_SET_OPTIONS,
  DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS,
  DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT,
  DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID,
  templatesForAutoSpawnSet,
} from "./autoSpawnTemplates";

describe("autoSpawnTemplates", () => {
  it("exposes interval options with default 60", () => {
    expect([...AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS]).toEqual([
      15, 30, 60, 120, 180, 300,
    ]);
    expect(DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS).toBe(60);
  });

  it("exposes max-aircraft options with default 10", () => {
    expect([...AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS]).toEqual([
      5, 10, 15, 20, 30, 50,
    ]);
    expect(DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT).toBe(10);
  });

  it("lists the three template-set labels and defaults to STAR arrivals", () => {
    expect(AUTO_SPAWN_TEMPLATE_SET_OPTIONS.map((o) => o.label)).toEqual([
      "RJTT STAR arrivals",
      "RJTT VAMOS departures",
      "RJTT STAR arrivals + VAMOS departures",
    ]);
    expect(DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID).toBe("rjtt-star-arrivals");
  });

  it("builds RJTT STAR arrivals with 5 aircraft and procedure ids", () => {
    const templates = templatesForAutoSpawnSet("rjtt-star-arrivals");
    expect(templates).toHaveLength(5);
    expect(templates.map((t) => t.procedureId)).toEqual([
      "OSHIMA1A",
      "AKSEL1K",
      "AROSA2C",
      "AKSEL2C",
      "GODIN2A",
    ]);
    for (const template of templates) {
      const position = template.initialPosition;
      expect(position).toBeDefined();
      expect(typeof position.latitude).toBe("number");
      expect(typeof position.longitude).toBe("number");
      expect(typeof position.altitude).toBe("number");
      expect(typeof position.heading).toBe("number");
      expect(typeof position.groundSpeed).toBe("number");
      expect(typeof position.verticalSpeed).toBe("number");
    }
  });

  it("builds RJTT VAMOS departures with 1 aircraft and procedure id", () => {
    const templates = templatesForAutoSpawnSet("rjtt-vamos-departures");
    expect(templates).toHaveLength(1);
    expect(templates[0]?.procedureId).toBe("VAMOS4.RWY34L_34R");
    expect(templates[0]?.initialPosition).toBeDefined();
  });

  it("builds the combined set with 6 aircraft", () => {
    const templates = templatesForAutoSpawnSet(
      "rjtt-star-arrivals-and-vamos-departures"
    );
    expect(templates).toHaveLength(6);
    expect(templates.map((t) => t.procedureId)).toEqual([
      "OSHIMA1A",
      "AKSEL1K",
      "AROSA2C",
      "AKSEL2C",
      "GODIN2A",
      "VAMOS4.RWY34L_34R",
    ]);
    for (const template of templates) {
      expect(template.initialPosition).toBeDefined();
    }
  });
});
