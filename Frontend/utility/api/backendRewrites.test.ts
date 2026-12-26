import { readFileSync } from "node:fs";
import path from "node:path";
import { backendRewrites } from "@/utility/api/backendRewrites.mjs";

const spec = JSON.parse(
  readFileSync(path.join(__dirname, "../../../Backend/openapi.json"), "utf8")
) as { paths: Record<string, unknown> };

const specPaths = new Set(
  Object.keys(spec.paths).map((p) => p.replace(/\{[^}]+\}/g, "{}"))
);

function specPathOf(destination: string): string {
  return destination
    .replace(/^http:\/\/[^/]+/, "")
    .replace(/\?.*$/, "")
    .replace(/:\w+/g, "{}");
}

const originalEnv = process.env;

afterEach(() => {
  process.env = originalEnv;
});

describe("backendRewrites", () => {
  it("points every rewrite at BACKEND_SERVER_IP:BACKEND_SERVER_PORT", () => {
    process.env = {
      ...originalEnv,
      BACKEND_SERVER_IP: "backend",
      BACKEND_SERVER_PORT: "9000",
    };

    const destinations = backendRewrites().map((r) => r.destination);

    expect(destinations.length).toBeGreaterThan(0);
    expect(
      destinations.every((d) => d.startsWith("http://backend:9000/"))
    ).toBe(true);
  });

  it("maps the browser-only prefixes to the Backend paths without /api", () => {
    const byPrefix = (source: string) =>
      backendRewrites().find((r) => r.source === source)?.destination;

    expect(byPrefix("/api/ats/runways")).toMatch(/:8080\/ats\/runways$/);
    expect(byPrefix("/api/aircraft/location/all")).toMatch(
      /:8080\/aircraft\/location\/all$/
    );
    expect(byPrefix("/api/simulation/speed")).toMatch(
      /:8080\/simulation\/speed$/
    );
  });

  it("declares the full set of forwarded browser paths", () => {
    const sources = backendRewrites().map((r) => r.source);

    // Counts, not a copy of the list, so adding a rewrite needs only a number change.
    expect(sources).toHaveLength(44);
    expect(new Set(sources).size).toBe(43);
  });

  it("forwards scenario scheduled, weather, auto-spawn, and the four session recording paths", () => {
    const bySource = new Map(
      backendRewrites().map((r) => [r.source, r.destination])
    );

    expect(bySource.get("/api/aircraft/:callsign/emergency")).toMatch(
      /:8080\/api\/aircraft\/:callsign\/emergency$/
    );
    expect(bySource.get("/api/aircraft/:callsign/sector-handoff")).toMatch(
      /:8080\/api\/aircraft\/:callsign\/sector-handoff$/
    );
    expect(bySource.get("/api/scenario/scheduled")).toMatch(
      /:8080\/api\/scenario\/scheduled$/
    );
    expect(bySource.get("/api/scenario/weather")).toMatch(
      /:8080\/api\/scenario\/weather$/
    );
    expect(bySource.get("/api/scenario/auto-spawn")).toMatch(
      /:8080\/api\/scenario\/auto-spawn$/
    );
    expect(bySource.get("/api/scenario/auto-spawn/start")).toMatch(
      /:8080\/api\/scenario\/auto-spawn\/start$/
    );
    expect(bySource.get("/api/scenario/auto-spawn/stop")).toMatch(
      /:8080\/api\/scenario\/auto-spawn\/stop$/
    );
    expect(bySource.get("/api/session/summary")).toMatch(
      /:8080\/api\/session\/summary$/
    );
    expect(bySource.get("/api/session/tracks.csv")).toMatch(
      /:8080\/api\/session\/tracks\.csv$/
    );
    expect(bySource.get("/api/session/events.jsonl")).toMatch(
      /:8080\/api\/session\/events\.jsonl$/
    );
    expect(bySource.get("/api/session/report")).toMatch(
      /:8080\/api\/session\/report$/
    );
  });

  it("falls back to WHITE_CONFLICT only when level is absent", () => {
    const filtered = backendRewrites().filter(
      (r) => r.source === "/api/conflict/filtered"
    );

    expect(filtered).toHaveLength(2);
    expect(filtered.find((r) => "missing" in r)?.destination).toMatch(
      /\?level=WHITE_CONFLICT$/
    );
    expect(filtered.find((r) => "has" in r)?.destination).not.toMatch(/level=/);
  });

  it("forwards only to paths that exist in Backend/openapi.json", () => {
    const missing = backendRewrites()
      .map((r) => specPathOf(r.destination))
      .filter((p) => !specPaths.has(p));

    const expectedMissing = specPaths.has("/api/scenario/weather")
      ? []
      : ["/api/scenario/weather"];
    expect(missing).toEqual(expectedMissing);
  });
});
