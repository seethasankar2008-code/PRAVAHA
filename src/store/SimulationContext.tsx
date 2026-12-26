import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  pravahaApi,
  type BackendHealth,
  type BorgTraceSummary,
} from '../api/pravahaApi';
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

export type BackendStatus = 'connecting' | 'connected' | 'offline';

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
    tradeOffSummary: [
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
  judgesDemoOpen: boolean;
  setJudgesDemoOpen: (open: boolean) => void;
  selectedRackId: string | null;
  setSelectedRackId: (id: string | null) => void;
  // Phase 1 backend integration fields
  backendStatus: BackendStatus;
  backendHealth: BackendHealth | null;
  backendError: string | null;
  borgSummary: BorgTraceSummary | null;
  refreshBackend: () => Promise<void>;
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

  const [facilities, setFacilities] = useState<FacilityProfile[]>(FACILITIES);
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
  const [judgesDemoOpen, setJudgesDemoOpen] = useState<boolean>(false);
  const [selectedRackId, setSelectedRackId] = useState<string | null>('R-A2');

  const [backendStatus, setBackendStatus] = useState<BackendStatus>('connecting');
  const [backendHealth, setBackendHealth] = useState<BackendHealth | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [borgSummary, setBorgSummary] = useState<BorgTraceSummary | null>(null);

  const facility = useMemo(
    () => facilities.find((f) => f.id === facilityId) ?? getFacilityById(facilityId),
    [facilities, facilityId]
  );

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
    return [makeDecisionRecord(initialFacility, initialConditions, initOpt, 'initial')];
  });

  const [currentTimeLabel, setCurrentTimeLabel] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour12: false })
  );

  const refreshBackend = useCallback(async () => {
    setBackendStatus('connecting');
    try {
      const [health, remoteFacilities, remoteHist, remoteScenarios, remoteDecisions, remoteBorg] =
        await Promise.all([
          pravahaApi.getHealth(),
          pravahaApi.getFacilities(),
          pravahaApi.getMetricsHistory(facilityId, 24),
          pravahaApi.getScenarios(),
          pravahaApi.getDecisions(),
          pravahaApi.getBorgTraceSummary(),
        ]);
      setBackendHealth(health);
      setBackendStatus('connected');
      setBackendError(null);
      if (remoteFacilities.length > 0) setFacilities(remoteFacilities);
      if (remoteHist.points.length > 0) setHistory(remoteHist.points);
      setScenarios(remoteScenarios);
      setDecisionHistory(remoteDecisions);
      setBorgSummary(remoteBorg);
    } catch (err) {
      setBackendStatus('offline');
      setBackendHealth(null);
      setBackendError(err instanceof Error ? err.message : 'Backend unreachable');
    }
  }, [facilityId]);

  useEffect(() => {
    void refreshBackend();
  }, [refreshBackend]);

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
      if (backendStatus === 'connected') {
        void pravahaApi
          .evaluateAndPersist(fac.id, cond, weights, strat, true)
          .catch(() => undefined);
      }
    },
    [backendStatus, weights]
  );

  const setFacilityId = useCallback(
    (id: string) => {
      const nextFac = facilities.find((f) => f.id === id) ?? getFacilityById(id);
      const nextCond = makeDefaultConditions(nextFac);
      setFacilityIdState(id);
      setConditions(nextCond);
      setActiveStrategyId(nextFac.defaultCoolingStrategy);
      setHistory(seedInitialHistory(nextFac, nextCond, nextFac.defaultCoolingStrategy, 18));
      setTickCount(18);
    },
    [facilities]
  );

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
      const label = name.trim() || `Scenario ${scenarios.length + 1}`;
      if (backendStatus === 'connected') {
        void pravahaApi
          .createScenario(label, facility.id, conditions, weights, activeStrategyId)
          .then((saved) => {
            setScenarios((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)].slice(0, 20));
          })
          .catch((err) => {
            setBackendError(err instanceof Error ? err.message : 'Failed to save scenario');
            const { scenario } = buildSavedScenario(label, facility, conditions, weights, activeStrategyId);
            setScenarios((prev) => [scenario, ...prev].slice(0, 20));
          });
      } else {
        const { scenario } = buildSavedScenario(label, facility, conditions, weights, activeStrategyId);
        setScenarios((prev) => [scenario, ...prev].slice(0, 20));
      }
    },
    [backendStatus, facility, conditions, weights, activeStrategyId, scenarios.length]
  );

  const deleteScenario = useCallback(
    (id: string) => {
      setScenarios((prev) => prev.filter((s) => s.id !== id));
      if (backendStatus === 'connected') {
        void pravahaApi.deleteScenario(id).catch(() => undefined);
      }
    },
    [backendStatus]
  );

  const commitOptimisationDecision = useCallback(
    (origin: DecisionRecord['origin'] = 'manual', applyRecommended = true) => {
      const res = runOptimisation(facility, conditions, weights, activeStrategyId);
      if (backendStatus === 'connected') {
        void pravahaApi
          .createDecision(facility.id, conditions, weights, activeStrategyId, origin)
          .then((saved) => {
            setDecisionHistory((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)].slice(0, 60));
          })
          .catch(() => {
            const localRec = makeDecisionRecord(facility, conditions, res, origin);
            setDecisionHistory((prev) => [localRec, ...prev].slice(0, 60));
          });
      } else {
        const record = makeDecisionRecord(facility, conditions, res, origin);
        setDecisionHistory((prev) => [record, ...prev].slice(0, 60));
      }
      if (applyRecommended) {
        setActiveStrategyId(res.recommendedStrategyId);
        pushImmediatePoint(facility, conditions, res.recommendedStrategyId);
      }
      return res;
    },
    [backendStatus, facility, conditions, weights, activeStrategyId, pushImmediatePoint]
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
    facilities,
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
    judgesDemoOpen,
    setJudgesDemoOpen,
    selectedRackId,
    setSelectedRackId,
    backendStatus,
    backendHealth,
    backendError,
    borgSummary,
    refreshBackend,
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
