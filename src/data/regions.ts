import type { Region, RegionFilter } from '../types';

export const REGION_LABELS: Record<RegionFilter, string> = {
  all: 'ทั้งประเทศ',
  north: 'ภาคเหนือ',
  northeast: 'ภาคอีสาน',
  central: 'ภาคกลาง',
  east: 'ภาคตะวันออก',
  west: 'ภาคตะวันตก',
  south: 'ภาคใต้',
};

export const REGION_ORDER: RegionFilter[] = [
  'all',
  'north',
  'northeast',
  'central',
  'east',
  'west',
  'south',
];

export function regionLabel(region: Region): string {
  return REGION_LABELS[region];
}
