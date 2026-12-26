import React from 'react';

type BadgeVariant = 'ok' | 'warn' | 'crit' | 'info' | 'neutral' | 'teal';

const STYLES: Record<BadgeVariant, string> = {
  ok: 'bg-[#EAF4EF] text-[#2D7D5B] border-[#C6E2D5]',
  warn: 'bg-[#FDF4E6] text-[#B87314] border-[#EED3A3]',
  crit: 'bg-[#FBECEC] text-[#B43C3C] border-[#ECC4C4]',
  info: 'bg-[#EBF2FA] text-[#2868B2] border-[#C5D9F0]',
  teal: 'bg-[#E9F5F5] text-[#237473] border-[#BDE0DF]',
  neutral: 'bg-[#F1F4F7] text-[#4C5C6E] border-[#DCE2E9]',
};

export const StatusBadge: React.FC<{
  variant: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}> = ({ variant, children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-semibold leading-4 ${STYLES[variant]} ${className}`}
  >
    {children}
  </span>
);
