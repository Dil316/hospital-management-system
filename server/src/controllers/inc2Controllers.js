// Controllers for departments, doctors, patients and appointments: read request, call service, send response.
const departmentService = require('../services/departmentService');
const doctorService = require('../services/doctorService');
const patientService = require('../services/patientService');
const appointmentService = require('../services/appointmentService');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const paged = (res, { rows, total }, q) => ok(res, rows, { meta: { page: q.page, limit: q.limit, total } });
const offset = (q) => (q.page - 1) * q.limit;

const departments = {
  list: async (req, res) => ok(res, await departmentService.list({ activeOnly: req.query.activeOnly === 'true' })),
  create: async (req, res) => res.status(201).json({ success: true, data: await departmentService.create(req, req.body) }),
  update: async (req, res) => ok(res, await departmentService.update(req, req.params.id, req.body)),
};

const doctors = {
  list: async (req, res) => paged(res, await doctorService.list({ ...req.query, offset: offset(req.query) }), req.query),
  get: async (req, res) => ok(res, await doctorService.get(req.params.id)),
  me: async (req, res) => ok(res, (await doctorService.findByUserId(req.user.id)) || null),
  create: async (req, res) => res.status(201).json({ success: true, data: await doctorService.create(req, req.body) }),
  update: async (req, res) => ok(res, await doctorService.update(req, req.params.id, req.body)),
  setStatus: async (req, res) => ok(res, await doctorService.setStatus(req, req.params.id, req.body.isActive)),
  setSchedule: async (req, res) => ok(res, await doctorService.setSchedule(req, req.params.id, req.body.sessions)),
  addLeave: async (req, res) => res.status(201).json({ success: true, data: await doctorService.addLeave(req, req.params.id, req.body) }),
  deleteLeave: async (req, res) => {
    await doctorService.deleteLeave(req, req.params.id, req.params.leaveId);
    ok(res, null);
  },
  slots: async (req, res) => ok(res, await appointmentService.slots(req.params.id, req.query.date)),
};

const patients = {
  list: async (req, res) => paged(res, await patientService.list({ ...req.query, offset: offset(req.query) }), req.query),
  get: async (req, res) => ok(res, await patientService.get(req.params.id)),
  create: async (req, res) => res.status(201).json({ success: true, data: await patientService.create(req, req.body) }),
  update: async (req, res) => ok(res, await patientService.update(req, req.params.id, req.body)),
  setStatus: async (req, res) => ok(res, await patientService.setStatus(req, req.params.id, req.body.isActive)),
  history: async (req, res) => ok(res, await patientService.history(req.user, req.params.id)),
  documents: async (req, res) => ok(res, await patientService.documents(req.params.id)),
  upload: async (req, res) =>
    res.status(201).json({ success: true, data: { documentId: await patientService.addDocument(req, req.params.id, req.file, req.body.title, Number(req.body.visitId) || null) } }),
  download: async (req, res) => {
    const { full, doc } = await patientService.documentFile(req.params.id, req.params.documentId);
    const ext = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' }[doc.mime_type];
    const name = doc.title.replace(/[^\w .-]/g, '_').slice(0, 80);
    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${name.endsWith(ext) ? name : name + ext}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(full);
  },
};

const appointments = {
  list: async (req, res) => {
    const q = { ...req.query, to: req.query.to || req.query.from };
    paged(res, await appointmentService.list(req.user, { ...q, offset: offset(q) }), q);
  },
  week: async (req, res) => ok(res, await appointmentService.week(req.user, req.query)),
  get: async (req, res) => ok(res, await appointmentService.get(req.user, req.params.id)),
  book: async (req, res) => res.status(201).json({ success: true, data: await appointmentService.book(req, req.body) }),
  walkIn: async (req, res) => res.status(201).json({ success: true, data: await appointmentService.walkIn(req, req.body) }),
  status: async (req, res) => ok(res, await appointmentService.changeStatus(req, req.params.id, req.body.status, req.body.reason)),
  reschedule: async (req, res) => ok(res, await appointmentService.reschedule(req, req.params.id, req.body)),
};

module.exports = { departments, doctors, patients, appointments };
