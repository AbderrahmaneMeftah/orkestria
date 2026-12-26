import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import * as v2 from '../api/v2';
import { formatDH } from '../utils/orchestrator';
import { CardHeader, Pill } from './ui';

const START: v2.Scenario = {
  horizon_jours: 7, ventes_pct: 0, prix_pct: 0, fournisseur: null, fournisseur_retard: 0, fournisseur_absent: false, budget_max: null,
};
const PRESETS: { label: string; change: Partial<v2.Scenario> }[] = [
  { label: 'Ramadan : ventes +40 %', change: { ventes_pct: 40 } },
  { label: 'Prix +10 %', change: { prix_pct: 10 } },
  { label: 'Plan sur 14 jours', change: { horizon_jours: 14 } },
];

/** "Et si ?": the same Python formulas as the real plan, with other inputs. Nothing is saved. */
export const SimulatorPage: React.FC<{ suppliers: string[] }> = ({ suppliers }) => {
  const [scenario, setScenario] = useState<v2.Scenario>(START);
  const [result, setResult] = useState<v2.SimulationResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      v2.simulate(scenario)
        .then((r) => { if (current) { setResult(r); setError(''); } })
        .catch((e) => { if (current) setError(e instanceof Error ? e.message : 'Simulation impossible.'); });
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [scenario]);

  const set = (change: Partial<v2.Scenario>) => setScenario((s) => ({ ...s, ...change }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-4 ork-card p-5 space-y-5">
        <CardHeader title="Et si... ?" subtitle="Le plan n’est pas modifié : c’est une simulation." aside={
          <button type="button" onClick={() => setScenario(START)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#132238] dark:hover:text-white cursor-pointer"><RotateCcw className="w-3 h-3" />Remettre à zéro</button>
        } />
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => setScenario({ ...START, ...p.change })} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:border-[#1E40AF] cursor-pointer">{p.label}</button>
          ))}
        </div>
        <Slider label="Ventes" value={scenario.ventes_pct} min={-50} max={100} step={5} unit="%" signed onChange={(v) => set({ ventes_pct: v })} />
        <Slider label="Prix des fournisseurs" value={scenario.prix_pct} min={-20} max={50} step={5} unit="%" signed onChange={(v) => set({ prix_pct: v })} />
        <Slider label="Durée du plan" value={scenario.horizon_jours} min={3} max={30} step={1} unit="jours" onChange={(v) => set({ horizon_jours: v })} />
        <div className="space-y-2">
          <label className="ork-label block">Fournisseur en difficulté
            <select value={scenario.fournisseur ?? ''} onChange={(e) => set({ fournisseur: e.target.value || null, fournisseur_retard: e.target.value ? scenario.fournisseur_retard || 3 : 0, fournisseur_absent: false })} className="ork-input block mt-1.5 w-full px-2.5 py-2 text-xs">
              <option value="">Aucun</option>
              {suppliers.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          {scenario.fournisseur && (
            <>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={scenario.fournisseur_absent} onChange={(e) => set({ fournisseur_absent: e.target.checked })} />Il ne livre plus du tout</label>
              {!scenario.fournisseur_absent && <Slider label="Retard" value={scenario.fournisseur_retard} min={1} max={15} step={1} unit="jours" onChange={(v) => set({ fournisseur_retard: v })} />}
            </>
          )}
        </div>
      </section>

      <div className="lg:col-span-8 space-y-5">
        {error && <div role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 px-4 py-3 text-xs">{error}</div>}
        {result && (
          <>
            <section className="ork-card p-5 space-y-4">
              <CardHeader title="Plan actuel et scénario" />
              <table className="w-full text-xs tabular-nums">
                <thead className="text-[11px] text-slate-500 dark:text-slate-400 text-right"><tr><th /><th className="py-2 font-semibold">Aujourd’hui (7 j)</th><th className="py-2 font-semibold">Scénario</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <Line label="Total HT" a={formatDH(result.base.total_ht)} b={formatDH(result.scenario.total_ht)} />
                  <Line label="Produits à commander" a={result.base.nb_produits} b={result.scenario.nb_produits} />
                  <Line label="Dont urgents" a={result.base.nb_urgents} b={result.scenario.nb_urgents} />
                  <Line label="Ruptures avant livraison" a={result.base.nb_ruptures} b={result.scenario.nb_ruptures} />
                  <Line label="Dépassement du budget" a={formatDH(result.base.depassement)} b={formatDH(result.scenario.depassement)} />
                  {result.base.tresorerie && result.scenario.tresorerie && (
                    <Line label="Trésorerie après achat (TTC)" a={formatDH(result.base.tresorerie.apres_plan)} b={formatDH(result.scenario.tresorerie.apres_plan)} />
                  )}
                </tbody>
              </table>
              {result.sans_fournisseur.length > 0 && <p className="text-xs text-[#B91C1C] dark:text-red-300">Plus aucun fournisseur pour : {result.sans_fournisseur.join(', ')}</p>}
            </section>

            <section className="ork-card p-5 space-y-4">
              <CardHeader title="Trois façons d’acheter dans ce scénario" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {result.strategies.map((s, i) => (
                  <div key={s.nom} className={`rounded-lg border p-4 space-y-2 ${i === 0 ? 'border-[#1E40AF] dark:border-[#60A5FA]' : 'border-slate-200 dark:border-slate-700'}`}>
                    <div className="text-[13px] font-semibold text-[#132238] dark:text-white">{s.nom}</div>
                    <p className="ork-meta">{s.description}</p>
                    <div className="font-display text-lg font-bold tabular-nums text-[#132238] dark:text-white">{formatDH(s.total_ht)}</div>
                    <Pill tone={s.nb_ruptures ? 'danger' : 'success'}>{s.nb_ruptures} rupture(s) avant livraison</Pill>
                  </div>
                ))}
              </div>
            </section>

            <section className="ork-card p-5 space-y-3">
              <CardHeader title="Ce qui change" aside={<Pill>{result.changements.length} produit(s)</Pill>} />
              {result.changements.length === 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Aucun changement par rapport au plan d’aujourd’hui.</p>}
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {result.changements.map((c) => (
                  <div key={c.sku} className="py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3">
                    <span className="font-medium text-[#132238] dark:text-white">{c.produit}</span>
                    <span className="text-slate-500 dark:text-slate-400">{c.avant}</span>
                    <span>{c.apres}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

const Line: React.FC<{ label: string; a: React.ReactNode; b: React.ReactNode }> = ({ label, a, b }) => (
  <tr>
    <td className="py-2.5 text-slate-600 dark:text-slate-300">{label}</td>
    <td className="py-2.5 text-right">{a}</td>
    <td className={`py-2.5 text-right font-semibold ${a !== b ? 'text-[#1E40AF] dark:text-[#93C5FD]' : ''}`}>{b}</td>
  </tr>
);

const Slider: React.FC<{
  label: string; value: number; min: number; max: number; step: number; unit: string; signed?: boolean; onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit, signed, onChange }) => (
  <label className="block space-y-1.5">
    <span className="flex justify-between text-xs"><span className="ork-label">{label}</span><strong className="tabular-nums text-[#132238] dark:text-white">{signed && value > 0 ? '+' : ''}{value} {unit}</strong></span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#1E40AF]" />
  </label>
);
