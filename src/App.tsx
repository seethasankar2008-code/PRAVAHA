import React from 'react';
import { AppShell } from './components/AppShell';
import { JudgesPresentationMode } from './components/judges/JudgesPresentationMode';
import { CommandCentrePage } from './pages/CommandCentrePage';
import { CoolingStrategiesPage } from './pages/CoolingStrategiesPage';
import { DecisionHistoryPage } from './pages/DecisionHistoryPage';
import { InfrastructureTwinPage } from './pages/InfrastructureTwinPage';
import { ReportsPage } from './pages/ReportsPage';
import { ResourceIntelligencePage } from './pages/ResourceIntelligencePage';
import { ScenarioLaboratoryPage } from './pages/ScenarioLaboratoryPage';
import { SensorIntelligencePage } from './pages/SensorIntelligencePage';
import { SustainabilityAnalyticsPage } from './pages/SustainabilityAnalyticsPage';
import { WorkloadOrchestrationPage } from './pages/WorkloadOrchestrationPage';
import { SimulationProvider, useSimulation } from './store/SimulationContext';

const ActiveRouteView: React.FC = () => {
  const { activePage } = useSimulation();
  switch (activePage) {
    case 'command':
      return <CommandCentrePage />;
    case 'twin':
      return <InfrastructureTwinPage />;
    case 'sensors':
      return <SensorIntelligencePage />;
    case 'resource':
      return <ResourceIntelligencePage />;
    case 'cooling':
      return <CoolingStrategiesPage />;
    case 'workloads':
      return <WorkloadOrchestrationPage />;
    case 'analytics':
      return <SustainabilityAnalyticsPage />;
    case 'scenarios':
      return <ScenarioLaboratoryPage />;
    case 'history':
      return <DecisionHistoryPage />;
    case 'reports':
      return <ReportsPage />;
    default:
      return <CommandCentrePage />;
  }
};

export function App() {
  return (
    <SimulationProvider>
      <AppShell>
        <ActiveRouteView />
      </AppShell>
      <JudgesPresentationMode />
    </SimulationProvider>
  );
}

export default App;
