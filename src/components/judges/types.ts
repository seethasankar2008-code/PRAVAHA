export type JudgesAreaId =
  | 'infrastructure'
  | 'workload'
  | 'resources'
  | 'cooling'
  | 'energy'
  | 'water'
  | 'sustainability'
  | 'scenarios'
  | 'architecture'
  | 'validation';

export type TwinLayerId = 'overview' | 'thermal' | 'airflow' | 'power' | 'water' | 'sensors';

export type SelectedAsset =
  | { kind: 'rack'; id: string }
  | { kind: 'cooling'; id: 'CRAC-01' | 'CDU-02' }
  | { kind: 'power'; id: 'PDU-MAIN' }
  | { kind: 'water'; id: 'WATER-LOOP' }
  | { kind: 'sensor'; id: string }
  | null;

export interface AreaDefinition {
  id: JudgesAreaId;
  label: string;
  shortLabel: string;
  layer: TwinLayerId;
  cue: string;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
  };
}

export const JUDGES_AREAS: AreaDefinition[] = [
  {
    id: 'infrastructure',
    label: 'Infrastructure Twin',
    shortLabel: 'Twin',
    layer: 'overview',
    cue: 'Orbit freely, zoom in, and click any GPU rack, cooling unit, power bus, or sensor pin to inspect live telemetry.',
    camera: { pos: [14.5, 9.5, 14.5], target: [0, 1.3, 0] },
  },
  {
    id: 'workload',
    label: 'Workload Intelligence',
    shortLabel: 'Workload',
    layer: 'overview',
    cue: 'Real Google Borg 2011-2 jobs drive scheduling-class separation: SLA-locked (class ≥ 2) vs flexible batch (class ≤ 1).',
    camera: { pos: [-9.5, 6.2, 10.5], target: [-1.2, 1.4, -1.8] },
  },
  {
    id: 'resources',
    label: 'Resource Utilisation',
    shortLabel: 'Resources',
    layer: 'thermal',
    cue: 'Multi-objective scoring evaluates Energy, Water, Carbon, Performance, and Cost together — never one KPI in isolation.',
    camera: { pos: [10.5, 11.5, 11.5], target: [0, 1.0, 0] },
  },
  {
    id: 'cooling',
    label: 'Cooling Analysis',
    shortLabel: 'Cooling',
    layer: 'airflow',
    cue: 'Toggle water stress levels to watch Evaporative towers get blocked under severe drought while Direct-to-Chip Liquid stays feasible.',
    camera: { pos: [-13.0, 5.5, 6.5], target: [-7.2, 1.5, -0.5] },
  },
  {
    id: 'energy',
    label: 'Energy & Power',
    shortLabel: 'Energy',
    layer: 'power',
    cue: 'Overhead busways supply Zone A GPU racks and Zone B CPU/storage; PUE tracks Total Facility Power divided by IT Compute Power.',
    camera: { pos: [13.5, 7.0, -9.5], target: [5.5, 2.2, 0] },
  },
  {
    id: 'water',
    label: 'Water Systems',
    shortLabel: 'Water',
    layer: 'water',
    cue: 'Animated teal header flow tracks modeled makeup water rate (L/hr) against the active facility water-stress allocation cap.',
    camera: { pos: [-11.5, 4.6, -9.0], target: [-5.8, 1.0, -0.5] },
  },
  {
    id: 'sustainability',
    label: 'Sustainability & Carbon',
    shortLabel: 'Carbon',
    layer: 'overview',
    cue: 'Grid carbon intensity fluctuates across the day; pairing low-water cooling with carbon-aware shifting cuts both water and emissions.',
    camera: { pos: [0.5, 12.5, 15.5], target: [0, 1.0, 0] },
  },
  {
    id: 'scenarios',
    label: 'Optimisation Scenarios',
    shortLabel: 'Scenarios',
    layer: 'thermal',
    cue: 'Drag GPU load, ambient °C, or water stress sliders — the 3D hall thermal state and trade-off charts react live.',
    camera: { pos: [11.5, 8.2, 12.0], target: [0, 1.2, 0] },
  },
  {
    id: 'architecture',
    label: 'Technical Architecture',
    shortLabel: 'Stack',
    layer: 'sensors',
    cue: 'End-to-end implemented pipeline: Google Borg CSV → FastAPI/Pydantic → SQLAlchemy (SQLite/Postgres) → Physics Engine → React + Three.js.',
    camera: { pos: [16.0, 10.5, 12.0], target: [0, 1.4, 0] },
  },
  {
    id: 'validation',
    label: 'Validation & Hardware',
    shortLabel: 'Hardware',
    layer: 'sensors',
    cue: 'Strict evidence separation: real Borg trace + modeled physics + simulated telemetry; physical ESP32 sensor rig is in preparation.',
    camera: { pos: [1.5, 5.2, 11.2], target: [-0.8, 1.8, -1.8] },
  },
];
