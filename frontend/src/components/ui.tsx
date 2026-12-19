import React from 'react';

/**
 * Shared presentation primitives for the workspace pages.
 * Visual only: no data logic lives here.
 */

/** Card header: title (+ optional subtitle) on the left, optional meta/action on the right. */
export const CardHeader: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  aside?: React.ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}> = ({ title, subtitle, aside, as = 'h2', className = '' }) => {
  const Heading = as;
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <Heading className="ork-card-title">{title}</Heading>
        {subtitle && <p className="ork-card-sub">{subtitle}</p>}
      </div>
      {aside && <div className="shrink-0 flex items-center gap-2">{aside}</div>}
    </div>
  );
};

type Tone = 'neutral' | 'brand' | 'bronze' | 'success' | 'warning' | 'danger';

const TONE_CLASSES: Record<Tone, string> = {
  neutral:
    'bg-slate-100 text-slate-600 dark:bg-slate-800/90 dark:text-slate-300 dark:ring-1 dark:ring-inset dark:ring-slate-700',
  brand:
    'bg-[#EFF6FF] text-[#1E40AF] dark:bg-[#1E3A8A]/45 dark:text-[#93C5FD] dark:ring-1 dark:ring-inset dark:ring-[#3B82F6]/35',
  bronze:
    'bg-[#FAF6F2] text-[#78492A] ring-1 ring-inset ring-[#E6DACD] dark:bg-[#5C3A21]/35 dark:text-[#E8B88A] dark:ring-[#8B5A2B]/60',
  success:
    'bg-emerald-50 text-[#15803D] dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-1 dark:ring-inset dark:ring-emerald-800/60',
  warning:
    'bg-amber-50 text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300 dark:ring-1 dark:ring-inset dark:ring-amber-800/60',
  danger:
    'bg-red-50 text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300 dark:ring-1 dark:ring-inset dark:ring-red-800/60',
};

export const Pill: React.FC<{ tone?: Tone; className?: string; children: React.ReactNode }> = ({
  tone = 'neutral',
  className = '',
  children,
}) => <span className={`ork-pill ${TONE_CLASSES[tone]} ${className}`}>{children}</span>;

const STATUS_TONES: Record<string, Tone> = {
  // Purchase orders
  'En attente': 'warning',
  'Révision demandée': 'bronze',
  Approuvé: 'success',
  Refusé: 'danger',
  // Workflows
  'À valider': 'warning',
  'En cours': 'brand',
  Terminé: 'success',
};

/** Status label rendered as a pill; the text is the status itself, unchanged. */
export const StatusPill: React.FC<{ status: string; className?: string }> = ({ status, className }) => (
  <Pill tone={STATUS_TONES[status] ?? 'neutral'} className={className}>
    {status}
  </Pill>
);

/**
 * Inline list of labelled quantities (Stock, Réservé, Dispo…).
 * Labels stay in the sans face, numbers are tabular so rows scan cleanly.
 */
export const Facts: React.FC<{
  items: { label: string; value: React.ReactNode; emphasis?: boolean }[];
  className?: string;
}> = ({ items, className = '' }) => (
  <dl className={`flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11px] leading-4 ${className}`}>
    {items.map((item) => (
      <div key={item.label} className="inline-flex items-baseline gap-1">
        <dt className="text-slate-500 dark:text-slate-400">{item.label}</dt>
        <dd
          className={`tabular-nums font-semibold ${
            item.emphasis ? 'text-[#1E40AF] dark:text-[#93C5FD]' : 'text-[#132238] dark:text-slate-100'
          }`}
        >
          {item.value}
        </dd>
      </div>
    ))}
  </dl>
);
