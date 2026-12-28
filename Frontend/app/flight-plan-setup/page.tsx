"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/context/localeContext";
import type { ScenarioJson, ScenarioAircraft } from "@/types/scenario";
import {
  hanedaTemplate,
  exportScenario,
  parseScenarioJson,
  loadScenarioAndStart,
} from "@/utility/api/scenario";
import { suggestRoute } from "@/utility/api/ats";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import type { JapanOutline } from "@/utility/AtsRouteManager/atsRoutesLoader";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import type { Waypoint } from "@/utility/AtsRouteManager/RouteInterfaces/Waypoint";
import type { RadioNavigationAid } from "@/utility/AtsRouteManager/RouteInterfaces/RadioNavigationAid";
import type { InitialPositionDto } from "@/types/scenario";
import {
  FlightPlanSetupHeader,
  FlightPlanSetupActionBar,
  FlightPlanSetupNav,
  OdGroupList,
  AircraftTable,
  AircraftRouteEditor,
  AddAircraftForm,
  SpawnTimeEditor,
  InitialPositionEditor,
  WeatherEditor,
  AutoSpawnEditor,
  RoutePreviewMap,
  type AirportOption,
  type NewAircraftDraft,
  type RoutePreviewPickPayload,
} from "@/components/flight-plan-setup";
import type { ScenarioWeatherBlock } from "@/utility/scenario/scenarioWeatherDraft";
import type { ScenarioAutoSpawnBlock } from "@/utility/scenario/scenarioAutoSpawnDraft";
import {
  countSpawnSchedule,
  deriveRouteByOd,
  groupByOd,
  validateScenarioForStart,
  type ScenarioRouteDef,
  type ScenarioStartIssue,
} from "@/utility/flightPlanSetup/scenarioPageUtils";
import {
  errorStatus,
  formatSetupStatus,
  infoStatus,
  infoStatusLines,
  type SetupStatus,
  type StatusMessage,
} from "@/utility/flightPlanSetup/setupStatus";
import type { MessageKey } from "@/utility/i18n";

type RouteDef = ScenarioRouteDef;

const startIssueMessageKeys = {
  duplicateCallsigns: "fps.validate.duplicateCallsigns",
  emptyRoute: "fps.validate.emptyRoute",
  invalidSpawnTime: "fps.validate.invalidSpawnTime",
} as const satisfies Record<ScenarioStartIssue["code"], MessageKey>;

export default function FlightPlanSetupPage() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [scenario, setScenario] = useState<ScenarioJson>({ aircraft: [] });
  const [selectedCallsign, setSelectedCallsign] = useState<string | null>(null);
  const [selectedWeatherCellIndex, setSelectedWeatherCellIndex] = useState<
    number | null
  >(null);
  const selectedAircraft = useMemo((): ScenarioAircraft | null => {
    const list = scenario.aircraft;
    const first = list[0];
    if (!first) return null;
    if (selectedCallsign == null) return first;
    return (
      list.find((a) => a.flightPlan.callsign === selectedCallsign) ?? first
    );
  }, [scenario.aircraft, selectedCallsign]);
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [atsRoutes, setAtsRoutes] = useState<{
    waypoints: Waypoint[];
    radioNavigationAids: RadioNavigationAid[];
    atsLowerRoutes: Route[];
    rnavRoutes: Route[];
    japanOutline: JapanOutline;
  }>({
    waypoints: [],
    radioNavigationAids: [],
    atsLowerRoutes: [],
    rnavRoutes: [],
    japanOutline: [],
  });
  const [airportPositions, setAirportPositions] = useState<
    Map<string, { latitude: number; longitude: number }>
  >(new Map());
  const [airports, setAirports] = useState<AirportOption[]>([]);
  const [atsDataErrorDetail, setAtsDataErrorDetail] = useState<string | null>(
    null
  );

  useEffect(() => {
    loadAtsRoutes()
      .then((data) => {
        setAtsDataErrorDetail(null);
        setAtsRoutes({
          waypoints: data.waypoints,
          radioNavigationAids: data.radioNavigationAids,
          atsLowerRoutes: data.atsLowerRoutes,
          rnavRoutes: data.rnavRoutes,
          japanOutline: data.japanOutline,
        });
      })
      .catch((e) => {
        setAtsDataErrorDetail(String(e));
      });
  }, []);

  useEffect(() => {
    fetch("/api/ats/airports")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(
        (
          arr: {
            icaoCode: string;
            name?: string;
            iataCode?: string;
            latitude: number;
            longitude: number;
          }[]
        ) => {
          const m = new Map<string, { latitude: number; longitude: number }>();
          const options: AirportOption[] = [];
          for (const a of arr ?? []) {
            const icaoCode = a.icaoCode.toUpperCase();
            m.set(icaoCode, {
              latitude: a.latitude,
              longitude: a.longitude,
            });
            options.push({
              icaoCode,
              name: a.name,
              iataCode: a.iataCode,
              latitude: a.latitude,
              longitude: a.longitude,
            });
          }
          options.sort((a, b) => a.icaoCode.localeCompare(b.icaoCode));
          setAirportPositions(m);
          setAirports(options);
        }
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    const list = scenario.aircraft;
    if (list.length === 0) {
      setSelectedCallsign(null);
      return;
    }
    setSelectedCallsign((prev) => {
      const first = list[0];
      if (!first) return prev;
      if (prev == null) return first.flightPlan.callsign;
      if (list.some((a) => a.flightPlan.callsign === prev)) return prev;
      return first.flightPlan.callsign;
    });
  }, [scenario.aircraft]);

  const handleLoadTemplate = useCallback(() => {
    setScenario(hanedaTemplate);
    setSelectedWeatherCellIndex(null);
    setStatus(
      infoStatus("fps.status.loadedHanedaTemplate", {
        count: hanedaTemplate.aircraft.length,
      })
    );
  }, []);

  const handleLoadTemplateAndSuggest = useCallback(async () => {
    const template = hanedaTemplate;
    const odPairs = groupByOd(template.aircraft);
    setLoadingSuggest(true);
    setStatus(infoStatus("fps.status.loadingTemplateSuggest"));
    setSelectedWeatherCellIndex(null);
    setScenario(template);

    const totalOd = odPairs.length;
    let completed = 0;
    const results = await Promise.all(
      odPairs.map(async (p) => {
        const r = await suggestRoute(p.origin, p.destination);
        completed += 1;
        setStatus(
          infoStatus("fps.status.suggestingProgress", {
            completed,
            total: totalOd,
            origin: p.origin,
            destination: p.destination,
          })
        );
        return r;
      })
    );

    const routeByKey = new Map<string, string[]>();
    const failedPairs: string[] = [];
    odPairs.forEach((p, i) => {
      const key = `${p.origin}→${p.destination}`;
      const r = results[i];
      if (!r) {
        failedPairs.push(key);
        return;
      }
      const ok = "waypoints" in r && r.waypoints.length > 0;
      if (ok) routeByKey.set(key, r.waypoints);
      else failedPairs.push(key);
    });

    const updatedAircraft = template.aircraft.map((a) => {
      const key = `${a.flightPlan.departureAirport}→${a.flightPlan.arrivalAirport}`;
      const waypoints = routeByKey.get(key);
      if (!waypoints?.length) return a;
      return {
        ...a,
        flightPlan: {
          ...a.flightPlan,
          route: waypoints.map((fix) => ({ fix, action: "CONTINUE" as const })),
        },
      };
    });

    setScenario({ ...template, aircraft: updatedAircraft });
    setLoadingSuggest(false);
    const successCount = routeByKey.size;
    const lines: StatusMessage[] = [
      {
        key:
          successCount === totalOd
            ? "fps.status.loadedAllSuggested"
            : "fps.status.loadedPartialSuggested",
        vars: {
          count: template.aircraft.length,
          success: successCount,
          total: totalOd,
        },
      },
    ];
    if (failedPairs.length > 0) {
      lines.push({
        key: "fps.status.noSuggestionFor",
        vars: { pairs: failedPairs.join(", ") },
      });
    }
    setStatus(infoStatusLines(lines));
  }, []);

  const handleImportJson = useCallback((text: string) => {
    try {
      const sc = parseScenarioJson(text);
      setScenario(sc);
      setSelectedWeatherCellIndex(null);
      setStatus(
        infoStatus("fps.status.imported", { count: sc.aircraft.length })
      );
    } catch (e) {
      setStatus(errorStatus("fps.status.errorDetail", { detail: String(e) }));
    }
  }, []);

  const handleExportJson = useCallback(() => {
    exportScenario(scenario);
    setStatus(infoStatus("fps.status.exported"));
  }, [scenario]);

  const handleStartWithThis = useCallback(async () => {
    if (scenario.aircraft.length === 0) {
      setStatus(errorStatus("fps.status.noAircraftToLoad"));
      return;
    }
    const issues = validateScenarioForStart(scenario.aircraft);
    if (issues.length > 0) {
      setStatus(
        errorStatus("fps.status.cannotStart", {
          issues: issues.map(({ code, ...vars }) => ({
            key: startIssueMessageKeys[code],
            vars,
          })),
        })
      );
      return;
    }
    setStarting(true);
    setStatus(infoStatus("fps.status.loadingScenario"));
    const result = await loadScenarioAndStart(scenario);
    setStarting(false);
    if (result.ok) {
      setStatus(infoStatus("fps.status.loadedRedirecting"));
      router.push("/operator");
    } else {
      setStatus(
        errorStatus("fps.status.errorDetail", { detail: result.message })
      );
    }
  }, [scenario, router]);

  const handleRouteChange = useCallback((key: string, route: RouteDef) => {
    const [origin, destination] = key.split("→");
    const newRoute = route.waypoints.map((fix) => ({
      fix,
      action: "CONTINUE" as const,
    }));
    setScenario((prev) => ({
      ...prev,
      aircraft: prev.aircraft.map((a) => {
        const fp = a.flightPlan;
        if (
          fp.departureAirport !== origin ||
          fp.arrivalAirport !== destination
        ) {
          return a;
        }
        return {
          ...a,
          flightPlan: {
            ...fp,
            route: newRoute,
            cruiseAltitude: route.cruiseAltitude,
            cruiseSpeed: route.cruiseSpeed,
          },
        };
      }),
    }));
  }, []);

  const handleRouteChangeForCallsign = useCallback(
    (callsign: string, route: RouteDef) => {
      const newRoute = route.waypoints.map((fix) => ({
        fix,
        action: "CONTINUE" as const,
      }));
      setScenario((prev) => ({
        ...prev,
        aircraft: prev.aircraft.map((a) => {
          if (a.flightPlan.callsign !== callsign) return a;
          return {
            ...a,
            flightPlan: {
              ...a.flightPlan,
              route: newRoute,
              cruiseAltitude: route.cruiseAltitude,
              cruiseSpeed: route.cruiseSpeed,
            },
          };
        }),
      }));
    },
    []
  );

  const handlePreviewPickRoute = useCallback(
    (payload: RoutePreviewPickPayload) => {
      if (!selectedAircraft) return;
      const fp = selectedAircraft.flightPlan;
      const chain = new Set([
        fp.departureAirport.toUpperCase(),
        ...fp.route.map((w) => w.fix.toUpperCase()),
        fp.arrivalAirport.toUpperCase(),
      ]);
      const up = payload.fixName.trim().toUpperCase();
      if (chain.has(up)) {
        setStatus(
          infoStatus("fps.status.fixAlreadyOnRoute", {
            fix: payload.fixName,
          })
        );
        return;
      }
      const cruise = fp.route.map((w) => w.fix);
      const waypointsForSave =
        payload.kind === "append"
          ? [...cruise, payload.fixName]
          : [
              ...cruise.slice(0, payload.insertIndex),
              payload.fixName,
              ...cruise.slice(payload.insertIndex),
            ];
      handleRouteChangeForCallsign(fp.callsign, {
        waypoints: waypointsForSave,
        cruiseAltitude: fp.cruiseAltitude,
        cruiseSpeed: fp.cruiseSpeed,
      });
      if (payload.kind === "append") {
        setStatus(
          infoStatus("fps.status.appendedFromPreview", {
            fix: payload.fixName,
          })
        );
      } else {
        setStatus(
          infoStatus("fps.status.insertedFromPreview", {
            fix: payload.fixName,
            position: payload.insertIndex + 1,
          })
        );
      }
    },
    [selectedAircraft, handleRouteChangeForCallsign]
  );

  const handleSelectAircraft = useCallback((a: ScenarioAircraft) => {
    setSelectedCallsign(a.flightPlan.callsign);
  }, []);

  const handleDeleteAircraft = useCallback(
    (callsign: string) => {
      if (!confirm(t("fps.confirm.deleteAircraft", { callsign }))) return;
      setScenario((prev) => ({
        ...prev,
        aircraft: prev.aircraft.filter(
          (a) => a.flightPlan.callsign !== callsign
        ),
      }));
      setSelectedCallsign((prev) => (prev === callsign ? null : prev));
      setStatus(infoStatus("fps.status.deleted", { callsign }));
    },
    [t]
  );

  const handleAddAircraft = useCallback(
    async (draft: NewAircraftDraft) => {
      const pos = airportPositions.get(draft.departureAirport);
      const aircraft: ScenarioAircraft = {
        flightPlan: {
          callsign: draft.callsign,
          departureAirport: draft.departureAirport,
          arrivalAirport: draft.arrivalAirport,
          cruiseAltitude: 31000,
          cruiseSpeed: 450,
          route: [],
        },
        initialPosition: {
          latitude: pos?.latitude ?? 35.5,
          longitude: pos?.longitude ?? 139.8,
          altitude: 31000,
          heading: 90,
          groundSpeed: 450,
          verticalSpeed: 0,
        },
      };
      setScenario((prev) => ({
        ...prev,
        aircraft: [...prev.aircraft, aircraft],
      }));
      setSelectedCallsign(draft.callsign);
      setShowAddForm(false);
      setStatus(
        infoStatus("fps.status.placedLookingUp", {
          callsign: draft.callsign,
          origin: draft.departureAirport,
        })
      );
      const result = await suggestRoute(
        draft.departureAirport,
        draft.arrivalAirport
      );
      if ("waypoints" in result && result.waypoints.length > 0) {
        const fixes = result.waypoints;
        setScenario((prev) => ({
          ...prev,
          aircraft: prev.aircraft.map((item) => {
            if (item.flightPlan.callsign !== draft.callsign) return item;
            if (item.flightPlan.route.length > 0) return item;
            return {
              ...item,
              flightPlan: {
                ...item.flightPlan,
                route: fixes.map((fix) => ({
                  fix,
                  action: "CONTINUE" as const,
                })),
              },
            };
          }),
        }));
        setStatus(
          infoStatus("fps.status.placedWithFixes", {
            callsign: draft.callsign,
            origin: draft.departureAirport,
            count: fixes.length,
          })
        );
        return;
      }
      setStatus(
        errorStatus("fps.status.placedSuggestFailed", {
          callsign: draft.callsign,
          origin: draft.departureAirport,
          detail:
            "error" in result
              ? result.error
              : { key: "fps.status.noRouteFoundDetail" },
        })
      );
    },
    [airportPositions]
  );

  const handleUpdateAircraft = useCallback(
    (callsign: string, pos: Partial<InitialPositionDto>) => {
      setScenario((prev) => {
        const updated = prev.aircraft.map((a) => {
          if (a.flightPlan.callsign !== callsign) return a;
          return {
            ...a,
            initialPosition: { ...a.initialPosition, ...pos },
          };
        });
        return { ...prev, aircraft: updated };
      });
    },
    []
  );

  const handleUpdateSpawnTime = useCallback(
    (callsign: string, spawnTime: number) => {
      setScenario((prev) => ({
        ...prev,
        aircraft: prev.aircraft.map((a) => {
          if (a.flightPlan.callsign !== callsign) return a;
          return { ...a, spawnTime };
        }),
      }));
    },
    []
  );

  const handleWeatherChange = useCallback(
    (weather: ScenarioWeatherBlock | undefined) => {
      setScenario((prev) => {
        if (weather === undefined) {
          if (prev.weather === undefined) {
            return prev;
          }
          const rest = { ...prev };
          delete rest.weather;
          return rest;
        }
        return { ...prev, weather };
      });
    },
    []
  );

  const handleAutoSpawnChange = useCallback(
    (autoSpawn: ScenarioAutoSpawnBlock | undefined) => {
      setScenario((prev) => {
        if (autoSpawn === undefined) {
          if (prev.autoSpawn === undefined) {
            return prev;
          }
          const rest = { ...prev };
          delete rest.autoSpawn;
          return rest;
        }
        return { ...prev, autoSpawn };
      });
    },
    []
  );

  const handleWeatherCellPlace = useCallback(
    (cellIndex: number, latitude: number, longitude: number) => {
      setScenario((prev) => {
        const cells = prev.weather?.cells;
        if (!cells || cellIndex < 0 || cellIndex >= cells.length) {
          return prev;
        }
        const current = cells[cellIndex];
        if (!current) {
          return prev;
        }
        const nextCells = cells.map((cell, index) =>
          index === cellIndex ? { ...cell, latitude, longitude } : cell
        );
        return {
          ...prev,
          weather: {
            ...prev.weather,
            cells: nextCells,
          },
        };
      });
    },
    []
  );

  const odPairs = useMemo(
    () => groupByOd(scenario.aircraft),
    [scenario.aircraft]
  );
  const routeByOd = useMemo(
    () => deriveRouteByOd(scenario.aircraft),
    [scenario.aircraft]
  );
  const spawnSchedule = useMemo(
    () => countSpawnSchedule(scenario.aircraft),
    [scenario.aircraft]
  );

  const editor = (
    <AircraftRouteEditor
      aircraft={selectedAircraft}
      atsRoutes={{
        atsLowerRoutes: atsRoutes.atsLowerRoutes,
        rnavRoutes: atsRoutes.rnavRoutes,
      }}
      fixSources={{
        waypoints: atsRoutes.waypoints,
        radioNavAids: atsRoutes.radioNavigationAids,
      }}
      onApplyRoute={(route, applyOptions) => {
        const callsign =
          applyOptions?.callsign ?? selectedAircraft?.flightPlan.callsign;
        if (callsign) {
          handleRouteChangeForCallsign(callsign, route);
        }
      }}
      onSuggestStatus={setStatus}
    />
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#141210] text-[#f4efe4] font-[family-name:var(--font-geist-sans)]">
      <div className="flex w-[440px] shrink-0 flex-col bg-[#f4efe4] text-[#1c1915]">
        <div className="shrink-0 border-b border-[#e4d8c4] px-5 py-4">
          <FlightPlanSetupHeader count={scenario.aircraft.length} />
          <FlightPlanSetupActionBar
            onLoadTemplate={() => {
              void handleLoadTemplate();
            }}
            onLoadTemplateAndSuggest={() => {
              void handleLoadTemplateAndSuggest();
            }}
            onImportJson={handleImportJson}
            onExportJson={() => {
              void handleExportJson();
            }}
            loadingSuggest={loadingSuggest}
            hasAircraft={scenario.aircraft.length > 0}
            dataLoadWarning={
              atsDataErrorDetail == null
                ? null
                : t("fps.status.atsDataLoadFailed", {
                    detail: atsDataErrorDetail,
                  })
            }
          />
        </div>
        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-5 py-5">
          {scenario.aircraft.length === 0 || showAddForm ? (
            <AddAircraftForm
              existingCallsigns={scenario.aircraft.map(
                (aircraft) => aircraft.flightPlan.callsign
              )}
              airports={airports}
              onSubmit={(draft) => {
                void handleAddAircraft(draft);
              }}
              onCancel={
                scenario.aircraft.length === 0
                  ? undefined
                  : () => setShowAddForm(false)
              }
              onStatus={setStatus}
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="text-sm font-semibold text-[#c2410c] hover:underline"
            >
              {t("fps.action.addAnother")}
            </button>
          )}
          {scenario.aircraft.length > 0 && (
            <>
              <section className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
                  {t("fps.section.aircraft")}
                </h2>
                {spawnSchedule.scheduledCount > 0 && (
                  <p className="text-xs text-[#6b6256]">
                    {t("fps.spawn.summary", {
                      immediate: spawnSchedule.immediateCount,
                      scheduled: spawnSchedule.scheduledCount,
                    })}
                  </p>
                )}
                <AircraftTable
                  aircraft={scenario.aircraft}
                  selectedCallsign={
                    selectedAircraft?.flightPlan.callsign ?? null
                  }
                  onSelectAircraft={handleSelectAircraft}
                  onDeleteAircraft={handleDeleteAircraft}
                />
              </section>
              {editor}
              <SpawnTimeEditor
                aircraft={selectedAircraft}
                onUpdate={handleUpdateSpawnTime}
              />
              <InitialPositionEditor
                aircraft={selectedAircraft}
                onUpdate={handleUpdateAircraft}
              />
              <OdGroupList
                odPairs={odPairs}
                selectedCallsign={selectedAircraft?.flightPlan.callsign ?? null}
                onSelectAircraft={handleSelectAircraft}
                onSuggestStatus={setStatus}
                atsRoutes={{
                  atsLowerRoutes: atsRoutes.atsLowerRoutes,
                  rnavRoutes: atsRoutes.rnavRoutes,
                }}
                routeByOd={routeByOd}
                onRouteChange={handleRouteChange}
              />
            </>
          )}
          <WeatherEditor
            weather={scenario.weather}
            onChange={handleWeatherChange}
            selectedCellIndex={selectedWeatherCellIndex}
            onSelectedCellIndexChange={setSelectedWeatherCellIndex}
          />
          <AutoSpawnEditor
            autoSpawn={scenario.autoSpawn}
            onChange={handleAutoSpawnChange}
          />
        </div>
        <div className="shrink-0 space-y-3 border-t border-[#e4d8c4] px-5 py-4">
          {status && (
            <p
              className={`text-sm whitespace-pre-line ${
                status.error ? "text-[#b42318]" : "text-[#3f6212]"
              }`}
            >
              {formatSetupStatus(locale, status)}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              void handleStartWithThis();
            }}
            disabled={scenario.aircraft.length === 0 || starting}
            className="w-full rounded-full bg-[#c2410c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9a3412] disabled:opacity-40"
          >
            {starting
              ? t("fps.action.starting")
              : t("fps.action.startSimulation")}
          </button>
          <FlightPlanSetupNav />
        </div>
      </div>
      <main className="min-w-0 flex-1 p-4">
        <RoutePreviewMap
          className="h-full overflow-hidden rounded-[28px] ring-1 ring-white/10"
          selectedAircraft={selectedAircraft}
          waypoints={atsRoutes.waypoints}
          radioNavAids={atsRoutes.radioNavigationAids}
          airportPositions={airportPositions}
          japanOutline={atsRoutes.japanOutline}
          rnavRoutes={atsRoutes.rnavRoutes}
          atsLowerRoutes={atsRoutes.atsLowerRoutes}
          weatherCells={scenario.weather?.cells}
          selectedWeatherCellIndex={selectedWeatherCellIndex}
          onPickRoute={handlePreviewPickRoute}
          onPickHint={setStatus}
          onWeatherCellPlace={handleWeatherCellPlace}
          onInitialPositionGeoChange={
            selectedAircraft
              ? (latitude, longitude) =>
                  handleUpdateAircraft(selectedAircraft.flightPlan.callsign, {
                    latitude,
                    longitude,
                  })
              : undefined
          }
        />
      </main>
    </div>
  );
}
