import { AIRCRAFT_LOCATION_DTO_FIELD_PARTITION } from "@/utility/api/location";

describe("AIRCRAFT_LOCATION_DTO_FIELD_PARTITION", () => {
  it("marks emergency as polledDeferred until Frontend maps it into Aircraft", () => {
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.emergency).toBe(
      "polledDeferred"
    );
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.squawk).toBe("polledMapped");
    expect(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION.callsign).toBe("identity");
  });

  it("only uses the closed partition kinds", () => {
    const kinds = Object.values(AIRCRAFT_LOCATION_DTO_FIELD_PARTITION);
    expect(kinds).toContain("polledDeferred");
    expect(kinds).toContain("polledMapped");
    expect(kinds).toContain("identity");
    expect(
      kinds.every((kind) =>
        (["identity", "polledMapped", "polledDeferred"] as const).includes(kind)
      )
    ).toBe(true);
  });
});
