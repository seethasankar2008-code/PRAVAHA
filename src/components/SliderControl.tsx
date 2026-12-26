import React from 'react';

interface SliderControlProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  tone?: 'blue' | 'teal' | 'amber';
  helper?: string;
  onChange: (value: number) => void;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  tone = 'blue',
  helper,
  onChange,
}) => {
  const toneClass = tone === 'teal' ? 'teal' : tone === 'amber' ? 'amber' : '';
  const cssVars = {
    '--control-value': String(value),
    '--attr-min': String(min),
    '--attr-max': String(max),
  } as React.CSSProperties;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-[#202C3A]">
          {label}
        </label>
        <span className="tabular-nums rounded border border-[#DFE4EA] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-semibold text-[#202C3A]">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={`${value}${unit}`}
        style={cssVars}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`pravaha-slider ${toneClass}`}
      />
      {helper && <p className="text-[11px] text-[#687789]">{helper}</p>}
    </div>
  );
};
