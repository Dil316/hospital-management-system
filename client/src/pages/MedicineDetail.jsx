// S18 Medicine stock: batches in expiry order, receive stock, adjustments (PH-02, PH-08, PH-09).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { pharmacyApi } from '../api/inc4';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { money, todayLocal, addDays } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const EMPTY_BATCH = { batchNo: '', expiryDate: '', quantity: '', unitCost: '', supplier: '' };

export default function MedicineDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [m, setM] = useState(null);
  const [batch, setBatch] = useState(EMPTY_BATCH);
  const [errors, setErrors] = useState({});
  const [adjust, setAdjust] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => pharmacyApi.medicine(id).then(setM).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);
  if (!m) return <p className="text-sm text-slate-500">Loading...</p>;

  const soon = addDays(todayLocal(), 30);
  const receive = async () => {
    setBusy(true); setErrors({});
    try { setM(await pharmacyApi.receive(id, batch)); setBatch(EMPTY_BATCH); toast('Stock received.'); }
    catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const saveAdjust = async () => {
    setBusy(true);
    const change = Number(adjust.quantity) * (adjust.direction === 'remove' ? -1 : 1);
    try { setM(await pharmacyApi.adjust(adjust.batch.batch_id, { quantityChange: change, reason: adjust.reason, note: adjust.note })); setAdjust(null); toast('Stock adjusted.'); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const bf = (k, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[k]} id={`b-${k}`}>
      <input id={`b-${k}`} className="input" type={props.type || 'text'} step="any" min={props.min} value={batch[k]} onChange={(e) => setBatch({ ...batch, [k]: e.target.value })} />
    </FormField>
  );

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={`${m.name} ${m.strength || ''}`} subtitle={`${m.form}${m.generic_name ? ` · ${m.generic_name}` : ''} · LKR ${money(m.unit_price)} each · reorder at ${m.reorder_level}`}>
        <StatusBadge tone={m.on_hand <= m.reorder_level ? 'amber' : 'green'}>{m.on_hand} usable in stock</StatusBadge>
        <Link to="/pharmacy?tab=medicines" className="self-center text-sm text-blue-600 hover:underline">Back</Link>
      </PageHeader>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Batch</th><th className="px-4 py-2 font-medium">Expiry</th>
            <th className="px-4 py-2 text-right font-medium">Received</th><th className="px-4 py-2 text-right font-medium">On hand</th>
            <th className="px-4 py-2 text-right font-medium">Cost</th><th className="px-4 py-2 font-medium">Supplier</th><th /></tr></thead>
          <tbody>
            {m.batches.map((b) => (
              <tr key={b.batch_id} className={`border-t border-slate-100 ${b.quantity_on_hand === 0 ? 'text-slate-400' : ''}`}>
                <td className="px-4 py-2 font-medium">{b.batch_no}</td>
                <td className="px-4 py-2">{b.expiry_date}
                  {b.is_expired ? <span className="ml-2"><StatusBadge tone="red">Expired</StatusBadge></span>
                    : b.expiry_date <= soon && b.quantity_on_hand > 0 ? <span className="ml-2"><StatusBadge tone="amber">Expires soon</StatusBadge></span> : null}</td>
                <td className="px-4 py-2 text-right">{b.quantity_received}</td>
                <td className="px-4 py-2 text-right">{b.quantity_on_hand}</td>
                <td className="px-4 py-2 text-right">{money(b.unit_cost)}</td>
                <td className="px-4 py-2">{b.supplier}<div className="text-xs text-slate-400">{b.received_at} · {b.received_by}</div></td>
                <td className="px-4 py-2 text-right">{user.role === 'Pharmacist' && (
                  <button className="text-blue-600 hover:underline" onClick={() => setAdjust({ batch: b, direction: 'remove', quantity: '', reason: b.is_expired ? 'Expired' : 'Damaged', note: '' })}>Adjust</button>)}</td>
              </tr>
            ))}
            {m.batches.length === 0 && <tr><td colSpan="7" className="empty-cell">No stock received yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {user.role === 'Pharmacist' && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
          <h2 className="mb-3 font-semibold">Receive stock</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {bf('batchNo', 'Batch number', { required: true })}
            {bf('expiryDate', 'Expiry date', { required: true, type: 'date', min: addDays(todayLocal(), 1) })}
            {bf('quantity', 'Quantity', { required: true, type: 'number', min: 1 })}
            {bf('unitCost', 'Unit cost (LKR)', { required: true, type: 'number', min: 0 })}
            {bf('supplier', 'Supplier')}
          </div>
          <Button className="mt-3" onClick={receive} loading={busy} disabled={!batch.batchNo || !batch.expiryDate || !batch.quantity || batch.unitCost === ''}>Receive</Button>
        </section>
      )}

      <Modal open={!!adjust} title={`Adjust batch ${adjust?.batch.batch_no || ''}`} onClose={() => setAdjust(null)}
        footer={<><Button variant="secondary" onClick={() => setAdjust(null)}>Cancel</Button><Button loading={busy} disabled={!Number(adjust?.quantity)} onClick={saveAdjust}>Save adjustment</Button></>}>
        {adjust && (
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Change" id="a-dir"><select id="a-dir" className="input" value={adjust.direction} onChange={(e) => setAdjust({ ...adjust, direction: e.target.value })}>
              <option value="remove">Remove from stock</option><option value="add">Add back to stock</option></select></FormField>
            <FormField label="Quantity" required id="a-q"><input id="a-q" type="number" min="1" className="input" value={adjust.quantity} onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })} /></FormField>
            <FormField label="Reason" required id="a-r"><select id="a-r" className="input" value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}>
              {['Damaged', 'Expired', 'Returned', 'Correction'].map((x) => <option key={x}>{x}</option>)}</select></FormField>
            <FormField label="Note" id="a-n"><input id="a-n" className="input" value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} /></FormField>
            <p className="col-span-2 text-xs text-slate-500">On hand now: {adjust.batch.quantity_on_hand} of {adjust.batch.quantity_received} received.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
