const visitService = require('../services/visitService');
const labService = require('../services/labService');
const medicineRepo = require('../repositories/medicineRepository');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });

const visits = {
  queue: async (req, res) => ok(res, await visitService.queue(req.user, req.query.date)),
  open: async (req, res) => res.status(201).json({ success: true, data: { visitId: await visitService.open(req, req.body.appointmentId) } }),
  get: async (req, res) => ok(res, await visitService.get(req.user, req.params.id)),
  notes: async (req, res) => ok(res, await visitService.updateNotes(req, req.params.id, req.body)),
  vitals: async (req, res) => res.status(201).json({ success: true, data: await visitService.addVitals(req, req.params.id, req.body) }),
  prescribe: async (req, res) => res.status(201).json({ success: true, data: await visitService.addPrescription(req, req.params.id, req.body.items) }),
  deletePrescription: async (req, res) => ok(res, await visitService.deletePrescription(req, req.params.id, req.params.prescriptionId)),
  lab: async (req, res) => res.status(201).json({ success: true, data: await visitService.requestLab(req, req.params.id, req.body.testIds) }),
  complete: async (req, res) => ok(res, await visitService.complete(req, req.params.id)),
  amend: async (req, res) => ok(res, await visitService.amend(req, req.params.id, req.body)),
};

const lab = {
  tests: async (req, res) => ok(res, await labService.tests(req.query.all === 'true' && req.user.role === 'Admin')),
  createTest: async (req, res) => res.status(201).json({ success: true, data: await labService.createTest(req, req.body) }),
  updateTest: async (req, res) => ok(res, await labService.updateTest(req, req.params.id, req.body)),
  list: async (req, res) => {
    const q = req.query;
    const { rows, total } = await labService.list(req.user, { ...q, offset: (q.page - 1) * q.limit });
    ok(res, rows, { meta: { page: q.page, limit: q.limit, total } });
  },
  get: async (req, res) => ok(res, await labService.get(req.user, req.params.id)),
  collect: async (req, res) => ok(res, await labService.collect(req, req.params.id)),
  results: async (req, res) => ok(res, await labService.enterResults(req, req.params.id, req.body.results)),
};

const medicines = {
  search: async (req, res) => ok(res, await medicineRepo.search(req.query.search)),
};

module.exports = { visits, lab, medicines };
