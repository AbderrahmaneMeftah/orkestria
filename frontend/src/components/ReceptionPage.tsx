import React, { useCallback, useEffect, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import * as v2 from '../api/v2';
import { CardHeader, Pill } from './ui';

/** The warehouse worker enters what really arrived: the stock and the real delays come from here. */
export const ReceptionPage: React.FC<{ onChanged: () => Promise<void> }> = ({ onChanged }) => {
  const [rows, setRows] = useState<v2.ReceptionRow[] | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await v2.getReceptions());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible.');
    }
  }, []);
  useEffect(() => void load(), [load]);

  const save = async (row: v2.ReceptionRow, qty: number, days: number, note: string) => {
    setError('');
    try {
      const r = await v2.receive(row.order_id, { received_qty: qty, actual_days: days, note });
      setMessage(
        `${row.product_name} : ${qty} reçus, stock maintenant ${r.current_stock}.` +
          (r.missing ? ` Il manque ${r.missing} unités par rapport à la commande.` : '') +
          (r.late_days ? ` Livré avec ${r.late_days} jour(s) de retard.` : '')
      );
      await load();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enregistrement impossible.');
    }
  };

  const waiting = rows?.filter((r) => !r.received) ?? [];
  const done = rows?.filter((r) => r.received) ?? [];

  return (
    <div className="space-y-5">
      {message && <div role="status" className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#15803D] dark:text-emerald-300 px-4 py-3 text-xs">{message}</div>}
      {error && <div role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 px-4 py-3 text-xs">{error}</div>}

      <section className="ork-card p-5 space-y-3">
        <CardHeader title="Livraisons attendues" subtitle="Corrigez la quantité et le délai si la livraison est différente de la commande." aside={<Pill tone="warning">{waiting.length} en attente</Pill>} />
        {rows && waiting.length === 0 && <p className="text-xs text-slate-500 dark:text-slate-400 py-4">Aucune livraison attendue. Les commandes approuvées par le gérant arrivent ici.</p>}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {waiting.map((r) => <WaitingRow key={r.order_id} row={r} onSave={save} />)}
        </div>
      </section>

      {done.length > 0 && (
        <section className="ork-card p-5 space-y-3">
          <CardHeader title="Livraisons reçues" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-500 dark:text-slate-400">
                <tr>{['Produit', 'Fournisseur', 'Commandé', 'Reçu', 'Délai promis', 'Délai réel', 'Magasinier'].map((h) => <th key={h} className="py-2 pr-4 font-semibold whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {done.map((r) => (
                  <tr key={r.order_id} className="tabular-nums">
                    <td className="py-2.5 pr-4 font-medium text-[#132238] dark:text-white">{r.product_name}{r.note && <div className="ork-meta">{r.note}</div>}</td>
                    <td className="py-2.5 pr-4">{r.supplier_name}</td>
                    <td className="py-2.5 pr-4">{r.ordered_qty}</td>
                    <td className="py-2.5 pr-4">{r.received_qty !== r.ordered_qty ? <Pill tone="warning">{r.received_qty}</Pill> : r.received_qty}</td>
                    <td className="py-2.5 pr-4">{r.promised_days} j</td>
                    <td className="py-2.5 pr-4">{(r.actual_days ?? 0) > r.promised_days ? <Pill tone="danger">{r.actual_days} j</Pill> : `${r.actual_days} j`}</td>
                    <td className="py-2.5 pr-4">{r.received_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

const WaitingRow: React.FC<{
  row: v2.ReceptionRow; onSave: (r: v2.ReceptionRow, qty: number, days: number, note: string) => Promise<void>;
}> = ({ row, onSave }) => {
  const [qty, setQty] = useState(row.ordered_qty);
  const [days, setDays] = useState(row.promised_days);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="py-3.5 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void onSave(row, qty, days, note).finally(() => setBusy(false));
      }}
    >
      <div className="flex-1 min-w-56">
        <div className="text-[13px] font-semibold text-[#132238] dark:text-white">{row.product_name}</div>
        <div className="ork-meta mt-0.5">{row.supplier_name} · commandé {row.ordered_qty} · promis en {row.promised_days} j · stock actuel {row.current_stock}</div>
      </div>
      <label className="ork-label">Reçu
        <input type="number" min={0} required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="ork-input block mt-1 w-24 px-2.5 py-1.5 text-xs" />
      </label>
      <label className="ork-label">Délai réel (j)
        <input type="number" min={0} required value={days} onChange={(e) => setDays(Number(e.target.value))} className="ork-input block mt-1 w-24 px-2.5 py-1.5 text-xs" />
      </label>
      <label className="ork-label">Remarque
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : 10 bidons cassés" className="ork-input block mt-1 w-48 px-2.5 py-1.5 text-xs" />
      </label>
      <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-medium cursor-pointer disabled:opacity-50">
        <PackageCheck className="w-3.5 h-3.5" />Enregistrer
      </button>
    </form>
  );
};
