import { NextRequest } from "next/server";
import { middleware } from "./middleware";

describe("middleware", () => {
  it("does not forward Origin to the Backend, whose CORS rejects other origins", () => {
    const request = new NextRequest("http://localhost:3437/api/atis", {
      method: "POST",
      headers: { Origin: "http://localhost:3437", Accept: "application/json" },
    });

    const forwarded = middleware(request).headers.get(
      "x-middleware-override-headers"
    );

    expect(forwarded).not.toContain("origin");
    expect(forwarded).toContain("accept");
  });
});
