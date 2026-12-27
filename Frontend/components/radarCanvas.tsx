"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import type { RunwayMapGeometry } from "@/utility/AtsRouteManager/routeRenderer";
import { GLOBAL_SETTINGS } from "@/utility/globals/settings";
import { fetchSimulationSpeed } from "@/utility/api/simulation";
import PositionDataLostBanner from "@/components/positionDataLostBanner";
import type { PositionFeedStatus } from "@/utility/api/locationPollStatus";
import { useRouteInfoDisplaySetting } from "@/context/routeInfoDisplaySettingContext";
import { useCenterCoordinate } from "@/context/centerCoordinateContext";
import { useDisplayRange } from "@/context/displayRangeContext";
import { useVelocityVectorLookahead } from "@/context/velocityVectorLookaheadContext";
import { useRangeRingsSetting } from "@/context/rangeRingsSettingContext";
import { useCompassRoseSetting } from "@/context/compassRoseSettingContext";
import { useWeatherDisplaySetting } from "@/context/weatherDisplaySettingContext";
import { useTrackHistoryDisplaySetting } from "@/context/trackHistoryDisplaySettingContext";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { useDataBlockDisplaySetting } from "@/context/dataBlockDisplaySettingContext";
import { useSelectFixMode } from "@/context/selectFixModeContext";
import { useSelectedAircraft } from "@/context/selectedAircraftContext";
import { searchFixName } from "@/utility/AtsRouteManager/FixNameSearch";
import { usePathname } from "next/navigation";
import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import type { RblEndpoint } from "@/types/rblTool";
import { useRblTool } from "@/context/rblToolContext";
import type { WeatherCell } from "@/utility/api/weather";
import { drawRadarFrame } from "@/utility/radar/drawFrame";
import type {
  AtsRouteMapData,
  RadarDrawSnapshot,
} from "@/utility/radar/drawContext";
import {
  applyDoubleBufferDisplay,
  nextDoubleBufferIndex,
} from "@/utility/radar/doubleBufferIndex";
import {
  AIRCRAFT_HIT_RADIUS_PX,
  canvasLocalPoint,
} from "@/utility/radar/pointerMath";
import { isWithinLabelBounds, isWithinRadius } from "@/utility/radar/hitTest";
import { applyLabelPlacements } from "@/utility/radar/labelPlacementSync";
import { startAircraftLocationPoll } from "@/utility/radar/locationPollLoop";
import { startWeatherPoll } from "@/utility/radar/weatherPollLoop";
import { buildSelectedAircraftDisplayUpdate } from "@/utility/radar/selectedAircraftDisplay";

const RadarCanvas: React.FC = () => {
  const primaryCanvasRef = useRef<HTMLCanvasElement>(null);
  const secondaryCanvasRef = useRef<HTMLCanvasElement>(null);
  const canvasRefs = useMemo(() => [primaryCanvasRef, secondaryCanvasRef], []);
  const [controllingAircrafts, setControllingAircrafts] = useState<Aircraft[]>(
    []
  );
  const controllingAircraftsRef = useRef<Aircraft[]>(controllingAircrafts);
  const [selectedAircraft, setSelectedAircraft] = useState<Aircraft | null>(
    null
  );
  const [squawkFilterInput, setSquawkFilterInput] = useState("");
  const [positionFeedStatus, setPositionFeedStatus] =
    useState<PositionFeedStatus>("live");
  const selectedAircraftRef = useRef(selectedAircraft);
  const [atsRouteData, setAtsRouteData] = useState<AtsRouteMapData | null>(
    null
  );
  const [runwayGeometries, setRunwayGeometries] = useState<RunwayMapGeometry[]>(
    []
  );
  const runwayGeometriesRef = useRef(runwayGeometries);
  const bufferIndexRef = useRef<0 | 1>(0);
  const draggingLabelIndexRef = useRef(-1);
  const offsetXRef = useRef(0);
  const offsetYRef = useRef(0);
  const { isDisplaying } = useRouteInfoDisplaySetting();
  const isDisplayingRef = useRef(isDisplaying);
  const { centerCoordinate } = useCenterCoordinate();
  const centerCoordinateRef = useRef(centerCoordinate);
  const { displayRange } = useDisplayRange();
  const displayRangeRef = useRef(displayRange);
  const { durationMinutes } = useVelocityVectorLookahead();
  const velocityVectorDurationRef = useRef(durationMinutes);
  const { rangeRingsSetting } = useRangeRingsSetting();
  const rangeRingsSettingRef = useRef(rangeRingsSetting);
  const { enabled: compassRoseEnabled } = useCompassRoseSetting();
  const compassRoseEnabledRef = useRef(compassRoseEnabled);
  const {
    enabled: weatherDisplayEnabled,
    altitudeBand: weatherAltitudeBand,
    setWindProfile,
  } = useWeatherDisplaySetting();
  const weatherDisplayEnabledRef = useRef(weatherDisplayEnabled);
  const weatherAltitudeBandRef = useRef(weatherAltitudeBand);
  const setWindProfileRef = useRef(setWindProfile);
  const weatherCellsRef = useRef<WeatherCell[]>([]);
  const { trackHistoryDisplaySetting } = useTrackHistoryDisplaySetting();
  const trackHistoryDisplaySettingRef = useRef(trackHistoryDisplaySetting);
  const {
    toolEnabled: rblToolEnabled,
    activeRbl,
    beginOrCompleteEndpoint,
    handleEscape: handleRblEscape,
  } = useRblTool();
  const rblToolEnabledRef = useRef(rblToolEnabled);
  const activeRblRef = useRef(activeRbl);
  const beginOrCompleteEndpointRef = useRef(beginOrCompleteEndpoint);
  const handleRblEscapeRef = useRef(handleRblEscape);
  const { dataBlockDisplaySetting } = useDataBlockDisplaySetting();
  const pathname = usePathname();
  const dataBlockRadarSetting = useMemo<DataBlockDisplaySetting>(() => {
    const operator = pathname === "/operator";
    return {
      ...dataBlockDisplaySetting,
      atcClearanceMemo: operator
        ? false
        : dataBlockDisplaySetting.atcClearanceMemo,
    };
  }, [pathname, dataBlockDisplaySetting]);
  const dataBlockDisplaySettingRef = useRef(dataBlockRadarSetting);
  const { isSelectFixMode, setSelectedFixName, setSelectedFixGeo } =
    useSelectFixMode();
  const {
    setCallsign,
    setInstructedVector,
    setSelectedGeo,
    setSpeedMode,
    setInstructedMach,
    registerApplyInstructedVectorHandler,
  } = useSelectedAircraft();
  const isSelectFixModeRef = useRef(isSelectFixMode);
  const atsRouteDataRef = useRef(atsRouteData);
  const controllerClearanceAltitudeRowRef = useRef(false);
  const squawkHighlightRef = useRef<string | null>(null);
  const simulationSpeedMultiplierRef = useRef(1);

  isDisplayingRef.current = isDisplaying;
  centerCoordinateRef.current = centerCoordinate;
  displayRangeRef.current = displayRange;
  velocityVectorDurationRef.current = durationMinutes;
  rangeRingsSettingRef.current = rangeRingsSetting;
  compassRoseEnabledRef.current = compassRoseEnabled;
  weatherDisplayEnabledRef.current = weatherDisplayEnabled;
  weatherAltitudeBandRef.current = weatherAltitudeBand;
  setWindProfileRef.current = setWindProfile;
  trackHistoryDisplaySettingRef.current = trackHistoryDisplaySetting;
  rblToolEnabledRef.current = rblToolEnabled;
  activeRblRef.current = activeRbl;
  beginOrCompleteEndpointRef.current = beginOrCompleteEndpoint;
  handleRblEscapeRef.current = handleRblEscape;
  dataBlockDisplaySettingRef.current = dataBlockRadarSetting;
  isSelectFixModeRef.current = isSelectFixMode;
  atsRouteDataRef.current = atsRouteData;
  runwayGeometriesRef.current = runwayGeometries;
  selectedAircraftRef.current = selectedAircraft;
  controllingAircraftsRef.current = controllingAircrafts;
  controllerClearanceAltitudeRowRef.current = pathname === "/controller";
  squawkHighlightRef.current =
    squawkFilterInput.trim().length === 4 ? squawkFilterInput.trim() : null;

  useEffect(() => {
    const canvasContainer = document.getElementsByClassName(
      "radarArea"
    )[0] as HTMLElement;

    canvasRefs.forEach((canvasRef) => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = canvasContainer.clientWidth;
        canvas.height = canvasContainer.clientHeight;
      }
    });

    const primaryCanvas = canvasRefs[0]?.current;
    if (primaryCanvas) {
      GLOBAL_SETTINGS.canvasWidth = primaryCanvas.width;
      GLOBAL_SETTINGS.canvasHeight = primaryCanvas.height;
    }

    void initializeAtsRouteData();

    const stopWeatherPoll = startWeatherPoll({
      onCellsUpdated: (cells) => {
        weatherCellsRef.current = cells;
      },
      onWindProfileUpdated: (levels) => {
        setWindProfileRef.current(levels);
      },
    });

    const onMouseDown = (event: MouseEvent) =>
      latestRef.current.onMouseDown(event);
    const onMouseMove = (event: MouseEvent) =>
      latestRef.current.onMouseMove(event);
    const onMouseUp = () => latestRef.current.onMouseUp();
    const onLabelDoubleClick = (event: MouseEvent) =>
      latestRef.current.onLabelDoubleClick(event);

    const handleMouseEvents = (canvas: HTMLCanvasElement) => {
      canvas.addEventListener("mousedown", onMouseDown);
      canvas.addEventListener("mousemove", onMouseMove);
      canvas.addEventListener("mouseup", onMouseUp);
      canvas.addEventListener("dblclick", onLabelDoubleClick);
    };

    const removeMouseEvents = (canvas: HTMLCanvasElement) => {
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("dblclick", onLabelDoubleClick);
    };

    canvasRefs.forEach((canvasRef) => {
      const canvas = canvasRef.current;
      if (canvas) handleMouseEvents(canvas);
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleRblEscapeRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      stopWeatherPoll();
      canvasRefs.forEach((canvasRef) => {
        const canvas = canvasRef.current;
        if (canvas) removeMouseEvents(canvas);
      });
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [canvasRefs]);

  useEffect(() => {
    if (!atsRouteData) return;

    latestRef.current.updateCanvas();
    void fetchSimulationSpeed().then((s) => {
      if (s != null) simulationSpeedMultiplierRef.current = s.speedMultiplier;
    });
    const stopUpdating = latestRef.current.startUpdatingAircraftLocations();

    let rafId = 0;
    let running = true;
    const renderLoop = () => {
      if (!running) return;
      latestRef.current.updateCanvas();
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      stopUpdating();
    };
  }, [atsRouteData]);

  const initializeAtsRouteData = async () => {
    try {
      const data = await loadAtsRoutes();
      setAtsRouteData(data);
    } catch (error) {
      console.error(
        "Error loading ATS routes from initializeAtsRouteData:",
        error
      );
    }
    try {
      const runwaysRes = await fetch("/api/ats/runways");
      if (runwaysRes.ok) {
        const runwaysJson = (await runwaysRes.json()) as RunwayMapGeometry[];
        setRunwayGeometries(Array.isArray(runwaysJson) ? runwaysJson : []);
      }
    } catch (error) {
      console.error("Error loading runways:", error);
    }
  };

  useEffect(() => {
    const unregister = registerApplyInstructedVectorHandler(
      (
        callsign,
        instructedVector,
        indicatedAirspeedKnots,
        instructedMach = null
      ) => {
        const aircraft = controllingAircraftsRef.current.find(
          (a) => a.callsign === callsign
        );
        if (aircraft) {
          aircraft.instructedVector = {
            heading: instructedVector.heading,
            groundSpeed: instructedVector.groundSpeed,
            altitude: instructedVector.altitude,
          };
          aircraft.indicatedAirspeedKnots = indicatedAirspeedKnots;
          aircraft.instructedMach = instructedMach ?? null;
          setControllingAircrafts([...controllingAircraftsRef.current]);
        }
      }
    );
    return unregister;
  }, [registerApplyInstructedVectorHandler]);

  const buildDrawSnapshot = (nowMs: number): RadarDrawSnapshot | null => {
    const routeData = atsRouteDataRef.current;
    if (!routeData) {
      return null;
    }
    return {
      nowMs,
      atsRouteData: routeData,
      runwayGeometries: runwayGeometriesRef.current,
      controllingAircrafts: controllingAircraftsRef.current,
      isDisplaying: isDisplayingRef.current,
      centerCoordinate: centerCoordinateRef.current,
      displayRange: displayRangeRef.current,
      rangeRingsSetting: rangeRingsSettingRef.current,
      compassRoseEnabled: compassRoseEnabledRef.current,
      dataBlockDisplaySetting: dataBlockDisplaySettingRef.current,
      controllerClearanceAltitudeRow: controllerClearanceAltitudeRowRef.current,
      velocityVectorDurationMinutes: velocityVectorDurationRef.current,
      squawkHighlight: squawkHighlightRef.current,
      simulationSpeedMultiplier: simulationSpeedMultiplierRef.current,
      trackHistoryDisplaySetting: trackHistoryDisplaySettingRef.current,
      activeRbl: activeRblRef.current,
      weatherCells: weatherCellsRef.current,
      weatherDisplayEnabled: weatherDisplayEnabledRef.current,
      weatherAltitudeBand: weatherAltitudeBandRef.current,
    };
  };

  const updateCanvas = () => {
    const snapshot = buildDrawSnapshot(performance.now());
    if (!snapshot) {
      console.error("ATS Route data is missing or incomplete.");
      return;
    }

    const idx = bufferIndexRef.current;
    const canvas = canvasRefs[idx]?.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      console.error(`Canvas element is not found for index: ${idx}`);
      return;
    }

    drawRadarFrame({ ctx, canvas, snapshot });

    const back = canvasRefs[1 - idx]?.current;
    applyDoubleBufferDisplay(canvas, back);
    bufferIndexRef.current = nextDoubleBufferIndex(idx);
  };

  const syncLabelPlacements = (
    fleet: Aircraft[],
    forcePlaceCallsigns?: ReadonlySet<string>
  ) => {
    applyLabelPlacements(
      fleet,
      dataBlockDisplaySettingRef.current,
      controllerClearanceAltitudeRowRef.current,
      runwayGeometriesRef.current,
      forcePlaceCallsigns
    );
  };

  const onMouseDown = (event: MouseEvent) => {
    const canvas = event.target as HTMLCanvasElement;
    const { x, y } = canvasLocalPoint(event, canvas);
    console.log("Mouse down at", x, y);

    const currentControllingAircrafts = controllingAircraftsRef.current;

    if (isSelectFixModeRef.current.selectFixMode) {
      const routeData = atsRouteDataRef.current;
      if (
        !routeData ||
        !routeData.waypoints ||
        !routeData.radioNavigationAids
      ) {
        console.error("atsRouteData is not available");
        return;
      }
      const fixName = searchFixName(
        routeData.waypoints,
        routeData.radioNavigationAids,
        { x, y },
        centerCoordinateRef.current,
        displayRangeRef.current
      );
      if (fixName) {
        setSelectedFixName(fixName);
        const allFixes = [
          ...routeData.waypoints,
          ...routeData.radioNavigationAids,
        ];
        const match = allFixes.find((f) => f.name === fixName);
        setSelectedFixGeo(
          match
            ? { latitude: match.latitude, longitude: match.longitude }
            : null
        );
      }
      return;
    }

    if (rblToolEnabledRef.current) {
      let endpoint: RblEndpoint | null = null;
      for (const aircraft of currentControllingAircrafts) {
        if (isWithinRadius(x, y, aircraft.position, AIRCRAFT_HIT_RADIUS_PX)) {
          endpoint = { kind: "aircraft", callsign: aircraft.callsign };
          break;
        }
      }
      if (endpoint == null) {
        const geo = CoordinateManager.calculateGeoCoordinates(
          x,
          y,
          centerCoordinateRef.current,
          displayRangeRef.current
        );
        endpoint = {
          kind: "geo",
          latitude: geo.latitude,
          longitude: geo.longitude,
        };
      }
      beginOrCompleteEndpointRef.current(endpoint);
      return;
    }

    for (let index = 0; index < currentControllingAircrafts.length; index++) {
      const aircraft = currentControllingAircrafts[index];
      if (!aircraft) continue;
      const { position, label, callsign } = aircraft;
      const labelX = position.x + label.x;
      const labelY = position.y - label.y;

      if (isWithinRadius(x, y, position, AIRCRAFT_HIT_RADIUS_PX)) {
        changeDisplayAircraftInfo(aircraft);
        setSelectedAircraft(aircraft);
        console.log("Clicked on aircraft", aircraft);
        break;
      }

      if (
        isWithinLabelBounds(
          x,
          y,
          labelX,
          labelY,
          aircraft,
          dataBlockDisplaySettingRef.current,
          controllerClearanceAltitudeRowRef.current,
          runwayGeometriesRef.current
        )
      ) {
        console.log("Clicked on label", callsign);
        draggingLabelIndexRef.current = index;
        offsetXRef.current = x - labelX;
        offsetYRef.current = y - labelY;
        aircraft.labelPinned = true;
        break;
      }
    }
  };

  const onLabelDoubleClick = (event: MouseEvent) => {
    if (rblToolEnabledRef.current || isSelectFixModeRef.current.selectFixMode) {
      return;
    }
    const canvas = event.target as HTMLCanvasElement;
    const { x, y } = canvasLocalPoint(event, canvas);
    const fleet = controllingAircraftsRef.current;
    for (const aircraft of fleet) {
      const labelX = aircraft.position.x + aircraft.label.x;
      const labelY = aircraft.position.y - aircraft.label.y;
      if (
        !isWithinLabelBounds(
          x,
          y,
          labelX,
          labelY,
          aircraft,
          dataBlockDisplaySettingRef.current,
          controllerClearanceAltitudeRowRef.current,
          runwayGeometriesRef.current
        )
      ) {
        continue;
      }
      event.preventDefault();
      aircraft.labelPinned = false;
      syncLabelPlacements(fleet, new Set([aircraft.callsign]));
      setControllingAircrafts([...fleet]);
      break;
    }
  };

  const resetLabelOffsets = () => {
    const fleet = controllingAircraftsRef.current;
    for (const aircraft of fleet) {
      aircraft.labelPinned = false;
    }
    syncLabelPlacements(
      fleet,
      new Set(fleet.map((aircraft) => aircraft.callsign))
    );
    setControllingAircrafts([...fleet]);
  };

  const onMouseMove = (event: MouseEvent) => {
    if (draggingLabelIndexRef.current === -1) return;

    const canvas = event.target as HTMLCanvasElement;
    const { x: mouseX, y: mouseY } = canvasLocalPoint(event, canvas);

    const aircraft =
      controllingAircraftsRef.current[draggingLabelIndexRef.current];
    if (!aircraft) return;
    const label = aircraft.label;
    const aircraftPosition = aircraft.position;

    label.x = mouseX - offsetXRef.current - aircraftPosition.x;
    label.y = aircraftPosition.y - (mouseY - offsetYRef.current);
    aircraft.labelPinned = true;

    setControllingAircrafts([...controllingAircraftsRef.current]);
  };

  const onMouseUp = () => {
    draggingLabelIndexRef.current = -1;
    console.log("Mouse up");
  };

  const changeDisplayAircraftInfo = (aircraft: Aircraft) => {
    const update = buildSelectedAircraftDisplayUpdate(aircraft);
    setCallsign(update.callsign);
    setSpeedMode(update.speedMode);
    setInstructedMach(update.instructedMach);
    setInstructedVector(update.instructedVector);
    setSelectedGeo(update.selectedGeo);
  };

  const startUpdatingAircraftLocations = () =>
    startAircraftLocationPoll({
      getFleet: () => controllingAircraftsRef.current,
      getCenterCoordinate: () => centerCoordinateRef.current,
      getDisplayRange: () => displayRangeRef.current,
      onSimulationSpeedMultiplier: (speedMultiplier) => {
        simulationSpeedMultiplierRef.current = speedMultiplier;
      },
      onPositionFeedStatus: setPositionFeedStatus,
      onFleetUpdated: (fleet) => {
        setControllingAircrafts(() => fleet);
      },
      applyLabelPlacements: syncLabelPlacements,
    });

  const latestRef = useRef({
    onMouseDown,
    onMouseMove,
    onMouseUp,
    onLabelDoubleClick,
    updateCanvas,
    startUpdatingAircraftLocations,
  });
  latestRef.current = {
    onMouseDown,
    onMouseMove,
    onMouseUp,
    onLabelDoubleClick,
    updateCanvas,
    startUpdatingAircraftLocations,
  };

  return (
    <div
      className="radarArea relative h-full w-full"
      data-aircraft-count={controllingAircrafts.length}
      data-testid="radar-area"
    >
      <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded bg-black/60 p-2 text-xs text-white">
        <span>SQUAWK</span>
        <input
          className="w-20 rounded border border-zinc-500 bg-zinc-900 px-2 py-1 text-white"
          inputMode="numeric"
          maxLength={4}
          placeholder="----"
          value={squawkFilterInput}
          onChange={(e) =>
            setSquawkFilterInput(
              e.target.value.replace(/[^0-9]/g, "").slice(0, 4)
            )
          }
        />
        <button
          type="button"
          className="rounded border border-zinc-500 px-2 py-1"
          onClick={() => setSquawkFilterInput("7600")}
        >
          7600
        </button>
        <button
          type="button"
          className="rounded border border-zinc-500 px-2 py-1"
          onClick={() => setSquawkFilterInput("7700")}
        >
          7700
        </button>
        <button
          type="button"
          className="rounded border border-zinc-500 px-2 py-1"
          onClick={resetLabelOffsets}
          title="Unpin all labels and re-run automatic 8-direction placement"
        >
          Reset label offsets
        </button>
      </div>
      <PositionDataLostBanner visible={positionFeedStatus === "lost"} />
      <canvas
        ref={canvasRefs[0]}
        className={
          positionFeedStatus === "lost"
            ? "h-full w-full bg-black opacity-80"
            : "h-full w-full bg-black"
        }
        data-position-feed={positionFeedStatus}
      ></canvas>
      <canvas ref={canvasRefs[1]} className="w-full hidden"></canvas>
    </div>
  );
};

export default RadarCanvas;
