import { REGION_LABELS, REGION_ORDER } from '../data/regions';
import type { RegionFilter as RegionFilterType } from '../types';
import './RegionFilter.css';

type Props = {
  value: RegionFilterType;
  onChange: (value: RegionFilterType) => void;
};

export function RegionFilter({ value, onChange }: Props) {
  return (
    <div className="region-filter" role="group" aria-label="เลือกภาค">
      {REGION_ORDER.map((region) => (
        <button
          key={region}
          type="button"
          className={`region-chip ${value === region ? 'active' : ''}`}
          onClick={() => onChange(region)}
        >
          {REGION_LABELS[region]}
        </button>
      ))}
    </div>
  );
}
