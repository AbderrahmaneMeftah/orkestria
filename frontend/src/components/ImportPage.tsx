import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, FileUp, MessageCircle } from 'lucide-react';
import * as v2 from '../api/v2';
import { ProductItem } from '../types';
import { formatPriceDH } from '../utils/orchestrator';
import { CardHeader, Pill } from './ui';

const BTN = 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed';
type Row = v2.ExtractedRow & { keep: boolean };

/** Every way to bring data in: WhatsApp text, photo, PDF, Excel. The user checks before anything is saved. */
export const ImportPage: React.FC<{
  products: ProductItem[];
  suppliers: string[];
  canEdit: boolean;
  onImportExcel: (file: File) => Promise<string>;
  onChanged: () => Promise<void>;
}> = ({ products, suppliers, canEdit, onImportExcel, onChanged }) => {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [source, setSource] = useState<'gemini' | 'regles'>('regles');
  const [issues, setIssues] = useState<v2.DataIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadIssues = useCallback(async () => setIssues(await v2.getIssues().catch(() => [])), []);
  useEffect(() => void loadIssues(), [loadIssues]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const read = () => run(async () => {
    const r = await v2.extract(text, file);
    setSource(r.source);
    setRows(r.lignes.map((l) => ({ ...l, keep: l.sku !== null })));
    if (r.lignes.length === 0) setError('Aucun prix ni stock trouvé dans ce document.');
  });

  const save = () => run(async () => {
    const lignes = (rows ?? []).filter((r) => r.keep).map((r) => ({
      type: r.type, sku: r.sku, fournisseur: r.fournisseur, prix_unitaire: r.prix_unitaire, delai_jours: r.delai_jours, quantite: r.quantite,
    }));
    const r = await v2.confirmRows(lignes);
    setMessage(`Enregistré : ${r.offres} prix fournisseur, ${r.stocks} stock(s).`);
    setRows(null);
    setText('');
    setFile(null);
    await onChanged();
  });

  const edit = (i: number, change: Partial<Row>) => setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, ...change } : r)));
  const kept = (rows ?? []).filter((r) => r.keep);
  const ready = kept.length > 0 && kept.every((r) => r.sku && (r.type === 'stock' ? r.quantite !== null : r.prix_unitaire && r.fournisseur));
  const num = (s: string) => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));

  if (!canEdit) return <div className="ork-card p-10 text-center text-sm">L’import des données est réservé au gérant et à l’administrateur.</div>;

  return (
    <div className="space-y-5">
      {message && <div role="status" className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#15803D] dark:text-emerald-300 px-4 py-3 text-xs whitespace-pre-line">{message}</div>}
      {error && <div role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 px-4 py-3 text-xs">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 ork-card p-5 space-y-3.5">
          <CardHeader title={<span className="flex items-center gap-2"><MessageCircle className="w-4 h-4 text-[#15803D]" />Message WhatsApp, photo ou PDF</span>} subtitle="Collez le message du fournisseur, ou choisissez une photo, un PDF ou un export WhatsApp (.txt)." />
          <textarea aria-label="Message à lire" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Souss Grossiste: Salam, zit Lesieur 5L b 76,50 dh, livraison 5 jours'} className="ork-input w-full px-3 py-2 text-xs leading-relaxed" />
          <div className="flex flex-wrap items-center gap-2.5">
            <label className={`${BTN} border border-slate-200 dark:border-slate-700`}>
              <FileUp className="w-3.5 h-3.5" />{file ? file.name : 'Photo, PDF ou .txt'}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.txt" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            </label>
            {file && <button type="button" onClick={() => setFile(null)} className="text-xs text-slate-500 underline cursor-pointer">Retirer</button>}
            <button type="button" disabled={busy || (!text.trim() && !file)} onClick={read} className={`${BTN} bg-[#1E40AF] hover:bg-[#1E3A8A] text-white`}>{busy ? 'Lecture...' : 'Lire le document'}</button>
          </div>
          <p className="ork-meta">Les messages sont collés ou importés à la main. La connexion directe à WhatsApp est prévue, elle n’existe pas encore.</p>
        </section>

        <section className="lg:col-span-5 ork-card p-5 space-y-3.5">
          <CardHeader title="Fichier Excel ou CSV" subtitle="Produits, offres fournisseurs ou ventes par semaine. Un fichier incomplet est accepté : les manques sont signalés." />
          <label className={`${BTN} bg-[#5C3A21] hover:bg-[#492D19] text-white`}>
            <FileUp className="w-3.5 h-3.5" />Importer Excel / CSV
            <input type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void run(async () => { setMessage(await onImportExcel(f)); await loadIssues(); });
            }} />
          </label>
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="ork-meta">Connecteurs Sage et Odoo</span><Pill>Prévu</Pill>
          </div>
        </section>
      </div>

      {rows && rows.length > 0 && (
        <section className="ork-card p-5 space-y-3.5">
          <CardHeader title="Vérifiez avant d’enregistrer" subtitle={source === 'gemini' ? 'Lu par Gemini. Contrôlez chaque ligne.' : 'Lu par des règles simples, sans IA (mode hors ligne). Contrôlez chaque ligne.'} aside={<Pill tone="bronze">Rien n’est encore enregistré</Pill>} />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-500 dark:text-slate-400"><tr>{['', 'Texte lu', 'Produit', 'Fournisseur', 'Prix ou stock', 'Délai (j)'].map((h) => <th key={h} className="py-2 pr-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 align-top">
                {rows.map((r, i) => (
                  <tr key={i} className={r.keep ? '' : 'opacity-50'}>
                    <td className="py-3 pr-3"><input type="checkbox" aria-label={`Garder la ligne ${i + 1}`} checked={r.keep} onChange={(e) => edit(i, { keep: e.target.checked })} /></td>
                    <td className="py-3 pr-3 max-w-44">{r.texte_lu}</td>
                    <td className="py-3 pr-3">
                      <select aria-label="Produit" value={r.sku ?? ''} onChange={(e) => edit(i, { sku: e.target.value || null, ancien_prix: null, ancien_delai: null, ancien_stock: null, keep: Boolean(e.target.value) })} className="ork-input px-2 py-1.5 text-xs w-56">
                        <option value="">À choisir</option>
                        {products.map((p) => <option key={p.sku} value={p.sku}>{p.name}</option>)}
                      </select>
                    </td>
                    <td className="py-3 pr-3">
                      {r.type === 'offre' ? <input aria-label="Fournisseur" list="fournisseurs-connus" value={r.fournisseur ?? ''} onChange={(e) => edit(i, { fournisseur: e.target.value, ancien_prix: null, ancien_delai: null })} className="ork-input px-2 py-1.5 text-xs w-48" /> : '—'}
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      {r.type === 'offre' ? (
                        <>
                          <input aria-label="Prix unitaire" type="number" step="0.01" min={0} value={r.prix_unitaire ?? ''} onChange={(e) => edit(i, { prix_unitaire: num(e.target.value) })} className="ork-input px-2 py-1.5 text-xs w-24" /> DH
                          {r.ancien_prix !== null && <div className="ork-meta mt-1">avant : {formatPriceDH(r.ancien_prix)}</div>}
                        </>
                      ) : (
                        <>
                          <input aria-label="Stock compté" type="number" min={0} value={r.quantite ?? ''} onChange={(e) => edit(i, { quantite: num(e.target.value) })} className="ork-input px-2 py-1.5 text-xs w-24" /> en stock
                          {r.ancien_stock !== null && <div className="ork-meta mt-1">avant : {r.ancien_stock}</div>}
                        </>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      {r.type === 'offre' ? (
                        <>
                          <input aria-label="Délai en jours" type="number" min={0} value={r.delai_jours ?? ''} onChange={(e) => edit(i, { delai_jours: num(e.target.value) })} className="ork-input px-2 py-1.5 text-xs w-16" />
                          {r.ancien_delai !== null && <div className="ork-meta mt-1">avant : {r.ancien_delai} j</div>}
                        </>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="fournisseurs-connus">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy || !ready} onClick={save} className={`${BTN} bg-[#1E40AF] hover:bg-[#1E3A8A] text-white`}>Enregistrer {kept.length} ligne(s)</button>
            <button type="button" onClick={() => setRows(null)} className={`${BTN} border border-slate-200 dark:border-slate-700`}>Annuler</button>
          </div>
        </section>
      )}

      <section className="ork-card p-5 space-y-3">
        <CardHeader title="Données à vérifier" subtitle="Valeurs manquantes, illisibles ou en double trouvées pendant les imports." aside={<Pill tone={issues.length ? 'warning' : 'success'}>{issues.length}</Pill>} />
        {issues.length === 0 && <p className="text-xs text-slate-500 dark:text-slate-400">Aucun problème ouvert.</p>}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {issues.map((i) => (
            <IssueRow key={i.id} issue={i} disabled={busy} onResolve={(value) => run(async () => {
              await v2.resolveIssue(i.id, value === undefined || !i.field ? undefined : { field: i.field, value });
              await loadIssues();
              await onChanged();
            })} />
          ))}
        </div>
      </section>
    </div>
  );
};

const IssueRow: React.FC<{ issue: v2.DataIssue; disabled: boolean; onResolve: (value?: number) => Promise<void> }> = ({ issue, disabled, onResolve }) => {
  const [value, setValue] = useState('');
  const fixable = ['current_stock', 'safety_stock', 'avg_weekly_sales'].includes(issue.field ?? '');
  return (
    <div className="py-3 flex flex-wrap items-center gap-3 text-xs">
      <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0" />
      <div className="flex-1 min-w-60">{issue.message}<div className="ork-meta">{issue.source}</div></div>
      {fixable && <input aria-label="Bonne valeur" type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Bonne valeur" className="ork-input w-32 px-2.5 py-1.5 text-xs" />}
      <button type="button" disabled={disabled} onClick={() => onResolve(fixable && value !== '' ? Number(value) : undefined)} className={`${BTN} border border-slate-200 dark:border-slate-700`}>{fixable && value !== '' ? 'Corriger' : 'Vu'}</button>
    </div>
  );
};
