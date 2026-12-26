import React, { useEffect, useState } from 'react';
import { Check, GraduationCap, RotateCcw, Trash2, X } from 'lucide-react';
import * as v2 from '../api/v2';
import { formatDH } from '../utils/orchestrator';
import { CardHeader, Pill } from './ui';

const BTN = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed';
const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');

const proofText = (p: v2.LearnedRule['preuves'][number]) =>
  [
    p.de && p.vers ? `${p.de} → ${p.vers}` : '',
    p.qte_ia !== undefined && p.qte_finale !== undefined && p.qte_ia !== p.qte_finale ? `${p.qte_ia} → ${p.qte_finale}` : '',
    p.commentaire ? `« ${p.commentaire} »` : '',
  ].filter(Boolean).join(' · ');

export const MemoryPage: React.FC<{
  memory: v2.Memory | null;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}> = ({ memory, canEdit, onChanged }) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState({ title: '', description: '' });

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  if (!memory) return <div className="ork-card p-10 text-center text-sm">Chargement...</div>;

  return (
    <div className="space-y-5">
      {error && <div role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 px-4 py-3 text-xs">{error}</div>}

      <section className="ork-card p-5 space-y-4">
        <CardHeader
          title={<span className="flex items-center gap-2"><GraduationCap className="w-4 h-4 text-[#8B5A2B] dark:text-[#E0A978]" />Ce que l’app a appris de vos décisions</span>}
          subtitle="Après 2 corrections identiques de suite, OrkestrIA propose une règle. Elle sert aux prochains plans seulement si vous l’acceptez."
          aside={<Pill tone="brand">{memory.learned.filter((l) => l.statut === 'acceptee').length} appliquée(s)</Pill>}
        />
        {memory.learned.length === 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">Aucune habitude détectée. Corrigez une quantité ou un fournisseur dans deux plans, une règle apparaîtra ici.</p>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {memory.learned.map((l) => (
            <article key={l.key} className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-[13px] font-semibold text-[#132238] dark:text-white">{l.produit || l.fournisseur}</h3>
                <Pill tone={l.statut === 'acceptee' ? 'success' : l.statut === 'ignoree' ? 'neutral' : 'warning'}>
                  {l.statut === 'acceptee' ? 'Appliquée' : l.statut === 'ignoree' ? 'Ignorée' : 'À décider'}
                </Pill>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200">{l.texte}</p>
              <ul className="ork-meta space-y-1">
                {l.preuves.map((p, i) => <li key={i}>{date(p.date)} · {proofText(p) || p.decision}</li>)}
              </ul>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {l.statut !== 'acceptee' && (
                    <button type="button" disabled={busy} onClick={() => run(() => v2.answerLearned(l.key, true))} className={`${BTN} bg-[#1E40AF] hover:bg-[#1E3A8A] text-white`}>
                      <Check className="w-3.5 h-3.5" />Appliquer aux prochains plans
                    </button>
                  )}
                  {l.statut === 'a_decider' && (
                    <button type="button" disabled={busy} onClick={() => run(() => v2.answerLearned(l.key, false))} className={`${BTN} border border-slate-200 dark:border-slate-700`}>
                      <X className="w-3.5 h-3.5" />Ignorer
                    </button>
                  )}
                  {l.statut === 'acceptee' && (
                    <button type="button" disabled={busy} onClick={() => run(() => v2.answerLearned(l.key, null))} className={`${BTN} border border-slate-200 dark:border-slate-700`}>
                      <RotateCcw className="w-3.5 h-3.5" />Ne plus appliquer
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="ork-card p-5 space-y-4">
        <CardHeader title="Mémoire métier" subtitle="Vos règles actives entrent dans le calcul de chaque plan. Le budget écrit dans une demande remplace le plafond." />
        {memory.treasury && (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Trésorerie : {formatDH(memory.treasury.solde)} saisis − {formatDH(memory.treasury.engage)} de commandes approuvées depuis = <strong>{formatDH(memory.treasury.solde - memory.treasury.engage)}</strong>
          </p>
        )}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {memory.rules.map((r) => <RuleRow key={r.id} rule={r} disabled={!canEdit || busy} run={run} />)}
        </div>
        {canEdit && (
          <form
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (note.title.trim().length < 2) return;
              void run(() => v2.addNote(note.title, note.description)).then(() => setNote({ title: '', description: '' }));
            }}
          >
            <div className="ork-card-title text-sm">Ajouter une note du gérant</div>
            <p className="ork-meta">Une note libre est lue par Gemini quand il explique le plan. Elle ne change pas les quantités.</p>
            <div className="flex flex-wrap gap-2">
              <input aria-label="Titre de la note" value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} placeholder="Titre" className="ork-input px-3 py-2 text-xs w-52" />
              <input aria-label="Texte de la note" value={note.description} onChange={(e) => setNote({ ...note, description: e.target.value })} placeholder="Ex : Distri Atlas ne livre pas le vendredi" className="ork-input px-3 py-2 text-xs flex-1 min-w-52" />
              <button type="submit" disabled={busy} className={`${BTN} bg-[#132238] dark:bg-[#1E40AF] text-white`}>Enregistrer</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};

const RuleRow: React.FC<{
  rule: v2.MemoryRule; disabled: boolean; run: (a: () => Promise<unknown>) => Promise<void>;
}> = ({ rule, disabled, run }) => {
  const [value, setValue] = useState(rule.value?.toString() ?? '');
  useEffect(() => setValue(rule.value?.toString() ?? ''), [rule.value]);
  const hasValue = rule.kind !== 'note' && rule.kind !== 'tendance';
  const number = Number(value.replace(',', '.'));
  const changed = hasValue && value.trim() !== '' && !Number.isNaN(number) && number !== rule.value;
  return (
    <div className="py-3.5 flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-60">
        <div className="text-[13px] font-semibold text-[#132238] dark:text-white">{rule.title}</div>
        <p className="ork-meta mt-0.5">{rule.description}</p>
      </div>
      {hasValue && (
        <input aria-label={rule.title} inputMode="decimal" value={value} disabled={disabled} onChange={(e) => setValue(e.target.value)} placeholder="Valeur" className="ork-input w-28 px-3 py-1.5 text-xs text-right tabular-nums" />
      )}
      {changed && (
        <button type="button" disabled={disabled} onClick={() => run(() => v2.patchRule(rule.id, { value: number, active: true }))} className={`${BTN} bg-[#1E40AF] text-white`}>
          Enregistrer
        </button>
      )}
      <button
        type="button" role="switch" aria-checked={rule.active} aria-label={`Activer : ${rule.title}`} disabled={disabled}
        onClick={() => run(() => v2.patchRule(rule.id, { active: !rule.active }))}
        className={`${BTN} w-20 justify-center ${rule.active ? 'bg-[#1E40AF] text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}
      >
        {rule.active ? 'Active' : 'Inactive'}
      </button>
      {rule.kind === 'note' && (
        <button type="button" aria-label="Supprimer la note" disabled={disabled} onClick={() => run(() => v2.deleteRule(rule.id))} className="p-1.5 text-slate-400 hover:text-[#B91C1C] cursor-pointer">
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
