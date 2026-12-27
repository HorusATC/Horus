import React from "react";
import { render, screen } from "@testing-library/react";
import PositionDataLostBanner from "./positionDataLostBanner";

describe("PositionDataLostBanner", () => {
  it("renders status when visible", () => {
    render(<PositionDataLostBanner visible />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("POSITION DATA LOST");
    expect(status).toHaveTextContent("SHOWING LAST RECEIVED");
  });

  it("renders nothing when not visible", () => {
    const { container } = render(<PositionDataLostBanner visible={false} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });
});
