// Patients: registration, duplicates, documents, history (PM-01 to PM-11).
const fs = require('fs');
const path = require('path');
const { withTransaction } = require('../config/db');
const repo = require('../repositories/patientRepository');
const auditService = require('./auditService');
const { AppError, NotFoundError, ConflictError } = require('../utils/errors');
const { nowLocal } = require('../utils/time');
const { uploadDir } = require('../config/env');

const CLINICAL_ROLES = ['Doctor', 'Nurse'];

async function getOrFail(id, conn) {
  const p = await repo.findById(id, conn);
  if (!p) throw new NotFoundError('Patient not found.');
  return p;
}

// PM-03: NIC must be unique; same name + date of birth + phone needs the receptionist to confirm.
async function checkDuplicates(data, excludeId = 0) {
  if (data.nic) {
    const sameNic = await repo.findByNic(data.nic, excludeId);
    if (sameNic) {
      throw new AppError(409, `A patient with this NIC already exists: ${sameNic.patient_code}.`, [
        { field: 'nic', message: 'NIC already registered.', patientId: sameNic.patient_id, patientCode: sameNic.patient_code },
      ]);
    }
  }
  if (!data.confirmDuplicate) {
    const similar = await repo.findSimilar(data.fullName, data.dateOfBirth, data.phone, excludeId);
    if (similar.length) {
      throw new AppError(409, `A patient with the same name, date of birth and phone exists: ${similar[0].patient_code}.`, [
        { field: 'duplicate', message: 'Possible duplicate.', patientId: similar[0].patient_id, patientCode: similar[0].patient_code },
      ]);
    }
  }
}

const nextCode = (last, year) => {
  const n = last ? Number(last.slice(7)) + 1 : 1;
  if (n > 99999) throw new ConflictError('Patient number limit reached for this year.');
  return `P-${year}-${String(n).padStart(5, '0')}`;
};

module.exports = {
  list: (filters) => repo.list(filters),
  get: getOrFail,

  async create(req, data) {
    await checkDuplicates(data);
    const { year } = nowLocal();
    const id = await withTransaction(async (conn) => {
      const code = nextCode(await repo.lastCodeForYear(year, conn), year);
      const newId = await repo.create(code, data, req.user.id, conn);
      const created = await repo.findById(newId, conn);
      await auditService.log(req, { action: 'CREATE', tableName: 'patients', recordId: newId, newValues: created }, conn);
      return newId;
    });
    return getOrFail(id);
  },

  async update(req, id, data) {
    const before = await getOrFail(id);
    await checkDuplicates(data, Number(id));
    await repo.update(id, data);
    const after = await getOrFail(id);
    await auditService.log(req, { action: 'UPDATE', tableName: 'patients', recordId: id, oldValues: before, newValues: after });
    return after;
  },

  // PM-10: deactivate, never delete.
  async setStatus(req, id, isActive) {
    const before = await getOrFail(id);
    await repo.setActive(id, isActive);
    await auditService.log(req, { action: 'UPDATE', tableName: 'patients', recordId: id,
      oldValues: { is_active: before.is_active }, newValues: { is_active: isActive ? 1 : 0 } });
    return getOrFail(id);
  },

  // MR-10: diagnosis and lab detail only for doctors and nurses.
  async history(user, id) {
    await getOrFail(id);
    const rows = await repo.history(id);
    if (CLINICAL_ROLES.includes(user.role)) return rows;
    return rows.map((r) => (['Visit', 'Lab'].includes(r.type) ? { ...r, detail: null } : r));
  },

  documents: async (id) => {
    await getOrFail(id);
    return repo.documents(id);
  },

  // PM-07: file already checked and saved by the upload middleware.
  async addDocument(req, id, file, title, visitId) {
    try {
      await getOrFail(id);
      if (visitId) {
        const [v] = await require('../config/db').query(`SELECT patient_id FROM visits WHERE visit_id = ?`, [visitId]);
        if (!v || v.patient_id !== Number(id)) throw new NotFoundError('Visit not found for this patient.');
      }
    } catch (err) {
      fs.unlink(file.path, () => {});
      throw err;
    }
    const docId = await repo.addDocument({
      patientId: id,
      visitId: visitId || null,
      title: title || file.originalname,
      filePath: path.relative(uploadDir, file.path),
      mimeType: file.mimetype,
      sizeKb: Math.ceil(file.size / 1024),
      uploadedBy: req.user.id,
    });
    await auditService.log(req, { action: 'CREATE', tableName: 'patient_documents', recordId: docId,
      newValues: { patient_id: id, title: title || file.originalname, mime_type: file.mimetype } });
    return docId;
  },

  // PM-08: files are served only through this check, never from a public folder.
  async documentFile(id, documentId) {
    const doc = await repo.findDocument(id, documentId);
    if (!doc) throw new NotFoundError('Document not found.');
    const full = path.resolve(uploadDir, doc.file_path);
    if (!full.startsWith(path.resolve(uploadDir)) || !fs.existsSync(full)) throw new NotFoundError('File not found on the server.');
    return { full, doc };
  },
};
