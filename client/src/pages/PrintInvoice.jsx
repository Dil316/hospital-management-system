// BL-04: A4 invoice.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { billsApi } from '../api/inc4';
import { errorMessage } from '../api/client';
import { money, PAY_METHODS } from '../config/format';
import PrintLayout from '../components/PrintLayout.jsx';

export default function PrintInvoice() {
  const { id } = useParams();
  const [b, setB] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { billsApi.get(id).then(setB).catch((e) => setError(errorMessage(e))); }, [id]);

  return (
    <PrintLayout title="Invoice" ready={!!b?.invoice_no}>
      {error && <p className="text-red-700">{error}</p>}
      {b && (
        <>
          {b.status === 'Cancelled' && <p className="mb-3 text-center text-lg font-bold text-red-700">CANCELLED</p>}
          <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1">
            <div><span className="text-slate-500">Invoice no.: </span><b>{b.invoice_no || 'not invoiced'}</b></div>
            <div><span className="text-slate-500">Date: </span>{b.invoiced_at}</div>
            <div><span className="text-slate-500">Patient: </span>{b.patient_name}</div>
            <div><span className="text-slate-500">Patient ID: </span>{b.patient_code}</div>
            {b.doctor_name && <div className="col-span-2"><span className="text-slate-500">Visit: </span>{b.visit_date} · {b.doctor_name}</div>}
          </div>
          <table className="w-full border-collapse text-sm">
            <thead><tr className="border-y border-slate-800 text-left"><th className="py-1.5">Description</th><th>Type</th><th className="text-right">Qty</th><th className="text-right">Unit price</th><th className="text-right">Amount</th></tr></thead>
            <tbody>{b.items.map((i) => (
              <tr key={i.bill_item_id} className="border-b border-slate-200"><td className="py-1.5">{i.description}</td><td>{i.item_type}</td>
                <td className="text-right">{i.quantity}</td><td className="text-right">{money(i.unit_price)}</td><td className="text-right">{money(i.amount)}</td></tr>))}</tbody>
          </table>
          <div className="ml-auto mt-3 w-72 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{money(b.subtotal)}</span></div>
            {Number(b.discount) > 0 && <div className="flex justify-between"><span>Discount ({b.discount_reason})</span><span>− {money(b.discount)}</span></div>}
            <div className="flex justify-between border-t border-slate-800 font-bold"><span>Total (LKR)</span><span>{money(b.total)}</span></div>
            <div className="flex justify-between"><span>Paid</span><span>{money(b.amount_paid)}</span></div>
            <div className="flex justify-between font-bold"><span>Balance due</span><span>{money(b.status === 'Cancelled' ? 0 : b.balance)}</span></div>
          </div>
          {b.payments.length > 0 && (
            <div className="mt-6 text-xs text-slate-600">Payments: {b.payments.map((p) => `${p.paid_at} ${PAY_METHODS[p.method]} ${money(p.amount)}`).join(' · ')}</div>
          )}
        </>
      )}
    </PrintLayout>
  );
}
