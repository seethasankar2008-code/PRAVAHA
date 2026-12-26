import type { FacilityProfile } from './types';

export const FACILITIES: FacilityProfile[] = [
  {
    id: 'BLR-HYD-01',
    name: 'Bengaluru AI Research Campus',
    shortName: 'BLR-01',
    region: 'Karnataka, India (Conceptual)',
    climateClass: 'Tropical Plateau — Moderate Dry-Bulb / Seasonal Water Stress',
    rackCount: 16,
    maxItCapacityKw: 480,
    maxCoolingCapacityKw: 540,
    baseAmbientTempC: 30.5,
    baseHumidityPct: 54,
    baseCarbonIntensity: 620,
    defaultWaterStress: 'moderate',
    waterCapLph: {
      normal: 1100,
      moderate: 520,
      severe: 160,
    },
    electricityTariffUsdPerKwh: 0.115,
    waterTariffUsdPerKL: 1.85,
    defaultCoolingStrategy: 'evaporative',
    powerOverheadFactor: 0.08,
    description:
      'Conceptual 16-rack AI research hall modeled with mixed GPU training pods and CPU batch clusters. Subject to seasonal reservoir stress and elevated daytime grid carbon.',
    heroImage: '/assets/datacenter-interior.jpg',
  },
  {
    id: 'PHX-DES-02',
    name: 'Maricopa High-Density Pod',
    shortName: 'PHX-02',
    region: 'Arizona, USA (Conceptual)',
    climateClass: 'Hot Arid — High Ambient / Severe Water Stress',
    rackCount: 16,
    maxItCapacityKw: 560,
    maxCoolingCapacityKw: 620,
    baseAmbientTempC: 37.2,
    baseHumidityPct: 24,
    baseCarbonIntensity: 410,
    defaultWaterStress: 'severe',
    waterCapLph: {
      normal: 1250,
      moderate: 500,
      severe: 120,
    },
    electricityTariffUsdPerKwh: 0.098,
    waterTariffUsdPerKL: 2.95,
    defaultCoolingStrategy: 'evaporative',
    powerOverheadFactor: 0.075,
    description:
      'Conceptual arid-climate AI inference pod illustrating sharp trade-offs between high dry-bulb chiller power and strict municipal water conservation caps.',
    heroImage: '/assets/air-chiller.jpg',
  },
  {
    id: 'DUB-NTH-03',
    name: 'North Sea Edge Cluster',
    shortName: 'DUB-03',
    region: 'Temperate Maritime (Conceptual)',
    climateClass: 'Cool Maritime — Low Ambient / Low Carbon Grid',
    rackCount: 16,
    maxItCapacityKw: 440,
    maxCoolingCapacityKw: 490,
    baseAmbientTempC: 15.8,
    baseHumidityPct: 72,
    baseCarbonIntensity: 185,
    defaultWaterStress: 'normal',
    waterCapLph: {
      normal: 1000,
      moderate: 480,
      severe: 130,
    },
    electricityTariffUsdPerKwh: 0.142,
    waterTariffUsdPerKL: 1.45,
    defaultCoolingStrategy: 'air',
    powerOverheadFactor: 0.07,
    description:
      'Conceptual temperate edge facility where free-cooling economics and low-carbon wind-heavy electricity strongly favor dry and low-water cooling architectures.',
    heroImage: '/assets/cern-aisle.jpg',
  },
];

export function getFacilityById(id: string): FacilityProfile {
  return FACILITIES.find((f) => f.id === id) ?? FACILITIES[0];
}
