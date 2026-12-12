export type RblEndpoint =
  | { kind: "aircraft"; callsign: string }
  | { kind: "geo"; latitude: number; longitude: number };

export type RblLine = {
  start: RblEndpoint;
  end: RblEndpoint;
};
