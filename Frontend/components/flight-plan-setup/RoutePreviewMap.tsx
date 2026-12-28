"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/context/localeContext";
import {
  infoStatus,
  type SetupStatus,
} from "@/utility/flightPlanSetup/setupStatus";
import type { ScenarioAircraft } from "@/types/scenario";
import type { Waypoint } from "@/utility/AtsRouteManager/RouteInterfaces/Waypoint";
import type { RadioNavigationAid } from "@/utility/AtsRouteManager/RouteInterfaces/RadioNavigationAid";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { JapanOutline } from "@/utility/AtsRouteManager/atsRoutesLoader";
import { drawPublishedRoutes } from "@/utility/flightPlanSetup/routePreviewCanvasDraw";
import {
  buildFixLookup,
  computeBounds,
  DEFAULT_CENTER,
  DEFAULT_RANGE,
  distanceToSegment,
  nearestCatalogFix,
  NEAREST_FIX_MAX_KM,
  pickHitTarget,
  previewCanvasToGeo,
  SEGMENT_HIT_PX,
  toCanvas,
  type RoutePreviewPickTarget,
} from "@/utility/flightPlanSetup/routePreviewGeometry";
import { drawRoutePreviewWeatherCells } from "@/utility/flightPlanSetup/routePreviewWeatherDraw";
import type { WeatherCell } from "@/utility/api/weather";
import type { RoutePreviewPickPayload } from "./routePreviewTypes";
import { RoutePreviewMapChrome } from "./RoutePreviewMapChrome";
import { useObservedSize } from "./useObservedSize";
import { toRadians } from "@/utility/measure/rangeBearing";

const RNAV_AIRWAY_COLOR = "#376";
const ATS_LOWER_AIRWAY_COLOR = "#0ff";
const PUBLISHED_ROUTE_ALPHA = 0.28;

interface RoutePreviewMapProps {
  selectedAircraft: ScenarioAircraft | null;
  waypoints: Waypoint[];
  radioNavAids: RadioNavigationAid[];
  airportPositions?: Map<string, { latitude: number; longitude: number }>;
  japanOutline?: JapanOutline;
  rnavRoutes?: Route[];
  atsLowerRoutes?: Route[];
  weatherCells?: readonly WeatherCell[];
  className?: string;
  onPickRoute?: (payload: RoutePreviewPickPayload) => void;
  onPickHint?: (status: SetupStatus | null) => void;
  onInitialPositionGeoChange?: (latitude: number, longitude: number) => void;
}

const HEADING_ARROW_LENGTH = 18;
const NOW_DRAG_HIT_PX = 14;

type SegmentPick = {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  insertIndex: number;
};

export function RoutePreviewMap({
  selectedAircraft,
  waypoints,
  radioNavAids,
  airportPositions,
  japanOutline = [],
  rnavRoutes = [],
  atsLowerRoutes = [],
  weatherCells,
  className = "",
  onPickRoute,
  onPickHint,
  onInitialPositionGeoChange,
}: RoutePreviewMapProps) {
  const { locale, t } = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nowPosRef = useRef<{ x: number; y: number } | null>(null);
  const draggingNowRef = useRef(false);
  const dragMovedRef = useRef(false);
  const suppressRouteClickRef = useRef(false);
  const nowPointerActiveRef = useRef(false);
  const onGeoChangeRef = useRef(onInitialPositionGeoChange);
  onGeoChangeRef.current = onInitialPositionGeoChange;
  const pickTargetsRef = useRef<RoutePreviewPickTarget[]>([]);
  const segmentPickRef = useRef<SegmentPick[]>([]);
  const pickContextRef = useRef<{
    center: { latitude: number; longitude: number };
    range: number;
    dispW: number;
    dispH: number;
  } | null>(null);
  const fixLookupRef = useRef<
    Map<string, { latitude: number; longitude: number }>
  >(new Map());

  const [showRnavAirways, setShowRnavAirways] = useState(false);
  const [showAtsLower, setShowAtsLower] = useState(false);
  const [draggingNowMarker, setDraggingNowMarker] = useState(false);

  const { w: dw, h: dh } = useObservedSize(containerRef);

  useEffect(() => {
    nowPosRef.current = null;
    pickTargetsRef.current = [];
    const fixLookup = buildFixLookup(waypoints, radioNavAids, airportPositions);
    fixLookupRef.current = fixLookup;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr =
      typeof window !== "undefined"
        ? Math.min(window.devicePixelRatio || 1, 2)
        : 1;
    const w = dw;
    const h = dh;
    if (w < 2 || h < 2) return;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#0a0a0f";
    ctx.fillRect(0, 0, w, h);

    const drawJapanOutline = (
      c: { latitude: number; longitude: number },
      r: number
    ) => {
      ctx.strokeStyle = "#8b949e";
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = 0.88;
      for (const ring of japanOutline) {
        const pts = ring.map(([la, lo]) => toCanvas(la, lo, c, r, w, h));
        const first = pts[0];
        if (!first) continue;
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < pts.length; i++) {
          const pt = pts[i];
          if (!pt) continue;
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    if (!selectedAircraft) {
      pickContextRef.current = null;
      segmentPickRef.current = [];
      drawJapanOutline(DEFAULT_CENTER, DEFAULT_RANGE);
      ctx.fillStyle = "#6b7280";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(t("fps.chart.empty1"), w / 2, h / 2 - 8);
      ctx.font = "11px monospace";
      ctx.fillText(t("fps.chart.empty2"), w / 2, h / 2 + 10);
      return;
    }

    const fp = selectedAircraft.flightPlan;
    const routeFixes = [
      fp.departureAirport,
      ...fp.route.map((x) => x.fix),
      fp.arrivalAirport,
    ];

    const coordsWithLabels: { lat: number; lon: number; label: string }[] = [];
    const missing: string[] = [];
    for (const fix of routeFixes) {
      const coord = fixLookup.get(fix.toUpperCase());
      if (!coord) {
        missing.push(fix);
        continue;
      }
      coordsWithLabels.push({
        lat: coord.latitude,
        lon: coord.longitude,
        label: fix,
      });
    }
    const { latitude, longitude } = selectedAircraft.initialPosition;
    const allPointsForBounds = [
      ...coordsWithLabels.map((c) => ({ latitude: c.lat, longitude: c.lon })),
      { latitude, longitude },
    ];
    const { center, range } =
      allPointsForBounds.length > 0
        ? computeBounds(allPointsForBounds)
        : { center: DEFAULT_CENTER, range: DEFAULT_RANGE };

    pickContextRef.current = { center, range, dispW: w, dispH: h };

    const points: { x: number; y: number; label: string }[] = [];
    for (const c of coordsWithLabels) {
      const xy = toCanvas(c.lat, c.lon, center, range, w, h);
      points.push({ x: xy.x, y: xy.y, label: c.label });
    }

    drawJapanOutline(center, range);

    drawRoutePreviewWeatherCells(ctx, weatherCells, center, range, w, h);

    if (showAtsLower) {
      drawPublishedRoutes(
        ctx,
        atsLowerRoutes,
        ATS_LOWER_AIRWAY_COLOR,
        PUBLISHED_ROUTE_ALPHA,
        center,
        range,
        w,
        h
      );
    }
    if (showRnavAirways) {
      drawPublishedRoutes(
        ctx,
        rnavRoutes,
        RNAV_AIRWAY_COLOR,
        PUBLISHED_ROUTE_ALPHA,
        center,
        range,
        w,
        h
      );
    }

    if (points.length < 2) {
      pickTargetsRef.current = points.map((p) => ({
        x: p.x,
        y: p.y,
        label: p.label,
      }));
      ctx.fillStyle = "#6b7280";
      ctx.font = "12px monospace";
      ctx.textAlign = "center";
      const centerY = h / 2;
      ctx.fillText(
        t("fps.chart.waypointsNotFound", { callsign: fp.callsign }),
        w / 2,
        centerY - 8
      );
      if (missing.length > 0) {
        ctx.fillText(
          t("fps.chart.missing", { fixes: missing.join(", ") }),
          w / 2,
          centerY + 8
        );
      }
      const pos = toCanvas(latitude, longitude, center, range, w, h);
      const hdg = selectedAircraft.initialPosition.heading;
      const rad = toRadians(90 - hdg);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(
        pos.x + Math.cos(rad) * HEADING_ARROW_LENGTH,
        pos.y - Math.sin(rad) * HEADING_ARROW_LENGTH
      );
      ctx.stroke();
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 5, 0, 2 * Math.PI);
      ctx.fill();
      nowPosRef.current = { x: pos.x, y: pos.y };
      segmentPickRef.current = [];
      return;
    }

    pickTargetsRef.current = points.map((p) => ({
      x: p.x,
      y: p.y,
      label: p.label,
    }));

    segmentPickRef.current = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (!a || !b) continue;
      segmentPickRef.current.push({
        ax: a.x,
        ay: a.y,
        bx: b.x,
        by: b.y,
        insertIndex: i,
      });
    }

    const firstPoint = points[0];
    if (!firstPoint) return;

    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(firstPoint.x, firstPoint.y);
    for (let i = 1; i < points.length; i++) {
      const pt = points[i];
      if (!pt) continue;
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.font = GLOBAL_CONSTANTS.FONT_STYLE_IN_CANVAS;
    points.forEach((p, i) => {
      ctx.fillStyle = "#0a0a0f";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle =
        i === 0 ? "#3b82f6" : i === points.length - 1 ? "#ef4444" : "#22c55e";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#e5e7eb";
      ctx.textAlign = "left";
      ctx.fillText(p.label, p.x + 8, p.y + 4);
    });

    const pos = toCanvas(latitude, longitude, center, range, w, h);
    const hdg = selectedAircraft.initialPosition.heading;
    const hdgRad = toRadians(90 - hdg);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(
      pos.x + Math.cos(hdgRad) * HEADING_ARROW_LENGTH,
      pos.y - Math.sin(hdgRad) * HEADING_ARROW_LENGTH
    );
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#e5e7eb";
    ctx.textAlign = "left";
    ctx.fillText("Now", pos.x + 8, pos.y + 4);
    nowPosRef.current = { x: pos.x, y: pos.y };
  }, [
    selectedAircraft,
    waypoints,
    radioNavAids,
    airportPositions,
    japanOutline,
    dw,
    dh,
    showRnavAirways,
    showAtsLower,
    rnavRoutes,
    atsLowerRoutes,
    weatherCells,
    locale,
    t,
  ]);

  const canvasCssOffset = useCallback(
    (
      e:
        | React.PointerEvent<HTMLCanvasElement>
        | React.MouseEvent<HTMLCanvasElement>
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    },
    []
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!selectedAircraft || !onInitialPositionGeoChange || e.button !== 0) {
        return;
      }
      const p = nowPosRef.current;
      const off = canvasCssOffset(e);
      if (!p || !off) return;
      const dx = off.x - p.x;
      const dy = off.y - p.y;
      if (dx * dx + dy * dy > NOW_DRAG_HIT_PX * NOW_DRAG_HIT_PX) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      draggingNowRef.current = true;
      dragMovedRef.current = false;
      nowPointerActiveRef.current = true;
      setDraggingNowMarker(true);
    },
    [selectedAircraft, onInitialPositionGeoChange, canvasCssOffset]
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!draggingNowRef.current) return;
      const cb = onGeoChangeRef.current;
      if (!cb) return;
      const off = canvasCssOffset(e);
      const pctx = pickContextRef.current;
      if (!off || !pctx) return;
      dragMovedRef.current = true;
      const geo = previewCanvasToGeo(
        off.x,
        off.y,
        pctx.center,
        pctx.range,
        pctx.dispW,
        pctx.dispH
      );
      cb(geo.latitude, geo.longitude);
    },
    [canvasCssOffset]
  );

  const handleCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (draggingNowRef.current) {
        draggingNowRef.current = false;
        setDraggingNowMarker(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* already released */
        }
        if (dragMovedRef.current) {
          suppressRouteClickRef.current = true;
        }
      }
      if (nowPointerActiveRef.current) {
        nowPointerActiveRef.current = false;
        suppressRouteClickRef.current = true;
      }
    },
    []
  );

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (suppressRouteClickRef.current) {
      suppressRouteClickRef.current = false;
      return;
    }
    if (!onPickRoute || !selectedAircraft) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const markerLabel = pickHitTarget(x, y, pickTargetsRef.current);
    if (markerLabel) {
      onPickRoute({ kind: "append", fixName: markerLabel });
      return;
    }

    const pctx = pickContextRef.current;
    if (!pctx) return;

    const geo = previewCanvasToGeo(
      x,
      y,
      pctx.center,
      pctx.range,
      pctx.dispW,
      pctx.dispH
    );
    const nearest = nearestCatalogFix(
      geo.latitude,
      geo.longitude,
      fixLookupRef.current,
      NEAREST_FIX_MAX_KM
    );
    if (!nearest) {
      onPickHint?.(
        infoStatus("fps.chart.noNearbyFix", { km: NEAREST_FIX_MAX_KM })
      );
      return;
    }

    let bestSeg: { insertIndex: number; dist: number } | null = null;
    for (const seg of segmentPickRef.current) {
      const d = distanceToSegment(x, y, seg.ax, seg.ay, seg.bx, seg.by);
      if (d <= SEGMENT_HIT_PX && (!bestSeg || d < bestSeg.dist)) {
        bestSeg = { insertIndex: seg.insertIndex, dist: d };
      }
    }

    if (bestSeg) {
      onPickRoute({
        kind: "insert",
        fixName: nearest.name,
        insertIndex: bestSeg.insertIndex,
      });
    } else {
      onPickRoute({ kind: "append", fixName: nearest.name });
    }
  };

  const interactive =
    Boolean(onPickRoute && selectedAircraft) ||
    Boolean(onInitialPositionGeoChange && selectedAircraft);

  return (
    <div
      className={`border border-atc-border rounded-lg overflow-hidden bg-atc-bg flex flex-col min-h-0 h-full ${className}`}
    >
      <RoutePreviewMapChrome
        selectedAircraft={selectedAircraft}
        showRnavAirways={showRnavAirways}
        showAtsLower={showAtsLower}
        onShowRnavAirways={setShowRnavAirways}
        onShowAtsLower={setShowAtsLower}
      />
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[200px] w-full min-w-0 overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          className={`block w-full h-full select-none touch-none ${
            draggingNowMarker
              ? "cursor-grabbing"
              : interactive
                ? "cursor-pointer"
                : ""
          }`}
          onClick={handleCanvasClick}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
        />
      </div>
      {selectedAircraft && (
        <div className="shrink-0 border-t border-white/10 px-5 py-2 text-xs text-[#d6cbb8]">
          <span className="text-emerald-400">●</span>{" "}
          {t("fps.chart.legendOrigin")}
          <span className="mx-2 text-rose-400">●</span>{" "}
          {t("fps.chart.legendDestination")}
          <span className="mx-2 text-amber-400">▲</span>{" "}
          {t("fps.chart.legendStart")}
        </div>
      )}
    </div>
  );
}
