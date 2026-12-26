import React from 'react';
import { InfoTooltip } from './InfoTooltip';

interface KpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
  sublabel?: string;
  status?: 'normal' | 'warning' | 'critical' | 'teal';
  tooltipDesc: string;
  tooltipFormula?: string;
  icon?: React.ReactNode;
}

const STATUS_DOT: Record<NonNullable<KpiCardProps['status']>, string> = {
  normal: 'bg-[#2D7D5B]',
  teal: 'bg-[#329A99]',
  warning: 'bg-[#B87314]',
  critical: 'bg-[#B43C3C]',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  unit,
  sublabel,
  status = 'normal',
  tooltipDesc,
  tooltipFormula,
  icon,
}) => {
  const valueColor =
    status === 'critical'
      ? 'text-[#B43C3C]'
      : status === 'warning'
        ? 'text-[#B87314]'
        : 'text-[#202C3A]';

  return (
    <div className="flex flex-col justify-between rounded-md border border-[#DFE4EA] bg-white p-3.5 transition-colors hover:border-[#C5CED8]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[status]}`} />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#687789]">
            {label}
          </span>
          <InfoTooltip label={label} description={tooltipDesc} formula={tooltipFormula} />
        </div>
        {icon && <span className="text-[#687789]">{icon}</span>}
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className={`tabular-nums text-[22px] font-semibold leading-none tracking-tight ${valueColor}`}>
          {value}
        </span>
        {unit && <span className="text-xs font-medium text-[#687789]">{unit}</span>}
      </div>
      {sublabel && <p className="mt-1.5 text-[11px] text-[#687789]">{sublabel}</p>}
    </div>
  );
};
