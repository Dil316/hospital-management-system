const wardService = require('../services/wardService');
const staffService = require('../services/staffService');
const reportService = require('../services/reportService');
const { nowLocal } = require('../utils/time');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const created = (res, data) => res.status(201).json({ success: true, data });
const offset = (q) => (q.page - 1) * q.limit;
const paged = (res, q, { rows, total }) => ok(res, rows, { meta: { page: q.page, limit: q.limit, total } });

const wards = {
  list: async (req, res) => ok(res, await wardService.wards(req.query.includeInactive === 'true')),
  get: async (req, res) => ok(res, await wardService.ward(req.params.id)),
  create: async (req, res) => created(res, await wardService.createWard(req, req.body)),
  update: async (req, res) => ok(res, await wardService.updateWard(req, req.params.id, req.body)),
  addBed: async (req, res) => created(res, await wardService.addBed(req, req.params.id, req.body.bedNo)),
  bedStatus: async (req, res) => ok(res, await wardService.setBedStatus(req, req.params.id, req.body.status)),
  availableBeds: async (req, res) => ok(res, await wardService.availableBeds()),
};

const admissions = {
  list: async (req, res) => paged(res, req.query, await wardService.admissions(req.user, { ...req.query, offset: offset(req.query) })),
  get: async (req, res) => ok(res, await wardService.admission(req.user, req.params.id)),
  admit: async (req, res) => {
    const now = nowLocal();
    created(res, await wardService.admit(req, { ...req.body, admittedAt: req.body.admittedAt || `${now.date} ${now.time}:00` }));
  },
  charges: async (req, res) => ok(res, await wardService.updateCharges(req, req.params.id)),
  discharge: async (req, res) => ok(res, await wardService.discharge(req, req.params.id, req.body)),
};

const staff = {
  list: async (req, res) => paged(res, req.query, await staffService.list({ ...req.query, offset: offset(req.query) })),
  get: async (req, res) => ok(res, await staffService.get(req.params.id)),
  users: async (req, res) => ok(res, await staffService.unlinkedUsers(Number(req.query.employeeId) || 0)),
  create: async (req, res) => created(res, await staffService.create(req, req.body)),
  update: async (req, res) => ok(res, await staffService.update(req, req.params.id, req.body)),
  status: async (req, res) => ok(res, await staffService.setActive(req, req.params.id, req.body.isActive)),
  attendance: async (req, res) => ok(res, await staffService.attendanceDay(req.query.date || nowLocal().date)),
  saveAttendance: async (req, res) => ok(res, await staffService.saveAttendance(req, req.body)),
  leaves: async (req, res) => ok(res, await staffService.leaves(req.query)),
  createLeave: async (req, res) => created(res, await staffService.createLeave(req, req.body)),
  decideLeave: async (req, res) => ok(res, await staffService.decideLeave(req, req.params.id, req.body.status)),
};

const reports = {
  available: async (req, res) => ok(res, reportService.available(req.user)),
  run: async (req, res) => ok(res, await reportService.run(req.user, req.params.type, req.query)),
  dashboard: async (req, res) => ok(res, await reportService.dashboard(req.user)),
};

module.exports = { wards, admissions, staff, reports };
