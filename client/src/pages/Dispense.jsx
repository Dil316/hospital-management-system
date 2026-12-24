// S17 Dispense a prescription: earliest expiry first, partial dispensing allowed (PH-04 to PH-06).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { pharmacyApi } from '../api/inc4';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { money, RX_STATUS } from '../config/format';
import Button from '../components/Button.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function Dispense() {
  const { id } = useParams();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState(false);

  const apply = (data) => {
    setP(data);
    // Default: everything still owed, limited to usable stock.
    setQty(Object.fromEntries(data.items.map((i) => [i.item_id, Math.max(0, Math.min(i.quantity - i.quantity_dispensed, i.on_hand))])));
  };
  const load = useCallback(() => pharmacyApi.prescription(id).then(apply).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);

  if (!p) return <p className="text-sm text-slate-500">Loading...</p>;
  const total = p.items.reduce((n, i) => n + (Number(qty[i.item_id]) || 0) * i.unit_price, 0);

  const dispense = async () => {
    setBusy(true);
    try {
      const data = await pharmacyApi.dispense(id, p.items.map((i) => ({ itemId: i.item_id, quantity: Number(qty[i.item_id]) || 0 })));
      apply(data);
      toast(data.status === 'Dispensed' ? 'Dispensed. Charges added to the patient\'s bill.' : 'Partly dispensed. The rest stays in the queue.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={`Prescription for ${p.patient_name}`} subtitle={`${p.patient_code} · ${p.doctor_name} · ${p.created_at}`}>
        <StatusBadge tone={RX_STATUS[p.status].tone}>{RX_STATUS[p.status].label}</StatusBadge>
        <Link to="/pharmacy" className="self-center text-sm text-blue-600 hover:underline">Back to queue</Link>
      </PageHeader>
      {p.allergies && <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">Allergy: {p.allergies}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Medicine</th><th className="px-4 py-2 font-medium">Directions</th>
            <th className="px-4 py-2 text-right font-medium">Prescribed</th><th className="px-4 py-2 text-right font-medium">Given</th>
            <th className="px-4 py-2 text-right font-medium">In stock</th><th className="px-4 py-2 font-medium">Give now</th><th className="px-4 py-2 text-right font-medium">Price</th></tr></thead>
          <tbody>
            {p.items.map((i) => {
              const left = i.quantity - i.quantity_dispensed;
              const short = i.on_hand < left;
              return (
                <tr key={i.item_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium">{i.medicine_name} {i.strength}<div className="text-xs font-normal text-slate-500">{i.form}</div></td>
                  <td className="px-4 py-2">{i.dose} · {i.frequency} · {i.duration_days} days</td>
                  <td className="px-4 py-2 text-right">{i.quantity}</td>
                  <td className="px-4 py-2 text-right">{i.quantity_dispensed}</td>
                  <td className={`px-4 py-2 text-right ${short ? 'font-semibold text-amber-800' : ''}`}>{i.on_hand}</td>
                  <td className="px-4 py-2">
                    {left > 0 ? (
                      <input type="number" min="0" max={Math.min(left, i.on_hand)} className="input w-24" value={qty[i.item_id] ?? 0} aria-label={`Give ${i.medicine_name}`}
                        onChange={(e) => setQty({ ...qty, [i.item_id]: e.target.value })} />
                    ) : <StatusBadge tone="green">Done</StatusBadge>}
                    {left > 0 && short && <div className="mt-1 text-xs text-amber-800">Short by {left - i.on_hand}</div>}
                  </td>
                  <td className="px-4 py-2 text-right">{money(i.unit_price)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {p.status !== 'Dispensed' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-600">Stock is taken from the batch that expires first. Charge for this dispense: <b>LKR {money(total)}</b></span>
          <Button onClick={dispense} loading={busy} disabled={total === 0}>Dispense</Button>
        </div>
      )}

      {p.dispensed.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
          <h2 className="mb-2 font-semibold">Dispensed</h2>
          <table className="w-full text-sm">
            <tbody>
              {p.dispensed.map((d) => (
                <tr key={d.dispense_item_id} className="border-t border-slate-100 first:border-0">
                  <td className="py-1.5">{d.dispensed_at}</td><td>{d.medicine_name} {d.strength}</td>
                  <td>batch {d.batch_no} · expires {d.expiry_date}</td><td className="text-right">{d.quantity}</td><td className="pl-4 text-slate-500">{d.dispensed_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
