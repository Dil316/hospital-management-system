// BL-08: 80 mm payment receipt.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { billsApi } from '../api/inc4';
import { errorMessage } from '../api/client';
import { HOSPITAL } from '../config/hospital';
import { money, PAY_METHODS } from '../config/format';

export default function PrintReceipt() {
  const { id } = useParams();
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { billsApi.receipt(id).then(setR).catch((e) => setError(errorMessage(e))); document.title = 'Receipt'; }, [id]);

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <style>{'@media print { @page { size: 80mm auto; margin: 4mm; } }'}</style>
      <div className="mx-auto mb-3 flex w-[80mm] justify-end gap-2 print:hidden">
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm" onClick={() => window.close()}>Close</button>
        <button className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white disabled:bg-blue-300" disabled={!r} onClick={() => window.print()}>Print</button>
      </div>
      <div className="mx-auto w-[80mm] bg-white p-4 font-mono text-xs text-slate-900 shadow print:p-0 print:shadow-none">
        {error && <p>{error}</p>}
        {r && (
          <>
            <div className="text-center"><div className="text-sm font-bold">{HOSPITAL.name}</div><div>{HOSPITAL.address}</div><div>Tel {HOSPITAL.phone}</div>
              <div className="mt-2 font-bold">PAYMENT RECEIPT</div></div>
            <div className="my-2 border-t border-dashed border-slate-500" />
            <div>Receipt no: R-{String(r.payment.payment_id).padStart(6, '0')}</div>
            <div>Invoice: {r.bill.invoice_no}</div>
            <div>Date: {r.payment.paid_at}</div>
            <div>Patient: {r.bill.patient_name} ({r.bill.patient_code})</div>
            <div className="my-2 border-t border-dashed border-slate-500" />
            {r.bill.items.map((i) => (
              <div key={i.bill_item_id} className="flex justify-between gap-2"><span className="truncate">{i.quantity} x {i.description}</span><span>{money(i.amount)}</span></div>
            ))}
            <div className="my-2 border-t border-dashed border-slate-500" />
            {Number(r.bill.discount) > 0 && <div className="flex justify-between"><span>Discount</span><span>-{money(r.bill.discount)}</span></div>}
            <div className="flex justify-between font-bold"><span>TOTAL</span><span>{money(r.bill.total)}</span></div>
            <div className="flex justify-between font-bold"><span>PAID NOW ({PAY_METHODS[r.payment.method]})</span><span>{money(r.payment.amount)}</span></div>
            {r.payment.reference_no && <div>Ref: {r.payment.reference_no}</div>}
            <div className="flex justify-between"><span>Total paid</span><span>{money(r.bill.amount_paid)}</span></div>
            <div className="flex justify-between"><span>Balance</span><span>{money(r.bill.balance)}</span></div>
            <div className="my-2 border-t border-dashed border-slate-500" />
            <div>Received by: {r.payment.received_by}</div>
            <div className="mt-2 text-center">Thank you. Get well soon.</div>
          </>
        )}
      </div>
    </div>
  );
}
