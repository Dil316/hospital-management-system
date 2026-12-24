// S20 Bill detail and payment (BL-01 to BL-09), as in the HMS-07 wireframe.
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { billsApi } from '../api/inc4';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BILL_STATUS, money, PAY_METHODS } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const MONEY_ROLES = ['Accountant', 'Admin'];

export default function BillDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [b, setB] = useState(null);
  const [pay, setPay] = useState({ amount: '', method: 'Cash', referenceNo: '' });
  const [payErrors, setPayErrors] = useState({});
  const [modal, setModal] = useState(null); // 'item' | 'discount' | 'cancel'
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState('');

  const apply = (data) => { setB(data); setPay((p) => ({ ...p, amount: data.balance > 0 ? String(data.balance) : '' })); };
  const load = useCallback(() => billsApi.get(id).then(apply).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);
  if (!b) return <p className="text-sm text-slate-500">Loading...</p>;

  const canMoney = MONEY_ROLES.includes(user.role);
  const open = b.status !== 'Cancelled';
  const editable = canMoney && open && !b.invoice_no;

  const run = async (key, fn, msg) => {
    setBusy(key);
    try { const r = await fn(); if (msg) toast(msg); return r; } catch (err) { toast(errorMessage(err), 'error'); throw err; } finally { setBusy(''); }
  };
  const record = async () => {
    setPayErrors({});
    try {
      const r = await run('pay', () => billsApi.pay(id, { ...pay, amount: Number(pay.amount) }), 'Payment recorded.');
      apply(r.bill); setPay({ amount: r.bill.balance > 0 ? String(r.bill.balance) : '', method: 'Cash', referenceNo: '' });
      window.open(`/print/receipt/${r.paymentId}`, '_blank');
    } catch (err) { setPayErrors(fieldErrors(err)); }
  };
  const saveModal = async () => {
    try {
      if (modal === 'item') apply(await run('modal', () => billsApi.addItem(id, form), 'Item added.'));
      if (modal === 'discount') apply(await run('modal', () => billsApi.discount(id, { amount: Number(form.amount || 0), reason: form.reason }), 'Discount saved.'));
      if (modal === 'cancel') apply(await run('modal', () => billsApi.cancel(id, form.reason), 'Bill cancelled.'));
      setModal(null);
    } catch { /* message shown */ }
  };
  const invoice = async () => { try { apply(await run('inv', () => billsApi.invoice(id), 'Invoice number given.')); } catch { /* shown */ } };

  const line = (label, value, bold) => (
    <div className={`flex justify-between py-1 ${bold ? 'font-semibold text-slate-900' : 'text-slate-600'}`}><span>{label}</span><span>{value}</span></div>
  );

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={`Bill for ${b.patient_code}`}
        subtitle={`${b.patient_name}${b.visit_date ? ` · visit on ${b.visit_date} · ${b.doctor_name}` : ''}${b.invoice_no ? ` · Invoice ${b.invoice_no}` : ''}`}>
        <span className="self-center"><StatusBadge tone={BILL_STATUS[b.status].tone}>{BILL_STATUS[b.status].label}</StatusBadge></span>
        {b.invoice_no && <a href={`/print/invoice/${b.bill_id}`} target="_blank" rel="noreferrer" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm">Print invoice</a>}
        {canMoney && open && !b.invoice_no && Number(b.subtotal) > 0 && <Button variant="secondary" onClick={invoice} loading={busy === 'inv'}>Generate invoice</Button>}
        {user.role === 'Admin' && open && Number(b.amount_paid) === 0 && <Button variant="danger" onClick={() => { setForm({ reason: '' }); setModal('cancel'); }}>Cancel invoice</Button>}
        <Link to="/billing" className="self-center text-sm text-blue-600 hover:underline">Back</Link>
      </PageHeader>
      {b.status === 'Cancelled' && <div className="rounded-md bg-slate-100 px-4 py-2 text-sm">Cancelled: {b.cancel_reason}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Type</th><th className="px-4 py-2 font-medium">Description</th>
            <th className="px-4 py-2 text-right font-medium">Qty</th><th className="px-4 py-2 text-right font-medium">Unit price</th><th className="px-4 py-2 text-right font-medium">Amount</th></tr></thead>
          <tbody>
            {b.items.map((i) => (
              <tr key={i.bill_item_id} className="border-t border-slate-100">
                <td className="px-4 py-2">{i.item_type}</td><td className="px-4 py-2">{i.description}</td>
                <td className="px-4 py-2 text-right">{i.quantity}</td><td className="px-4 py-2 text-right">{money(i.unit_price)}</td><td className="px-4 py-2 text-right">{money(i.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-4">
          {editable && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { setForm({ description: '', quantity: 1, unitPrice: '' }); setModal('item'); }}>+ Add item</Button>
              <Button variant="secondary" onClick={() => { setForm({ amount: b.discount || '', reason: b.discount_reason || '' }); setModal('discount'); }}>Discount</Button>
            </div>
          )}
          {canMoney && open && b.status !== 'Paid' && (
            <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
              <h2 className="mb-3 font-semibold">Record payment</h2>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Amount (LKR)" required error={payErrors.amount} id="pay-a">
                  <input id="pay-a" type="number" step="0.01" className="input" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></FormField>
                <FormField label="Method" required id="pay-m">
                  <select id="pay-m" className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                    {Object.entries(PAY_METHODS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></FormField>
                {pay.method !== 'Cash' && (
                  <div className="col-span-2"><FormField label="Card approval or transfer reference" required error={payErrors.referenceNo} id="pay-r">
                    <input id="pay-r" className="input" value={pay.referenceNo} onChange={(e) => setPay({ ...pay, referenceNo: e.target.value })} /></FormField></div>
                )}
              </div>
              <Button className="mt-3" onClick={record} loading={busy === 'pay'} disabled={!(Number(pay.amount) > 0)}>Record payment</Button>
              <p className="mt-2 text-xs text-slate-500">A payment above the balance due is rejected. The first payment gives the bill its invoice number.</p>
            </section>
          )}
          {b.payments.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
              <h2 className="mb-2 font-semibold">Payments</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {b.payments.map((p) => (
                  <li key={p.payment_id} className="flex items-center justify-between py-2">
                    <span>{p.paid_at} · {PAY_METHODS[p.method]}{p.reference_no ? ` · ${p.reference_no}` : ''} · {p.received_by}</span>
                    <span className="flex gap-3"><b>{money(p.amount)}</b><a className="text-blue-600 hover:underline" href={`/print/receipt/${p.payment_id}`} target="_blank" rel="noreferrer">Receipt</a></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="h-fit rounded-lg bg-slate-100 p-4 text-sm">
          {line('Subtotal', money(b.subtotal))}
          {line(`Discount${b.discount_reason ? ` (${b.discount_reason})` : ''}`, `− ${money(b.discount)}`)}
          {line('Total (LKR)', money(b.total), true)}
          {line('Paid', money(b.amount_paid))}
          <div className="my-1 border-t border-slate-300" />
          {line('Balance due', money(b.status === 'Cancelled' ? 0 : b.balance), true)}
        </div>
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)}
        title={{ item: 'Add item', discount: 'Discount', cancel: 'Cancel invoice' }[modal] || ''}
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Close</Button>
          <Button variant={modal === 'cancel' ? 'danger' : 'primary'} loading={busy === 'modal'} onClick={saveModal}>Save</Button></>}>
        {modal === 'item' && (
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3"><FormField label="Description" required id="it-d"><input id="it-d" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField></div>
            <FormField label="Quantity" required id="it-q"><input id="it-q" type="number" min="1" className="input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></FormField>
            <div className="col-span-2"><FormField label="Unit price (LKR)" required id="it-p"><input id="it-p" type="number" step="0.01" className="input" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} /></FormField></div>
          </div>
        )}
        {modal === 'discount' && (
          <div className="space-y-3">
            <FormField label="Discount (LKR)" id="ds-a" hint={`Subtotal is LKR ${money(b.subtotal)}. Enter 0 to remove the discount.`}>
              <input id="ds-a" type="number" step="0.01" className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></FormField>
            <FormField label="Reason" required id="ds-r"><input id="ds-r" className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></FormField>
          </div>
        )}
        {modal === 'cancel' && (
          <FormField label="Reason" required id="cx-r" hint="The bill is kept, marked Cancelled, and the reason is recorded in the audit log.">
            <input id="cx-r" className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></FormField>
        )}
      </Modal>
    </div>
  );
}
