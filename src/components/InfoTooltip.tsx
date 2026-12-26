import React, { useState } from 'react';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
  label: string;
  description: string;
  formula?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({ label, description, formula }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Info about ${label}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#687789] transition-colors hover:bg-[#E7ECF2] hover:text-[#2868B2] focus-visible:outline-2 focus-visible:outline-[#2868B2]"
      >
        <Info className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-md border border-[#CBD5E1] bg-[#142334] p-2.5 text-left text-xs leading-relaxed text-[#F1F5F9] shadow-lg"
        >
          <p className="font-semibold text-white">{label}</p>
          <p className="mt-1 text-[#CBD5E1]">{description}</p>
          {formula && (
            <p className="mt-1.5 rounded bg-[#1D3148] px-1.5 py-1 font-mono text-[10px] text-[#7FD3D2]">
              {formula}
            </p>
          )}
        </div>
      )}
    </span>
  );
};
