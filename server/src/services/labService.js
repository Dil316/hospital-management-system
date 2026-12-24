// Laboratory: test catalogue, requests, samples, results (LB-01 to LB-10).
const { withTransaction } = require('../config/db');
const repo = require('../repositories/labRepository');
const doctorRepo = require('../repositories/doctorRepository');
const auditService = require('./auditService');
const billingService = require('./billingService');
const { NotFoundError, ConflictError, ForbiddenError, ValidationError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');

async function ownDoctorId(user) {
  if (user.role !== 'Doctor') return null;
  const d = await doctorRepo.findByUserId(user.id);
  if (!d) throw new ForbiddenError('No doctor profile is linked to this login.');
  return d.doctor_id;
}

async function getOrFail(id, conn) {
  const r = await repo.findRequest(id, conn);
  if (!r) throw new NotFoundError('Lab request not found.');
  return r;
}

// LB-06: numeric results outside the normal range are flagged.
function isAbnormal(value, test) {
  const n = Number(value);
  if (value === '' || value == null || Number.isNaN(n)) return null;
  if (test.normal_min != null && n < Number(test.normal_min)) return 1;
  if (test.normal_max != null && n > Number(test.normal_max)) return 1;
  return test.normal_min == null && test.normal_max == null ? null : 0;
}

module.exports = {
  tests: (includeInactive) => repo.tests(includeInactive),

  async createTest(req, data) {
    const id = await repo.createTest(data);
    await auditService.log(req, { action: 'CREATE', tableName: 'lab_tests', recordId: id, newValues: data });
    return repo.findTest(id);
  },

  async updateTest(req, id, data) {
    const before = await repo.findTest(id);
    if (!before) throw new NotFoundError('Test not found.');
    await repo.updateTest(id, data);
    await auditService.log(req, { action: 'UPDATE', tableName: 'lab_tests', recordId: id, oldValues: before, newValues: data });
    return repo.findTest(id);
  },

  // LB-01 + LB-10: one request with several tests; each test is charged on the visit's bill.
  async createRequest(req, conn, visit, testIds) {
    const unique = [...new Set(testIds)];
    const tests = await repo.testsByIds(unique, conn);
    if (tests.length !== unique.length) throw new ValidationError('One of the chosen tests is not available.');
    const requestId = await repo.createRequest({ visitId: visit.visit_id, patientId: visit.patient_id, doctorId: visit.doctor_id }, conn);
    for (const t of tests) {
      const resultId = await repo.addResultRow(requestId, t, conn);
      await billingService.addCharge(conn, {
        patientId: visit.patient_id, visitId: visit.visit_id, itemType: 'Laboratory', description: t.name,
        unitPrice: t.price, sourceTable: 'lab_results', sourceId: resultId, userId: req.user.id,
      });
    }
    await auditService.log(req, { action: 'CREATE', tableName: 'lab_requests', recordId: requestId,
      newValues: { visit_id: visit.visit_id, tests: tests.map((t) => t.name) } }, conn);
    return requestId;
  },

  async list(user, filters) {
    const own = await ownDoctorId(user);
    return repo.list({ ...filters, doctorId: own || filters.doctorId });
  },

  async get(user, id) {
    const r = await getOrFail(id);
    r.results = await repo.results(id);
    return r;
  },

  forVisit: async (visitId) => {
    const { rows } = await repo.list({ visitId, limit: 50, offset: 0 });
    for (const r of rows) r.results = await repo.results(r.request_id);
    return rows;
  },

  // LB-04: sample ID given at collection.
  async collect(req, id) {
    await withTransaction(async (conn) => {
      const r = await getOrFail(id, conn);
      if (r.status !== 'Requested') throw new ConflictError(`This request is already ${r.status}.`);
      const prefix = `S-${nowLocal().date.replace(/-/g, '')}-`;
      const last = await repo.lastSampleCodeForDay(prefix, conn);
      const code = `${prefix}${String(last ? Number(last.slice(prefix.length)) + 1 : 1).padStart(3, '0')}`;
      await repo.collect(id, code, req.user.id, conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'lab_requests', recordId: id,
        oldValues: { status: r.status }, newValues: { status: 'SampleCollected', sample_code: code } }, conn);
    });
    return this.get(req.user, id);
  },

  // LB-05 to LB-07: results can be saved in parts; when every test has a value the request is Completed and locked.
  async enterResults(req, id, entries) {
    await withTransaction(async (conn) => {
      const r = await getOrFail(id, conn);
      if (r.status === 'Requested') throw new ConflictError('Collect the sample before entering results.');
      if (r.status === 'Completed') throw new ConflictError('Results are completed and can no longer be changed.');
      const rows = await repo.results(id, conn);
      for (const e of entries) {
        const row = rows.find((x) => x.result_id === e.resultId);
        if (!row) throw new ValidationError('A result does not belong to this request.');
        if (e.value === '' || e.value == null) continue;
        await repo.setResult(e.resultId, { value: String(e.value), remarks: e.remarks, isAbnormal: isAbnormal(e.value, row) }, req.user.id, conn);
      }
      const after = await repo.results(id, conn);
      const done = after.every((x) => x.result_value !== null && x.result_value !== '');
      await repo.setStatus(id, done ? 'Completed' : 'InProgress', conn);
      await auditService.log(req, { action: 'UPDATE', tableName: 'lab_results', recordId: id,
        newValues: { status: done ? 'Completed' : 'InProgress', results: entries.filter((e) => e.value !== '' && e.value != null) } }, conn);
    });
    return this.get(req.user, id);
  },

  isAbnormal,
};
