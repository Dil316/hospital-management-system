// Pharmacy: catalogue, stock in batches, dispensing earliest expiry first, adjustments, alerts (PH-01 to PH-10).
const { withTransaction } = require('../config/db');
const repo = require('../repositories/pharmacyRepository');
const auditService = require('./auditService');
const billingService = require('./billingService');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');

const EXPIRY_ALERT_DAYS = 30; // PH-08

async function getMedicine(id) {
  const m = await repo.findMedicine(id);
  if (!m) throw new NotFoundError('Medicine not found.');
  return m;
}

module.exports = {
  list: (filters) => repo.list(filters),

  async get(id) {
    const m = await getMedicine(id);
    m.batches = await repo.batches(id);
    return m;
  },

  async create(req, data) {
    const id = await repo.createMedicine(data);
    await auditService.log(req, { action: 'CREATE', tableName: 'medicines', recordId: id, newValues: data });
    return this.get(id);
  },

  async update(req, id, data) {
    const before = await getMedicine(id);
    await repo.updateMedicine(id, data);
    await auditService.log(req, { action: 'UPDATE', tableName: 'medicines', recordId: id, oldValues: before, newValues: data });
    return this.get(id);
  },

  // PH-02: stock arrives in batches with an expiry date.
  async receive(req, medicineId, batch) {
    await getMedicine(medicineId);
    if (batch.expiryDate <= nowLocal().date) throw new ValidationError('This batch has already expired.', [{ field: 'expiryDate', message: 'Expiry date must be in the future.' }]);
    const id = await repo.addBatch(medicineId, batch, req.user.id);
    await auditService.log(req, { action: 'CREATE', tableName: 'medicine_batches', recordId: id, newValues: { medicine_id: medicineId, ...batch } });
    return this.get(medicineId);
  },

  // PH-09: damaged, returned, expired or corrected stock, always with a reason.
  async adjust(req, batchId, { quantityChange, reason, note }) {
    const medicineId = await withTransaction(async (conn) => {
      const b = await repo.findBatch(batchId, conn);
      if (!b) throw new NotFoundError('Batch not found.');
      const next = b.quantity_on_hand + quantityChange;
      if (next < 0) throw new ValidationError(`Only ${b.quantity_on_hand} units are in this batch.`);
      if (next > b.quantity_received) throw new ValidationError('Stock cannot go above the quantity received.');
      await repo.setOnHand(batchId, next, conn);
      const adjId = await repo.addAdjustment({ batchId, quantityChange, reason, note, userId: req.user.id }, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'medicine_batches', recordId: batchId,
        oldValues: { quantity_on_hand: b.quantity_on_hand }, newValues: { quantity_on_hand: next, reason, note, adjustment_id: adjId } }, conn);
      return b.medicine_id;
    });
    return this.get(medicineId);
  },

  queue: (filters) => repo.prescriptions(filters),

  async prescription(id) {
    const p = await repo.findPrescription(id);
    if (!p) throw new NotFoundError('Prescription not found.');
    p.items = await repo.prescriptionItems(id);
    p.dispensed = await repo.dispensed(id);
    return p;
  },

  // PH-04 to PH-06, PH-10, BR-06, BR-07: take stock from the earliest-expiring batches, add the charge to the bill,
  // and record which batch each unit came from, all in one transaction.
  async dispense(req, id, entries) {
    await withTransaction(async (conn) => {
      const p = await repo.findPrescription(id, conn);
      if (!p) throw new NotFoundError('Prescription not found.');
      if (p.status === 'Dispensed') throw new ConflictError('This prescription is already fully dispensed.');
      const items = await repo.prescriptionItems(id, conn);
      const wanted = entries.filter((e) => e.quantity > 0);
      if (!wanted.length) throw new ValidationError('Enter a quantity to dispense.');

      const dispenseId = await repo.createDispense(id, p.patient_id, req.user.id, conn);
      for (const e of wanted) {
        const item = items.find((i) => i.item_id === e.itemId);
        if (!item) throw new ValidationError('An item does not belong to this prescription.');
        const remaining = item.quantity - item.quantity_dispensed;
        if (e.quantity > remaining) throw new ValidationError(`${item.medicine_name}: only ${remaining} left to dispense.`);

        let need = e.quantity;
        const batches = await repo.usableBatches(item.medicine_id, conn);
        const available = batches.reduce((n, b) => n + b.quantity_on_hand, 0);
        if (available < need) throw new ConflictError(`${item.medicine_name}: only ${available} in stock (expired stock is not counted).`);
        for (const b of batches) {
          if (need === 0) break;
          const take = Math.min(need, b.quantity_on_hand);
          await repo.setOnHand(b.batch_id, b.quantity_on_hand - take, conn);
          const dItemId = await repo.addDispenseItem({ dispenseId, itemId: item.item_id, batchId: b.batch_id, quantity: take, unitPrice: item.unit_price }, conn);
          await billingService.addCharge(conn, {
            patientId: p.patient_id, visitId: p.visit_id, itemType: 'Pharmacy',
            description: `${item.medicine_name}${item.strength ? ` ${item.strength}` : ''}`,
            quantity: take, unitPrice: item.unit_price, sourceTable: 'dispense_items', sourceId: dItemId, userId: req.user.id,
          });
          need -= take;
        }
        await repo.addDispensedQty(item.item_id, e.quantity, conn);
      }
      const after = await repo.prescriptionItems(id, conn);
      const status = after.every((i) => i.quantity_dispensed >= i.quantity) ? 'Dispensed' : 'PartiallyDispensed';
      await repo.setPrescriptionStatus(id, status, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'dispenses', recordId: dispenseId,
        newValues: { prescription_id: id, status, items: wanted } }, conn);
    });
    return this.prescription(id);
  },

  async alerts() {
    const [lowStock, expiring] = await Promise.all([repo.lowStock(), repo.expiring(EXPIRY_ALERT_DAYS)]);
    return { lowStock, expiring, expiryDays: EXPIRY_ALERT_DAYS };
  },
};
