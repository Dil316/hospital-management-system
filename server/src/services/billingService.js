// Billing (BL-01 to BL-10). Charges arrive automatically from other modules through addCharge;
// the accountant reviews, discounts, invoices and records payments.
const { withTransaction } = require('../config/db');
const repo = require('../repositories/billingRepository');
const auditService = require('./auditService');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');

const round2 = (n) => Math.round(Number(n) * 100) / 100;

// Called by other services inside their own transaction, so the charge and the action succeed or fail together.
// A bill that is already invoiced is closed: later charges open a new bill for the same visit.
async function addCharge(conn, { patientId, visitId, admissionId, itemType, description, quantity = 1, unitPrice, sourceTable, sourceId, userId }) {
  const bill = await repo.findOpenBill({ visitId, admissionId }, conn);
  const billId = bill ? bill.bill_id : await repo.createBill({ patientId, visitId, admissionId }, conn);
  const itemId = await repo.addItem({ billId, itemType, description, quantity, unitPrice, sourceTable, sourceId, createdBy: userId }, conn);
  await repo.recalc(billId, conn);
  return { billId, itemId };
}

async function lockBill(conn, id) {
  const b = await repo.findById(id, conn);
  if (!b) throw new NotFoundError('Bill not found.');
  return b;
}

function editable(b) {
  if (b.status === 'Cancelled') throw new ConflictError('This bill is cancelled.');
  if (b.invoice_no) throw new ConflictError('This bill is already invoiced, so its items and discount can no longer change.');
}

// BL-04, BR-01: INV-YYYY-NNNNN, numbered in order and never reused.
async function ensureInvoice(conn, b, req) {
  if (b.invoice_no) return b.invoice_no;
  const { year } = nowLocal();
  const last = await repo.lastInvoiceForYear(year, conn);
  const no = `INV-${year}-${String(last ? Number(last.slice(9)) + 1 : 1).padStart(5, '0')}`;
  await repo.setInvoice(b.bill_id, no, conn);
  await auditService.log(req, { action: 'UPDATE', tableName: 'bills', recordId: b.bill_id, newValues: { invoice_no: no } }, conn);
  return no;
}

module.exports = {
  addCharge,

  list: (filters) => repo.list(filters),

  async get(id) {
    const b = await repo.findById(id);
    if (!b) throw new NotFoundError('Bill not found.');
    b.items = await repo.items(id);
    b.payments = await repo.payments(id);
    return b;
  },

  // BL-02: manual items such as a procedure fee.
  async addItem(req, id, item) {
    await withTransaction(async (conn) => {
      const b = await lockBill(conn, id);
      editable(b);
      const itemId = await repo.addItem({ billId: id, itemType: 'Other', description: item.description, quantity: item.quantity,
        unitPrice: item.unitPrice, createdBy: req.user.id }, conn);
      await repo.recalc(id, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'bill_items', recordId: itemId, newValues: { bill_id: id, ...item } }, conn);
    });
    return this.get(id);
  },

  // BL-03, BR-11: discount with a reason, never above the subtotal.
  async setDiscount(req, id, { amount, reason }) {
    await withTransaction(async (conn) => {
      const b = await lockBill(conn, id);
      editable(b);
      if (amount > Number(b.subtotal)) throw new ValidationError('The discount cannot be more than the subtotal.', [{ field: 'amount', message: 'Too large.' }]);
      if (amount > 0 && !reason) throw new ValidationError('Give a reason for the discount.', [{ field: 'reason', message: 'Reason is required.' }]);
      await repo.setDiscount(id, amount, amount > 0 ? reason : null, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'bills', recordId: id,
        oldValues: { discount: b.discount, discount_reason: b.discount_reason }, newValues: { discount: amount, discount_reason: reason } }, conn);
    });
    return this.get(id);
  },

  async invoice(req, id) {
    await withTransaction(async (conn) => {
      const b = await lockBill(conn, id);
      if (b.status === 'Cancelled') throw new ConflictError('This bill is cancelled.');
      if (Number(b.subtotal) === 0) throw new ConflictError('There is nothing to invoice yet.');
      await ensureInvoice(conn, b, req);
      if (Number(b.total) === 0 && b.status === 'Unpaid') await repo.setPaid(id, 0, 'Paid', conn); // fully discounted
    });
    return this.get(id);
  },

  // BL-05, BL-06, BR-10: a payment invoices the bill first and can never exceed the balance.
  async pay(req, id, { amount, method, referenceNo }) {
    const paymentId = await withTransaction(async (conn) => {
      const b = await lockBill(conn, id);
      if (b.status === 'Cancelled') throw new ConflictError('This bill is cancelled.');
      if (b.status === 'Paid') throw new ConflictError('This bill is already fully paid.');
      const balance = round2(Number(b.total) - Number(b.amount_paid));
      if (round2(amount) > balance) {
        throw new ValidationError(`The payment is more than the balance due (LKR ${balance.toFixed(2)}).`, [{ field: 'amount', message: 'More than the balance.' }]);
      }
      if (method !== 'Cash' && !referenceNo) {
        throw new ValidationError('Enter the card or transfer reference number.', [{ field: 'referenceNo', message: 'Reference is required.' }]);
      }
      await ensureInvoice(conn, b, req);
      const pid = await repo.addPayment({ billId: id, amount, method, referenceNo, userId: req.user.id }, conn);
      const paid = round2(Number(b.amount_paid) + amount);
      await repo.setPaid(id, paid, paid >= Number(b.total) ? 'Paid' : 'PartiallyPaid', conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'payments', recordId: pid, newValues: { bill_id: id, amount, method } }, conn);
      return pid;
    });
    return { bill: await this.get(id), paymentId };
  },

  // BL-09: Admin only, with a reason; a bill that has payments cannot be cancelled.
  async cancel(req, id, reason) {
    await withTransaction(async (conn) => {
      const b = await lockBill(conn, id);
      if (b.status === 'Cancelled') throw new ConflictError('This bill is already cancelled.');
      if (Number(b.amount_paid) > 0) throw new ConflictError('This bill has payments and cannot be cancelled.');
      await repo.cancel(id, reason, conn);
      await auditService.log(req, { action: 'CANCEL', tableName: 'bills', recordId: id, oldValues: { status: b.status }, newValues: { status: 'Cancelled', reason } }, conn);
    });
    return this.get(id);
  },

  async receipt(paymentId) {
    const p = await repo.findPayment(paymentId);
    if (!p) throw new NotFoundError('Payment not found.');
    return { payment: p, bill: await this.get(p.bill_id) };
  },
};
