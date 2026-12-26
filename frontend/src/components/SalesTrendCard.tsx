import React from 'react';
import { Trend } from '../api/v2';
import { CardHeader, Pill } from './ui';

/** Real weekly sales from the database: last 2 weeks compared with the weeks before. */
export const SalesTrendCard: React.FC<{ trends: Trend[] }> = ({ trends }) => {
  const moving = trends.filter((t) => Math.abs(t.pct) >= 5).slice(0, 5);
  return (
    <div className="lg:col-span-5 ork-card p-5 space-y-4">
      <CardHeader title="Tendance des ventes" subtitle="2 dernières semaines comparées aux précédentes" />
      {moving.length === 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Pas de changement notable, ou ventes par semaine non importées.</p>}
      <div className="space-y-3">
        {moving.map((t) => {
          const max = Math.max(1, ...t.semaines.map((s) => s.quantity));
          return (
            <div key={t.sku} className="flex items-center gap-3">
              <span className="flex-1 min-w-0 truncate text-xs font-medium text-[#132238] dark:text-white">{t.product_name}</span>
              <span className="flex items-end gap-0.5 h-7" role="img" aria-label={t.semaines.map((s) => `${s.week} : ${s.quantity}`).join(', ')}>
                {t.semaines.slice(-8).map((s, i, all) => (
                  <span key={s.week} title={`${s.week} : ${s.quantity}`} style={{ height: `${Math.max(6, (100 * s.quantity) / max)}%` }}
                    className={`w-2 rounded-sm ${i >= all.length - 2 ? 'bg-[#1E40AF] dark:bg-[#60A5FA]' : 'bg-slate-300 dark:bg-slate-600'}`} />
                ))}
              </span>
              <Pill tone={t.pct > 0 ? 'success' : 'danger'} className="tabular-nums w-20 justify-center">{t.pct > 0 ? '+' : '−'}{Math.abs(t.pct).toString().replace('.', ',')} %</Pill>
            </div>
          );
        })}
      </div>
    </div>
  );
};
