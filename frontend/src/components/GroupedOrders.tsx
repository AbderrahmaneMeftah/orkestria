import React, { useEffect, useState } from 'react';
import { Copy, MessageCircle, Printer } from 'lucide-react';
import * as v2 from '../api/v2';
import { formatDH, formatPriceDH } from '../utils/orchestrator';
import { CardHeader, Pill } from './ui';

/** After approval: one purchase order per supplier. The manager sends it himself. */
export const GroupedOrders: React.FC<{ workflowId: string; company: string }> = ({ workflowId, company }) => {
  const [orders, setOrders] = useState<v2.GroupedOrder[]>([]);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    v2.getGroupedOrders(workflowId)
      .then((o) => { if (current) setOrders(o); })
      .catch((e) => { if (current) setError(e instanceof Error ? e.message : 'Bons indisponibles.'); });
    return () => { current = false; };
  }, [workflowId]);

  const print = (o: v2.GroupedOrder) => {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) return setError('Le navigateur a bloqué la fenêtre d’impression.');
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    w.document.write(`<!doctype html><html lang="fr"><meta charset="utf-8"><title>${esc(o.reference)}</title>
<style>body{font:14px system-ui;margin:40px;color:#132238}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:8px;border-bottom:1px solid #ccc;text-align:left}td:nth-child(n+3),th:nth-child(n+3){text-align:right}</style>
<h1>Bon de commande ${esc(o.reference)}</h1><p><b>${esc(company)}</b><br>Fournisseur : ${esc(o.fournisseur)}<br>Date : ${new Date().toLocaleDateString('fr-FR')} · Livraison sous ${o.delai_jours} jour(s)</p>
<table><tr><th>Référence</th><th>Produit</th><th>Quantité</th><th>P.U. HT</th><th>Total HT</th></tr>${o.lignes.map((l) => `<tr><td>${esc(l.produit_id)}</td><td>${esc(l.produit)}</td><td>${l.qte}</td><td>${formatPriceDH(l.prix_unitaire)}</td><td>${formatPriceDH(l.total)}</td></tr>`).join('')}</table>
<p>Total HT : <b>${formatPriceDH(o.total)}</b><br>Total TTC (TVA 20 %) : <b>${formatPriceDH(o.total_ttc)}</b></p></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  if (error) return <div role="alert" className="ork-card p-4 text-xs text-[#B91C1C] dark:text-red-300">{error}</div>;
  if (orders.length === 0) return null;
  return (
    <section className="ork-card p-5 space-y-4">
      <CardHeader title="Bons de commande groupés par fournisseur" subtitle="Un seul bon par fournisseur. L’app n’envoie rien : c’est vous qui l’envoyez." aside={<Pill tone="success">{orders.length} bon(s)</Pill>} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {orders.map((o) => (
          <article key={o.reference} className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-semibold text-[#132238] dark:text-white">{o.fournisseur}</h3>
                <div className="ork-meta font-mono">{o.reference} · {o.delai_jours} j</div>
              </div>
              <strong className="tabular-nums whitespace-nowrap">{formatDH(o.total)} HT</strong>
            </div>
            <ul className="space-y-1">
              {o.lignes.map((l) => <li key={l.produit_id} className="flex justify-between gap-3"><span>{l.qte} × {l.produit}</span><span className="tabular-nums whitespace-nowrap">{formatDH(l.total)}</span></li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => print(o)} className={BTN}><Printer className="w-3.5 h-3.5" />Imprimer / PDF</button>
              <a href={`https://wa.me/?text=${encodeURIComponent(o.message)}`} target="_blank" rel="noreferrer" className={BTN}><MessageCircle className="w-3.5 h-3.5" />Ouvrir dans WhatsApp</a>
              <button type="button" onClick={() => navigator.clipboard.writeText(o.message).then(() => setCopied(o.reference), () => setError('Copie impossible.'))} className={BTN}><Copy className="w-3.5 h-3.5" />{copied === o.reference ? 'Copié' : 'Copier'}</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
const BTN = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#1E40AF] transition-colors cursor-pointer';
