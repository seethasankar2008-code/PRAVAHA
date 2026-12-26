export interface MetricDefinition {
  key: string;
  label: string;
  unit: string;
  formula: string;
  description: string;
}

export const METRIC_DEFINITIONS: Record<string, MetricDefinition> = {
  itEnergy: {
    key: 'itEnergy',
    label: 'IT Energy Consumption',
    unit: 'kW',
    formula: 'P_IT = P_max × [0.28 + 0.72 × (0.35·u_CPU + 0.65·u_GPU)]',
    description:
      'Simulated electrical power drawn by server racks (compute, memory, storage, GPUs). Excludes facility cooling and UPS losses.',
  },
  coolingEnergy: {
    key: 'coolingEnergy',
    label: 'Cooling Energy',
    unit: 'kW',
    formula: 'P_cool = (Q_heat / COP_effective) × f_fan/pump',
    description:
      'Estimated electrical power consumed by chillers, pumps, CRAC/CDU fans, and cooling-tower drives rejecting IT heat.',
  },
  pue: {
    key: 'pue',
    label: 'PUE (Power Usage Effectiveness)',
    unit: 'ratio',
    formula: 'PUE = Total Facility Power / IT Equipment Power',
    description:
      'Standard ISO/IEC 30134-2 energy overhead metric. 1.00 is theoretical ideal (no overhead); lower indicates less non-IT energy loss.',
  },
  wue: {
    key: 'wue',
    label: 'WUE (Water Usage Effectiveness)',
    unit: 'L/kWh',
    formula: 'WUE = Site Water Consumption (L/hr) / IT Power (kW)',
    description:
      'Green Grid metric quantifying direct on-site cooling water (evaporation + blowdown) consumed per kWh of IT compute energy.',
  },
  inletTemp: {
    key: 'inletTemp',
    label: 'Server Inlet Temperature',
    unit: '°C',
    formula: 'T_inlet = T_supply + ΔT_approach + ΔT_density + ΔT_ambient',
    description:
      'Cold-aisle air/fluid supply temperature entering racks. ASHRAE A1 recommended band: 18–27 °C; hard prototype limit: 32 °C.',
  },
  humidity: {
    key: 'humidity',
    label: 'Relative Humidity',
    unit: '%',
    formula: 'RH = (e / e_s(T)) × 100%',
    description:
      'Supply air moisture ratio. Affects evaporative cooling wet-bulb potential, static discharge protection, and dew-point margin.',
  },
  waterConsumption: {
    key: 'waterConsumption',
    label: 'Water Consumption',
    unit: 'L/hr',
    formula: 'W_hr = Q_heat × w_strategy × f_ambient × f_stress',
    description:
      'Simulated hourly site makeup water demand (cooling tower evaporation, adiabatic trim, and blowdown) against local stress caps.',
  },
  carbonIntensity: {
    key: 'carbonIntensity',
    label: 'Grid Carbon Intensity',
    unit: 'gCO₂e/kWh',
    formula: 'Emissions (kgCO₂e/hr) = (P_total × CI_grid) / 1000',
    description:
      'Estimated greenhouse-gas intensity per kWh of electricity supplied by the regional grid mix (varies over diurnal solar/peak curves).',
  },
  workloadUtil: {
    key: 'workloadUtil',
    label: 'Workload Utilisation',
    unit: '%',
    formula: 'u_total = 0.35 × u_CPU + 0.65 × u_GPU',
    description:
      'Weighted aggregate utilisation across CPU batch clusters and GPU AI training/inference pods.',
  },
};

export const FORMULA_CARDS = [
  METRIC_DEFINITIONS.pue,
  METRIC_DEFINITIONS.wue,
  METRIC_DEFINITIONS.carbonIntensity,
  METRIC_DEFINITIONS.coolingEnergy,
  METRIC_DEFINITIONS.inletTemp,
  METRIC_DEFINITIONS.itEnergy,
];
