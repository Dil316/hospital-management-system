// Medicines, stock batches, dispensing and adjustments (PH-01 to PH-10).
const { query } = require('../config/db');

// Usable stock = batches not yet expired (BR-07: expired stock is never dispensed).
const ON_HAND = `(SELECT COALESCE(SUM(b.quantity_on_hand), 0) FROM medicine_batches b
                   WHERE b.medicine_id = m.medicine_id AND b.expiry_date >= CURDATE())`;

module.exports = {
  list: async ({ search, lowOnly, includeInactive, limit, offset }) => {
    const like = `%${search || ''}%`;
    const where = [`(m.name LIKE ? OR m.generic_name LIKE ?)`];
    if (!includeInactive) where.push('m.is_active = 1');
    const having = lowOnly ? 'HAVING on_hand <= m.reorder_level' : '';
    const sql = `SELECT m.medicine_id, m.name, m.generic_name, m.form, m.strength, m.unit_price, m.reorder_level, m.is_active,
                        ${ON_HAND} AS on_hand,
                        (SELECT MIN(b.expiry_date) FROM medicine_batches b WHERE b.medicine_id = m.medicine_id
                           AND b.quantity_on_hand > 0 AND b.expiry_date >= CURDATE()) AS next_expiry
                   FROM medicines m WHERE ${where.join(' AND ')} ${having}`;
    const rows = await query(`${sql} ORDER BY m.name LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, [like, like]);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM (${sql}) x`, [like, like]);
    return { rows, total };
  },

  findMedicine: async (id, conn) =>
    (await query(`SELECT m.*, ${ON_HAND} AS on_hand FROM medicines m WHERE m.medicine_id = ?`, [id], conn))[0],
  createMedicine: async (m) =>
    (await query(`INSERT INTO medicines (name, generic_name, form, strength, unit_price, reorder_level) VALUES (?, ?, ?, ?, ?, ?)`,
      [m.name, m.genericName || null, m.form, m.strength || null, m.unitPrice, m.reorderLevel])).insertId,
  updateMedicine: (id, m) =>
    query(`UPDATE medicines SET name = ?, generic_name = ?, form = ?, strength = ?, unit_price = ?, reorder_level = ?, is_active = ?
            WHERE medicine_id = ?`,
      [m.name, m.genericName || null, m.form, m.strength || null, m.unitPrice, m.reorderLevel, m.isActive, id]),

  batches: (medicineId) =>
    query(`SELECT b.batch_id, b.batch_no, DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date, b.quantity_received,
                  b.quantity_on_hand, b.unit_cost, b.supplier, DATE_FORMAT(b.received_at, '%Y-%m-%d') AS received_at,
                  u.full_name AS received_by, (b.expiry_date < CURDATE()) AS is_expired
             FROM medicine_batches b JOIN users u ON u.user_id = b.received_by
            WHERE b.medicine_id = ? ORDER BY b.expiry_date, b.batch_id`, [medicineId]),
  findBatch: async (id, conn) => (await query(`SELECT * FROM medicine_batches WHERE batch_id = ? FOR UPDATE`, [id], conn))[0],
  addBatch: async (medicineId, b, userId) =>
    (await query(`INSERT INTO medicine_batches (medicine_id, batch_no, expiry_date, quantity_received, quantity_on_hand, unit_cost, supplier, received_by)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [medicineId, b.batchNo, b.expiryDate, b.quantity, b.quantity, b.unitCost, b.supplier || null, userId])).insertId,
  setOnHand: (batchId, qty, conn) => query(`UPDATE medicine_batches SET quantity_on_hand = ? WHERE batch_id = ?`, [qty, batchId], conn),
  addAdjustment: async (a, conn) =>
    (await query(`INSERT INTO stock_adjustments (batch_id, quantity_change, reason, note, adjusted_by) VALUES (?, ?, ?, ?, ?)`,
      [a.batchId, a.quantityChange, a.reason, a.note || null, a.userId], conn)).insertId,

  // Earliest expiry first, locked so two pharmacists never take the same units (BR-07).
  usableBatches: (medicineId, conn) =>
    query(`SELECT batch_id, batch_no, expiry_date, quantity_on_hand FROM medicine_batches
            WHERE medicine_id = ? AND quantity_on_hand > 0 AND expiry_date >= CURDATE()
            ORDER BY expiry_date, batch_id FOR UPDATE`, [medicineId], conn),

  // Prescription queue (PH-03)
  prescriptions: async ({ status, limit, offset }) => {
    const statuses = status ? [status] : ['Pending', 'PartiallyDispensed'];
    const rows = await query(
      `SELECT pr.prescription_id, pr.status, DATE_FORMAT(pr.created_at, '%Y-%m-%d %H:%i') AS created_at, pr.visit_id,
              p.patient_id, p.patient_code, p.full_name AS patient_name, p.allergies, d.full_name AS doctor_name,
              (SELECT COUNT(*) FROM prescription_items i WHERE i.prescription_id = pr.prescription_id) AS item_count
         FROM prescriptions pr JOIN visits v ON v.visit_id = pr.visit_id JOIN patients p ON p.patient_id = v.patient_id
         JOIN doctors d ON d.doctor_id = pr.doctor_id
        WHERE pr.status IN (${statuses.map(() => '?').join(',')})
        ORDER BY pr.created_at ${status === 'Dispensed' ? 'DESC' : ''} LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, statuses);
    const [{ total }] = await query(`SELECT COUNT(*) AS total FROM prescriptions WHERE status IN (${statuses.map(() => '?').join(',')})`, statuses);
    return { rows, total };
  },
  findPrescription: async (id, conn) =>
    (await query(
      `SELECT pr.prescription_id, pr.status, pr.visit_id, DATE_FORMAT(pr.created_at, '%Y-%m-%d %H:%i') AS created_at,
              v.patient_id, p.patient_code, p.full_name AS patient_name, p.allergies, d.full_name AS doctor_name
         FROM prescriptions pr JOIN visits v ON v.visit_id = pr.visit_id JOIN patients p ON p.patient_id = v.patient_id
         JOIN doctors d ON d.doctor_id = pr.doctor_id WHERE pr.prescription_id = ? ${conn ? 'FOR UPDATE' : ''}`, [id], conn))[0],
  prescriptionItems: (id, conn) =>
    query(`SELECT i.item_id, i.medicine_id, m.name AS medicine_name, m.form, m.strength, m.unit_price, i.dose, i.frequency,
                  i.duration_days, i.quantity, i.quantity_dispensed, ${ON_HAND} AS on_hand
             FROM prescription_items i JOIN medicines m ON m.medicine_id = i.medicine_id
            WHERE i.prescription_id = ? ORDER BY i.item_id`, [id], conn),
  dispensed: (id) =>
    query(`SELECT di.dispense_item_id, DATE_FORMAT(d.dispensed_at, '%Y-%m-%d %H:%i') AS dispensed_at, u.full_name AS dispensed_by,
                  m.name AS medicine_name, m.strength, b.batch_no, DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date, di.quantity, di.unit_price
             FROM dispenses d JOIN dispense_items di ON di.dispense_id = d.dispense_id JOIN users u ON u.user_id = d.dispensed_by
             JOIN medicine_batches b ON b.batch_id = di.batch_id JOIN medicines m ON m.medicine_id = b.medicine_id
            WHERE d.prescription_id = ? ORDER BY di.dispense_item_id`, [id]),
  createDispense: async (prescriptionId, patientId, userId, conn) =>
    (await query(`INSERT INTO dispenses (prescription_id, patient_id, dispensed_by) VALUES (?, ?, ?)`, [prescriptionId, patientId, userId], conn)).insertId,
  addDispenseItem: async (d, conn) =>
    (await query(`INSERT INTO dispense_items (dispense_id, prescription_item_id, batch_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)`,
      [d.dispenseId, d.itemId, d.batchId, d.quantity, d.unitPrice], conn)).insertId,
  addDispensedQty: (itemId, qty, conn) =>
    query(`UPDATE prescription_items SET quantity_dispensed = quantity_dispensed + ? WHERE item_id = ?`, [qty, itemId], conn),
  setPrescriptionStatus: (id, status, conn) => query(`UPDATE prescriptions SET status = ? WHERE prescription_id = ?`, [status, id], conn),

  // Alerts (PH-07, PH-08)
  lowStock: () =>
    query(`SELECT m.medicine_id, m.name, m.strength, m.form, m.reorder_level, ${ON_HAND} AS on_hand
             FROM medicines m WHERE m.is_active = 1 HAVING on_hand <= m.reorder_level ORDER BY on_hand`),
  expiring: (days) =>
    query(`SELECT b.batch_id, b.batch_no, DATE_FORMAT(b.expiry_date, '%Y-%m-%d') AS expiry_date, b.quantity_on_hand,
                  m.medicine_id, m.name, m.strength, DATEDIFF(b.expiry_date, CURDATE()) AS days_left
             FROM medicine_batches b JOIN medicines m ON m.medicine_id = b.medicine_id
            WHERE b.quantity_on_hand > 0 AND b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
            ORDER BY b.expiry_date`, [days]),
};
