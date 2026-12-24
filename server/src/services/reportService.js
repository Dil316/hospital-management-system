// Reports (RP-01 to RP-06, RP-09) and the role-based dashboard (DB-01 to DB-07).
// Every report returns the same shape, so one screen can show, print (RP-07) and export (RP-08) any of them:
// { title, period, summary: [{ label, value }], sections: [{ title, columns: [{ key, label, type }], rows }] }
const repo = require('../repositories/reportRepository');
const wardRepo = require('../repositories/wardRepository');
const doctorRepo = require('../repositories/doctorRepository');
const pharmacyService = require('./pharmacyService');
const { ForbiddenError, ValidationError } = require('../utils/errors');
const { nowLocal, addDays } = require('../utils/time');

const EXPIRY_DAYS = 30;
const sum = (rows, key) => rows.reduce((s, r) => s + Number(r[key] || 0), 0);
const col = (key, label, type) => ({ key, label, ...(type ? { type } : {}) });

async function ownDoctorId(user) {
  if (user.role !== 'Doctor') return null;
  const d = await doctorRepo.findByUserId(user.id);
  if (!d) throw new ForbiddenError('No doctor profile is linked to this login.');
  return d.doctor_id;
}

// RP-09: who may see which report.
const REPORTS = {
  patients: {
    title: 'Patient registrations', roles: ['Admin', 'Receptionist', 'Doctor'],
    async run(f) {
      const [byAge, byDate] = await Promise.all([repo.patientsByAge(f.from, f.to, f.gender), repo.patientsByDate(f.from, f.to, f.gender)]);
      return {
        summary: [{ label: 'New patients', value: sum(byAge, 'total') }],
        sections: [
          { title: 'By age group and gender', columns: [col('age_group', 'Age group'), col('male', 'Male', 'int'), col('female', 'Female', 'int'), col('other', 'Other', 'int'), col('total', 'Total', 'int')], rows: byAge },
          { title: 'By date', columns: [col('date', 'Date'), col('registrations', 'Registrations', 'int')], rows: byDate },
        ],
      };
    },
  },
  appointments: {
    title: 'Appointments', roles: ['Admin', 'Receptionist', 'Doctor'],
    async run(f, user) {
      const own = await ownDoctorId(user);
      const [byDoctor, list] = await repo.appointments({ ...f, doctorId: own || f.doctorId });
      return {
        summary: [{ label: 'Appointments', value: sum(byDoctor, 'total') }, { label: 'Completed', value: sum(byDoctor, 'completed') },
          { label: 'Cancelled', value: sum(byDoctor, 'cancelled') }, { label: 'No-show', value: sum(byDoctor, 'no_show') }],
        sections: [
          { title: 'By doctor', columns: [col('doctor', 'Doctor'), col('department', 'Department'), col('total', 'Total', 'int'), col('completed', 'Completed', 'int'),
            col('open', 'Open', 'int'), col('cancelled', 'Cancelled', 'int'), col('no_show', 'No-show', 'int'), col('walk_in', 'Walk-in', 'int')], rows: byDoctor },
          { title: 'Appointment list', columns: [col('date', 'Date'), col('time', 'Time'), col('queue_no', 'No.', 'int'), col('patient_code', 'Patient ID'),
            col('patient', 'Patient'), col('doctor', 'Doctor'), col('status', 'Status')], rows: list },
        ],
      };
    },
  },
  revenue: {
    title: 'Revenue', roles: ['Admin', 'Accountant'],
    async run(f) {
      const [bySource, discounts, byDay] = await Promise.all([repo.revenueBySource(f.from, f.to), repo.discounts(f.from, f.to), repo.collectedByDay(f.from, f.to)]);
      const billed = sum(bySource, 'billed');
      return {
        summary: [{ label: 'Charges billed (LKR)', value: billed, type: 'money' }, { label: 'Discounts (LKR)', value: Number(discounts), type: 'money' },
          { label: 'Net billed (LKR)', value: billed - Number(discounts), type: 'money' }, { label: 'Collected (LKR)', value: sum(byDay, 'total'), type: 'money' }],
        sections: [
          { title: 'Charges by source', columns: [col('source', 'Source'), col('items', 'Items', 'int'), col('billed', 'Billed (LKR)', 'money')], rows: bySource },
          { title: 'Payments collected by day', columns: [col('date', 'Date'), col('cash', 'Cash', 'money'), col('card', 'Card', 'money'),
            col('transfer', 'Bank transfer', 'money'), col('total', 'Total (LKR)', 'money')], rows: byDay },
        ],
      };
    },
  },
  pharmacy: {
    title: 'Pharmacy', roles: ['Admin', 'Pharmacist'],
    async run(f) {
      const [stock, expiring, dispensed] = await Promise.all([repo.stock(), repo.expiringBatches(EXPIRY_DAYS), repo.dispensed(f.from, f.to)]);
      stock.forEach((s) => { s.level = Number(s.on_hand) === 0 ? 'Out of stock' : Number(s.on_hand) <= Number(s.reorder_level) ? 'Low' : 'OK'; });
      return {
        summary: [{ label: 'Medicines low or out', value: stock.filter((s) => s.level !== 'OK').length },
          { label: `Batches expiring within ${EXPIRY_DAYS} days`, value: expiring.length },
          { label: 'Units dispensed', value: sum(dispensed, 'quantity') }, { label: 'Dispensed value (LKR)', value: sum(dispensed, 'value'), type: 'money' }],
        sections: [
          { title: 'Stock levels (today)', columns: [col('name', 'Medicine'), col('strength', 'Strength'), col('form', 'Form'), col('on_hand', 'On hand', 'int'),
            col('reorder_level', 'Reorder level', 'int'), col('level', 'Level')], rows: stock },
          { title: `Expired or expiring within ${EXPIRY_DAYS} days`, columns: [col('name', 'Medicine'), col('batch_no', 'Batch'), col('expiry_date', 'Expiry'),
            col('days_left', 'Days left', 'int'), col('quantity_on_hand', 'Quantity', 'int')], rows: expiring },
          { title: 'Medicines dispensed', columns: [col('name', 'Medicine'), col('strength', 'Strength'), col('quantity', 'Quantity', 'int'), col('value', 'Value (LKR)', 'money')], rows: dispensed },
        ],
      };
    },
  },
  laboratory: {
    title: 'Laboratory', roles: ['Admin', 'LabStaff', 'Doctor'],
    async run(f, user) {
      const own = await ownDoctorId(user);
      const [byTest, byStatus] = await Promise.all([repo.labByTest(f.from, f.to, own), repo.labByStatus(f.from, f.to, own)]);
      const done = byStatus.find((s) => s.status === 'Completed');
      return {
        summary: [{ label: 'Requests', value: sum(byStatus, 'requests') }, { label: 'Tests', value: sum(byTest, 'requested') },
          { label: 'Average turnaround (hours)', value: done ? done.avg_hours : '—' }],
        sections: [
          { title: 'By status', columns: [col('status', 'Status'), col('requests', 'Requests', 'int')], rows: byStatus },
          { title: 'By test', columns: [col('test', 'Test'), col('requested', 'Requested', 'int'), col('completed', 'Completed', 'int'), col('pending', 'Pending', 'int'),
            col('avg_hours', 'Average turnaround (hours)', 'num')], rows: byTest },
        ],
      };
    },
  },
  staff: {
    title: 'Staff attendance and leave', roles: ['Admin'],
    async run(f) {
      const [attendance, leaves] = await Promise.all([repo.attendance(f.from, f.to), repo.leaves(f.from, f.to)]);
      return {
        summary: [{ label: 'Active employees', value: attendance.length }, { label: 'Attendance days', value: sum(attendance, 'days_present') },
          { label: 'Leave requests', value: leaves.length }],
        sections: [
          { title: 'Attendance', columns: [col('employee', 'Employee'), col('designation', 'Designation'), col('department', 'Department'),
            col('days_present', 'Days present', 'int'), col('hours', 'Hours', 'num')], rows: attendance },
          { title: 'Leave', columns: [col('employee', 'Employee'), col('leave_type', 'Type'), col('start_date', 'From'), col('end_date', 'To'),
            col('days', 'Days', 'int'), col('status', 'Status')], rows: leaves },
        ],
      };
    },
  },
};

module.exports = {
  available: (user) => Object.entries(REPORTS).filter(([, r]) => r.roles.includes(user.role)).map(([key, r]) => ({ key, title: r.title })),

  async run(user, type, filters) {
    const r = REPORTS[type];
    if (!r) throw new ValidationError('Unknown report.');
    if (!r.roles.includes(user.role)) throw new ForbiddenError('You do not have access to this report.');
    if (filters.from > filters.to) throw new ValidationError('The start date must be on or before the end date.', [{ field: 'from', message: 'After end date.' }]);
    const out = await r.run(filters, user);
    return { type, title: r.title, period: { from: filters.from, to: filters.to }, ...out };
  },

  // DB-06: each role gets only its widgets.
  async dashboard(user) {
    const role = user.role;
    const has = (...roles) => roles.includes(role);
    const own = await ownDoctorId(user);
    const out = { totalPatients: await repo.totalPatients() };
    if (has('Admin', 'Receptionist', 'Doctor', 'Nurse')) {
      const rows = await repo.appointmentsToday(own);
      out.appointmentsToday = Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
      out.appointmentsToday.total = sum(rows, 'n');
    }
    if (has('Admin', 'Accountant')) {
      out.revenue = await repo.collected();
      out.outstanding = await repo.outstanding();
      // Every one of the 7 days appears, with 0 where nothing was collected.
      const rows = await repo.collectedLast7Days();
      const byDate = Object.fromEntries(rows.map((r) => [r.date, Number(r.total)]));
      const today = nowLocal().date;
      out.revenueLast7Days = [6, 5, 4, 3, 2, 1, 0].map((n) => { const date = addDays(today, -n); return { date, total: byDate[date] || 0 }; });
    }
    if (has('Admin', 'Receptionist')) {
      out.appointmentsByDepartment = (await repo.appointmentsByDepartment()).map((r) => ({ department: r.department, appointments: Number(r.appointments) }));
    }
    if (has('Admin', 'Doctor', 'Nurse', 'LabStaff')) out.pendingLab = await repo.pendingLab(own);
    if (own) out.labResultsReady = await repo.labResultsReady(own); // LB-09
    if (has('Admin', 'Pharmacist')) {
      const a = await pharmacyService.alerts();
      out.pharmacyAlerts = { lowStock: a.lowStock.length, expiring: a.expiring.length, expiryDays: a.expiryDays };
    }
    if (has('Admin', 'Doctor', 'Nurse', 'Receptionist')) out.beds = await wardRepo.wards(false);
    return out;
  },
};
