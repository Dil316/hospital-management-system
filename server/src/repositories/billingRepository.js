// Bills and bill items. Increment 3 only adds charges; invoices and payments come in Increment 4.
const { query } = require('../config/db');

module.exports = {
  // The open bill for a visit or admission: not yet invoiced and not cancelled.
  findOpenBill: async ({ visitId, admissionId }, conn) =>
    (await query(
      `SELECT * FROM bills WHERE ${visitId ? 'visit_id = ?' : 'admission_id = ?'} AND invoice_no IS NULL AND status <> 'Cancelled'
        ORDER BY bill_id DESC LIMIT 1 FOR UPDATE`,
      [visitId || admissionId],
      conn
    ))[0],

  createBill: async ({ patientId, visitId, admissionId }, conn) =>
    (await query(`INSERT INTO bills (patient_id, visit_id, admission_id) VALUES (?, ?, ?)`,
      [patientId, visitId || null, admissionId || null], conn)).insertId,

  addItem: async (i, conn) =>
    (await query(
      `INSERT INTO bill_items (bill_id, item_type, description, quantity, unit_price, source_table, source_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [i.billId, i.itemType, i.description, i.quantity, i.unitPrice, i.sourceTable || null, i.sourceId || null, i.createdBy],
      conn
    )).insertId,

  // Subtotal is always recalculated from the items, never typed in (BL-01).
  recalc: (billId, conn) =>
    query(`UPDATE bills SET subtotal = (SELECT COALESCE(SUM(amount), 0) FROM bill_items WHERE bill_id = ?) WHERE bill_id = ?`,
      [billId, billId], conn),
};

// ---------- Increment 4: bills list, detail, invoice, payments ----------
const BILL_COLUMNS = `b.bill_id, b.invoice_no, b.patient_id, b.visit_id, b.admission_id, b.subtotal, b.discount, b.discount_reason,
  b.total, b.amount_paid, (b.total - b.amount_paid) AS balance, b.status, b.cancel_reason,
  DATE_FORMAT(b.invoiced_at, '%Y-%m-%d %H:%i') AS invoiced_at, DATE_FORMAT(b.created_at, '%Y-%m-%d %H:%i') AS created_at,
  p.patient_code, p.full_name AS patient_name, p.phone AS patient_phone,
  DATE_FORMAT(COALESCE(v.visit_at, ad.admitted_at), '%Y-%m-%d') AS visit_date, d.full_name AS doctor_name`;
const BILL_FROM = `FROM bills b JOIN patients p ON p.patient_id = b.patient_id
  LEFT JOIN visits v ON v.visit_id = b.visit_id LEFT JOIN admissions ad ON ad.admission_id = b.admission_id
  LEFT JOIN doctors d ON d.doctor_id = COALESCE(v.doctor_id, ad.doctor_id)`;

Object.assign(module.exports, {
  list: async ({ status, search, from, to, limit, offset }) => {
    const where = [];
    const params = [];
    if (status === 'Outstanding') where.push(`b.status IN ('Unpaid', 'PartiallyPaid')`);
    else if (status) { where.push('b.status = ?'); params.push(status); }
    if (search) {
      where.push('(p.full_name LIKE ? OR p.patient_code LIKE ? OR b.invoice_no LIKE ? OR p.phone LIKE ?)');
      params.push(...Array(4).fill(`%${search}%`));
    }
    if (from) { where.push('b.created_at >= ?'); params.push(`${from} 00:00:00`); }
    if (to) { where.push('b.created_at <= ?'); params.push(`${to} 23:59:59`); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await query(`SELECT ${BILL_COLUMNS} ${BILL_FROM} ${clause} ORDER BY b.bill_id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params);
    const [{ total, outstanding }] = await query(
      `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN b.status IN ('Unpaid','PartiallyPaid') THEN b.total - b.amount_paid END), 0) AS outstanding
         ${BILL_FROM} ${clause}`, params);
    return { rows, total, outstanding };
  },
  findById: async (id, conn) => (await query(`SELECT ${BILL_COLUMNS} ${BILL_FROM} WHERE b.bill_id = ? ${conn ? 'FOR UPDATE' : ''}`, [id], conn))[0],
  items: (billId) =>
    query(`SELECT bi.bill_item_id, bi.item_type, bi.description, bi.quantity, bi.unit_price, bi.amount,
                  DATE_FORMAT(bi.created_at, '%Y-%m-%d %H:%i') AS created_at, u.full_name AS added_by
             FROM bill_items bi JOIN users u ON u.user_id = bi.created_by WHERE bi.bill_id = ? ORDER BY bi.bill_item_id`, [billId]),
  payments: (billId) =>
    query(`SELECT py.payment_id, py.amount, py.method, py.reference_no, DATE_FORMAT(py.paid_at, '%Y-%m-%d %H:%i') AS paid_at,
                  u.full_name AS received_by
             FROM payments py JOIN users u ON u.user_id = py.received_by WHERE py.bill_id = ? ORDER BY py.payment_id`, [billId]),
  findPayment: async (id) =>
    (await query(`SELECT py.payment_id, py.bill_id, py.amount, py.method, py.reference_no, DATE_FORMAT(py.paid_at, '%Y-%m-%d %H:%i') AS paid_at,
                         u.full_name AS received_by FROM payments py JOIN users u ON u.user_id = py.received_by WHERE py.payment_id = ?`, [id]))[0],

  setDiscount: (id, amount, reason, conn) => query(`UPDATE bills SET discount = ?, discount_reason = ? WHERE bill_id = ?`, [amount, reason || null, id], conn),
  lastInvoiceForYear: async (year, conn) =>
    (await query(`SELECT invoice_no FROM bills WHERE invoice_no LIKE ? ORDER BY invoice_no DESC LIMIT 1 FOR UPDATE`, [`INV-${year}-%`], conn))[0]?.invoice_no,
  setInvoice: (id, no, conn) => query(`UPDATE bills SET invoice_no = ?, invoiced_at = NOW() WHERE bill_id = ?`, [no, id], conn),
  addPayment: async (p, conn) =>
    (await query(`INSERT INTO payments (bill_id, amount, method, reference_no, received_by) VALUES (?, ?, ?, ?, ?)`,
      [p.billId, p.amount, p.method, p.referenceNo || null, p.userId], conn)).insertId,
  setPaid: (id, amountPaid, status, conn) => query(`UPDATE bills SET amount_paid = ?, status = ? WHERE bill_id = ?`, [amountPaid, status, id], conn),
  cancel: (id, reason, conn) => query(`UPDATE bills SET status = 'Cancelled', cancel_reason = ? WHERE bill_id = ?`, [reason, id], conn),
});
