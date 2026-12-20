"use client";

import React, { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import SelectedAircraftConflictsPanel from "./selectedAircraftConflictsPanel";
import ControllerSidePanel from "./controllerSidePanel";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as conflictApi from "@/utility/api/conflict";
import type { ConflictAlertDto } from "@/utility/api/conflict";

jest.mock("@/utility/api/conflict", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/conflict")>(
    "@/utility/api/conflict"
  );
  return { ...actual, fetchAircraftConflicts: jest.fn() };
});

// Siblings of the conflicts panel inside ControllerSidePanel are irrelevant here.
jest.mock("@/components/selectedCallsignDisplay", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/flightPlanDisplay", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/instructionMemo", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/routeInfoDisplaySetting", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/radarViewSetting", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/dataBlockDisplaySetting", () => ({
  __esModule: true,
  default: () => <div />,
}));

function SetCallsign({ callsign }: { callsign: string }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

const pair = (other: string): ConflictAlertDto => ({
  callsignA: "ANA601",
  callsignB: other,
  riskLevel: 72,
  alertLevel: "RED_CONFLICT",
  timeToClosest: 30,
  closestHorizontalDistance: 2.5,
  closestVerticalDistance: 400,
  conflictPredicted: true,
  currentSeparationViolation: false,
  currentHorizontalDistance: 5.0,
  currentVerticalDistance: 1200,
  requiredHorizontalSeparationNm: 3.0,
  horizontalMinimumKind: "TERMINAL",
});

/** Tailwind (incl. variant-prefixed) or inline-style rules that make an element a scroll container. */
const SCROLL_CLASS = /^(?:[\w[\]-]+:)*overflow(?:-[xy])?-(?:auto|scroll)$/;

function scrollsReason(el: Element): string | null {
  const token = (el.getAttribute("class") ?? "")
    .split(/\s+/)
    .find((t) => SCROLL_CLASS.test(t));
  if (token) return `class "${token}"`;
  const style = (el as HTMLElement).style;
  for (const prop of ["overflow", "overflowX", "overflowY"] as const) {
    if (/^(auto|scroll)$/.test(style[prop]))
      return `style ${prop}:${style[prop]}`;
  }
  return null;
}

/** Ancestors of `from` (inclusive) up to, but excluding, `stopAt` (default: document.body's parent). */
function scrollingAncestors(from: Element, stopAt: Element | null): string[] {
  const hits: string[] = [];
  for (
    let el: Element | null = from;
    el && el !== stopAt && el !== document.documentElement;
    el = el.parentElement
  ) {
    const reason = scrollsReason(el);
    if (reason) {
      hits.push(
        `<${el.tagName.toLowerCase()} data-testid="${el.getAttribute("data-testid") ?? ""}"> ${reason}`
      );
    }
  }
  return hits;
}

describe("STCA pairs (selected) heading must never sit inside a scroll container", () => {
  beforeEach(() => {
    (conflictApi.fetchAircraftConflicts as jest.Mock).mockResolvedValue([
      pair("SKY605"),
      pair("JAL202"),
      pair("ANA404"),
    ]);
  });

  it("no ancestor of the heading scrolls when the panel is rendered alone", async () => {
    render(
      <SelectedAircraftProvider>
        <SetCallsign callsign="ANA601" />
        <SelectedAircraftConflictsPanel />
      </SelectedAircraftProvider>
    );
    const heading = await screen.findByTestId(
      "selected-aircraft-conflicts-heading"
    );
    // Heading mounts at · 0 before fetch; wait for the mocked pairs.
    await waitFor(() => {
      expect(heading.textContent).toMatch(/^STCA pairs \(selected\) · 3$/);
    });
    expect(scrollingAncestors(heading, null)).toEqual([]);
  });

  it("inside the controller side panel only the panel root scrolls, never anything between it and the heading", async () => {
    render(
      <SelectedAircraftProvider>
        <SetCallsign callsign="ANA601" />
        <ControllerSidePanel />
      </SelectedAircraftProvider>
    );
    const heading = await screen.findByTestId(
      "selected-aircraft-conflicts-heading"
    );
    await waitFor(() => {
      expect(heading.textContent).toMatch(/^STCA pairs \(selected\) · 3$/);
    });
    const root = screen.getByTestId("controller-side-panel");
    expect(root.contains(heading)).toBe(true);
    expect(scrollsReason(root)).not.toBeNull(); // the one allowed scroller
    expect(scrollingAncestors(heading, root)).toEqual([]);
  });

  it("the detector itself flags the wrapping mistake (self-check)", () => {
    const wrapper = document.createElement("div");
    wrapper.className = "max-h-14 overflow-y-auto";
    const heading = document.createElement("div");
    wrapper.appendChild(heading);
    document.body.appendChild(wrapper);
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.className = "md:overflow-y-scroll";
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.className = "";
    wrapper.style.overflowY = "auto";
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.style.overflowY = "";
    wrapper.className = "overflow-hidden";
    expect(scrollingAncestors(heading, null)).toHaveLength(0);
    wrapper.remove();
  });
});
