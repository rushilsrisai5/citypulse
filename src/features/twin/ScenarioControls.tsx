import { SIMULATION_SCENARIOS } from '../../services/simulationService';
import type { SimulationScenarioId } from '../../types/citypulse';

interface ScenarioControlsProps {
  selectedScenario: SimulationScenarioId;
  onSelectScenario: (scenarioId: SimulationScenarioId) => void;
}

export function ScenarioControls({
  selectedScenario,
  onSelectScenario,
}: ScenarioControlsProps) {
  return (
    <div
      role="group"
      aria-label="Digital twin simulation scenario"
      className="flex flex-wrap gap-2"
    >
      {SIMULATION_SCENARIOS.map((scenario) => {
        const isActive = scenario.id === selectedScenario;
        return (
          <button
            key={scenario.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectScenario(scenario.id)}
            className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              isActive
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-slate-50'
            }`}
          >
            <p className="font-semibold">{scenario.label}</p>
            <p
              className={`mt-0.5 text-[11px] ${
                isActive ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              {scenario.description}
            </p>
          </button>
        );
      })}
    </div>
  );
}
