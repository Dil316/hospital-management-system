const pharmacyService = require('../services/pharmacyService');
const billingService = require('../services/billingService');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const created = (res, data) => res.status(201).json({ success: true, data });
const offset = (q) => (q.page - 1) * q.limit;

const pharmacy = {
  list: async (req, res) => {
    const { rows, total } = await pharmacyService.list({ ...req.query, offset: offset(req.query) });
    ok(res, rows, { meta: { page: req.query.page, limit: req.query.limit, total } });
  },
  get: async (req, res) => ok(res, await pharmacyService.get(req.params.id)),
  create: async (req, res) => created(res, await pharmacyService.create(req, req.body)),
  update: async (req, res) => ok(res, await pharmacyService.update(req, req.params.id, req.body)),
  receive: async (req, res) => created(res, await pharmacyService.receive(req, req.params.id, req.body)),
  adjust: async (req, res) => ok(res, await pharmacyService.adjust(req, req.params.id, req.body)),
  queue: async (req, res) => {
    const { rows, total } = await pharmacyService.queue({ ...req.query, offset: offset(req.query) });
    ok(res, rows, { meta: { page: req.query.page, limit: req.query.limit, total } });
  },
  prescription: async (req, res) => ok(res, await pharmacyService.prescription(req.params.id)),
  dispense: async (req, res) => ok(res, await pharmacyService.dispense(req, req.params.id, req.body.items)),
  alerts: async (req, res) => ok(res, await pharmacyService.alerts()),
};

const bills = {
  list: async (req, res) => {
    const { rows, total, outstanding } = await billingService.list({ ...req.query, offset: offset(req.query) });
    ok(res, rows, { meta: { page: req.query.page, limit: req.query.limit, total, outstanding } });
  },
  get: async (req, res) => ok(res, await billingService.get(req.params.id)),
  addItem: async (req, res) => created(res, await billingService.addItem(req, req.params.id, req.body)),
  discount: async (req, res) => ok(res, await billingService.setDiscount(req, req.params.id, req.body)),
  invoice: async (req, res) => ok(res, await billingService.invoice(req, req.params.id)),
  pay: async (req, res) => created(res, await billingService.pay(req, req.params.id, req.body)),
  cancel: async (req, res) => ok(res, await billingService.cancel(req, req.params.id, req.body.reason)),
  receipt: async (req, res) => ok(res, await billingService.receipt(req.params.id)),
};

module.exports = { pharmacy, bills };
