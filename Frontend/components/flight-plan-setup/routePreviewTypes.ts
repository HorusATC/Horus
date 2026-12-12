export type RoutePreviewPickPayload =
  | { kind: "append"; fixName: string }
  | { kind: "insert"; fixName: string; insertIndex: number };
