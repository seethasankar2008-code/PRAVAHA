import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FACILITIES, getFacilityById } from '../engine/facilities';
import { DEFAULT_WEIGHTS, runOptimisation } from '../engine/optimisationEngine';
import { buildSavedScenario } from '../engine/scenarioEngine';
import {
  buildAlerts,
  buildRacks,
  buildSensorsFromHistory,
  buildTelemetryPoint,
  seedInitialHistory,
} from '../engine/sensorEngine';
import type {
  CoolingStrategyId,
  DecisionRecord,
  FacilityProfile,
  NavPageId,
  ObjectiveWeights,
  OperatingConditions,
  OperationalAlert,
  OptimisationResult,
  RackUnit,
  SavedScenario,
  SensorReading,
  TelemetryPoint,
  WaterStressLevel,
} from '../engine/types';

function makeDefaultConditions(facility: FacilityProfile): OperatingConditions {
  return {
    cpuUtilPct: 58,
    gpuUtilPct: 68,
    ambientTempC: facility.baseAmbientTempC,
    humidityPct: facility.baseHumidityPct,
    waterStress: facility.defaultWaterStress,
    carbonIntensity: facility.baseCarbonIntensity,
    coolingCapacityPct: 95,
    deadlineTightness: 30,
  };
}

function makeDecisionRecord(
  facility: FacilityProfile,
  conditions: OperatingConditions,
  result: OptimisationResult,
  origin: DecisionRecord['origin']
): DecisionRecord {
  const top = result.ranked.find((r) => r.evaluation.id === result.recommendedStrategyId);
  const safetyHasFail = result.safetyChecks.some((c) => c.status === 'fail');
  const safetyHasWarn = result.safetyChecks.some((c) => c.status === 'warning');
  const improvedText = result.improvedResources
    .slice(0, 2)
    .map((d) => `${d.metric} ${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%`)
    .join(', ');
  const worsenedText = result.worsenedResources
    .slice(0, 2)
    .map((d) => `${d.metric} ${d.deltaPct > 0 ? '+' : ''}${d.deltaPct}%`)
    .join(', ');

  return {
    id: `DEC-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 90 + 10)}`,
    timestamp: new Date().toLocaleTimeString([], { hour12: false }),
    facilityId: facility.id,
    facilityName: facility.shortName,
    waterStress: conditions.waterStress,
    ambientTempC: conditions.ambientTempC,
    gpuUtilPct: conditions.gpuUtilPct,
    cpuUtilPct: conditions.cpuUtilPct,
    carbonIntensity: conditions.carbonIntensity,
    initialStrategy: result.baselineStrategyId,
    selectedStrategy: result.recommendedStrategyId,
    alternativeStrategies: result.ranked.map((r) => ({
      id: r.evaluation.id,
      score: r.totalScore,
      feasible: r.evaluation.feasible,
    })),
    score: top?.totalScore ?? 0,
    pueBefore: result.baseline.pue,
    pueAfter: result.recommended.pue,
    wueBefore: result.baseline.wue,
    wueAfter: result.recommended.wue,
    carbonBeforeKgHr: result.baseline.carbonKgPerHr,
    carbonAfterKgHr: result.recommended.carbonKgPerHr,
    costBeforeHr: result.baseline.totalCostPerHr,
    costAfterHr: result.recommended.totalCostPerHr,
    safetyStatus: safetyHasFail ? 'FAIL' : safetyHasWarn ? 'WARNING' : 'PASS',
    explanation: result.recommendedAction,
    tradeOffSummary:
      [
        improvedText ? `Improved: ${improvedText}` : 'No change vs baseline',
        worsenedText ? `Trade-off: ${worsenedText}` : '',
      ]
        .filter(Boolean)
        .join(' | '),
    origin,
  };
}

interface SimulationContextValue {
  activePage: NavPageId;
  setActivePage: (page: NavPageId) => void;
  facility: FacilityProfile;
  facilities: FacilityProfile[];
  setFacilityId: (id: string) => void;
  running: boolean;
  setRunning: (v: boolean) => void;
  tickCount: number;
  currentTimeLabel: string;
  conditions: OperatingConditions;
  updateConditions: (patch: Partial<OperatingConditions>) => void;
  setWaterStress: (level: WaterStressLevel) => void;
  activeStrategyId: CoolingStrategyId;
  setActiveStrategyId: (id: CoolingStrategyId) => void;
  weights: ObjectiveWeights;
  setWeights: (w: ObjectiveWeights) => void;
  racks: RackUnit[];
  sensors: SensorReading[];
  history: TelemetryPoint[];
  alerts: OperationalAlert[];
  optimisation: OptimisationResult;
  scenarios: SavedScenario[];
  saveCurrentScenario: (name: string) => void;
  deleteScenario: (id: string) => void;
  decisionHistory: DecisionRecord[];
  commitOptimisationDecision: (
    origin?: DecisionRecord['origin'],
    applyRecommended?: boolean
  ) => OptimisationResult;
  resetSimulation: () => void;
  presentationOpen: boolean;
  setPresentationOpen: (open: boolean) => void;
  presentationStep: number;
  setPresentationStep: (step: number) => void;
  selectedRackId: string | null;
  setSelectedRackId: (id: string | null) => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export const SimulationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialFacility = FACILITIES[0];
  const initialConditions = makeDefaultConditions(initialFacility);

  const [activePage, setActivePageState] = useState<NavPageId>('command');
  const setActivePage = useCallback((page: NavPageId) => {
    setActivePageState(page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);
  const [facilityId, setFacilityIdState] = useState<string>(initialFacility.id);
  const [running, setRunning] = useState<boolean>(true);
  const [tickCount, setTickCount] = useState<number>(18);
  const [conditions, setConditions] = useState<OperatingConditions>(initialConditions);
  const [activeStrategyId, setActiveStrategyId] = useState<CoolingStrategyId>(
    initialFacility.defaultCoolingStrategy
  );
  const [weights, setWeights] = useState<ObjectiveWeights>(DEFAULT_WEIGHTS);
  const [history, setHistory] = useState<TelemetryPoint[]>(() =>
    seedInitialHistory(initialFacility, initialConditions, initialFacility.defaultCoolingStrategy, 18)
  );
  const [presentationOpen, setPresentationOpen] = useState<boolean>(false);
  const [presentationStep, setPresentationStep] = useState<number>(0);
  const [selectedRackId, setSelectedRackId] = useState<string | null>('R-A2');

  const facility = useMemo(() => getFacilityById(facilityId), [facilityId]);

  const optimisation = useMemo(
    () => runOptimisation(facility, conditions, weights, activeStrategyId),
    [facility, conditions, weights, activeStrategyId]
  );

  const [scenarios, setScenarios] = useState<SavedScenario[]>(() => {
    const base = buildSavedScenario(
      'Baseline — Moderate Stress',
      initialFacility,
      initialConditions,
      DEFAULT_WEIGHTS,
      'evaporative'
    ).scenario;
    const peak = buildSavedScenario(
      'GPU Surge + Severe Drought',
      initialFacility,
      { ...initialConditions, gpuUtilPct: 92, ambientTempC: 35.5, waterStress: 'severe' },
      { energy: 20, water: 35, carbon: 20, performance: 15, cost: 10 },
      'evaporative'
    ).scenario;
    return [base, peak];
  });

  const [decisionHistory, setDecisionHistory] = useState<DecisionRecord[]>(() => {
    const initOpt = runOptimisation(
      initialFacility,
      initialConditions,
      DEFAULT_WEIGHTS,
      initialFacility.defaultCoolingStrategy
    );
    const prevCond: OperatingConditions = {
      ...initialConditions,
      waterStress: 'normal',
      gpuUtilPct: 54,
    };
    const prevOpt = runOptimisation(initialFacility, prevCond, DEFAULT_WEIGHTS, 'evaporative');
    return [
      makeDecisionRecord(initialFacility, initialConditions, initOpt, 'initial'),
      {
        ...makeDecisionRecord(initialFacility, prevCond, prevOpt, 'initial'),
        id: 'DEC-BASE01',
        timestamp: '08:15:00',
      },
    ];
  });

  const [currentTimeLabel, setCurrentTimeLabel] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour12: false })
  );

  // Live clock & simulated IoT tick
  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setCurrentTimeLabel(new Date().toLocaleTimeString([], { hour12: false }));
    }, 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    if (!running) return;
    const simTimer = window.setInterval(() => {
      setTickCount((prev) => {
        const next = prev + 1;
        setHistory((prevHist) => {
          const pt = buildTelemetryPoint(facility, conditions, activeStrategyId, next);
          return [...prevHist.slice(-23), pt];
        });
        return next;
      });
    }, 3000);
    return () => window.clearInterval(simTimer);
  }, [running, facility, conditions, activeStrategyId]);

  const racks = useMemo(
    () => buildRacks(facility, conditions, activeStrategyId, tickCount),
    [facility, conditions, activeStrategyId, tickCount]
  );

  const sensors = useMemo(
    () => buildSensorsFromHistory(facility, history, conditions),
    [facility, history, conditions]
  );

  const alerts = useMemo(
    () => buildAlerts(facility, history[history.length - 1], conditions, activeStrategyId),
    [facility, history, conditions, activeStrategyId]
  );

  const pushImmediatePoint = useCallback(
    (fac: FacilityProfile, cond: OperatingConditions, strat: CoolingStrategyId) => {
      setTickCount((prev) => {
        const next = prev + 1;
        setHistory((prevHist) => [
          ...prevHist.slice(-23),
          buildTelemetryPoint(fac, cond, strat, next),
        ]);
        return next;
      });
    },
    []
  );

  const setFacilityId = useCallback((id: string) => {
    const nextFac = getFacilityById(id);
    const nextCond = makeDefaultConditions(nextFac);
    setFacilityIdState(id);
    setConditions(nextCond);
    setActiveStrategyId(nextFac.defaultCoolingStrategy);
    setHistory(seedInitialHistory(nextFac, nextCond, nextFac.defaultCoolingStrategy, 18));
    setTickCount(18);
  }, []);

  const updateConditions = useCallback(
    (patch: Partial<OperatingConditions>) => {
      setConditions((prev) => {
        const next = { ...prev, ...patch };
        pushImmediatePoint(facility, next, activeStrategyId);
        return next;
      });
    },
    [facility, activeStrategyId, pushImmediatePoint]
  );

  const setWaterStress = useCallback(
    (level: WaterStressLevel) => {
      updateConditions({ waterStress: level });
    },
    [updateConditions]
  );

  const handleSetStrategy = useCallback(
    (id: CoolingStrategyId) => {
      setActiveStrategyId(id);
      pushImmediatePoint(facility, conditions, id);
    },
    [facility, conditions, pushImmediatePoint]
  );

  const saveCurrentScenario = useCallback(
    (name: string) => {
      const { scenario } = buildSavedScenario(
        name.trim() || `Scenario ${scenarios.length + 1}`,
        facility,
        conditions,
        weights,
        activeStrategyId
      );
      setScenarios((prev) => [scenario, ...prev].slice(0, 8));
    },
    [facility, conditions, weights, activeStrategyId, scenarios.length]
  );

  const deleteScenario = useCallback((id: string) => {
    setScenarios((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const commitOptimisationDecision = useCallback(
    (origin: DecisionRecord['origin'] = 'manual', applyRecommended = true) => {
      const res = runOptimisation(facility, conditions, weights, activeStrategyId);
      const record = makeDecisionRecord(facility, conditions, res, origin);
      setDecisionHistory((prev) => [record, ...prev].slice(0, 40));
      if (applyRecommended) {
        setActiveStrategyId(res.recommendedStrategyId);
        pushImmediatePoint(facility, conditions, res.recommendedStrategyId);
      }
      return res;
    },
    [facility, conditions, weights, activeStrategyId, pushImmediatePoint]
  );

  const resetSimulation = useCallback(() => {
    const defCond = makeDefaultConditions(facility);
    setConditions(defCond);
    setActiveStrategyId(facility.defaultCoolingStrategy);
    setWeights(DEFAULT_WEIGHTS);
    setHistory(seedInitialHistory(facility, defCond, facility.defaultCoolingStrategy, 18));
    setTickCount(18);
    setRunning(true);
  }, [facility]);

  const value: SimulationContextValue = {
    activePage,
    setActivePage,
    facility,
    facilities: FACILITIES,
    setFacilityId,
    running,
    setRunning,
    tickCount,
    currentTimeLabel,
    conditions,
    updateConditions,
    setWaterStress,
    activeStrategyId,
    setActiveStrategyId: handleSetStrategy,
    weights,
    setWeights,
    racks,
    sensors,
    history,
    alerts,
    optimisation,
    scenarios,
    saveCurrentScenario,
    deleteScenario,
    decisionHistory,
    commitOptimisationDecision,
    resetSimulation,
    presentationOpen,
    setPresentationOpen,
    presentationStep,
    setPresentationStep,
    selectedRackId,
    setSelectedRackId,
  };

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
};

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside SimulationProvider');
  }
  return ctx;
}
