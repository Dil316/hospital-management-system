// Request schemas for wards and admissions, staff, reports.
const { z } = require('zod');

const id = z.coerce.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the time format HH:MM.');
const text = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const page = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const phone = z.string().trim().regex(/^(0\d{9}|\+94\d{9})$/, 'Enter a valid phone number, e.g. 0771234567.');
const nic = z.string().trim().toUpperCase().regex(/^(\d{9}[VX]|\d{12})$/, 'Enter a valid NIC (9 digits + V/X, or 12 digits).');

const ward = z.object({
  name: z.string().trim().min(2, 'Ward name is required.').max(60),
  wardType: z.enum(['General', 'Private', 'ICU', 'Maternity', 'Paediatric'], { errorMap: () => ({ message: 'Choose a ward type.' }) }),
  dailyRate: z.coerce.number({ invalid_type_error: 'Enter the daily bed rate.' }).min(0, 'The rate cannot be negative.').max(1000000),
  isActive: z.boolean().default(true),
});
const bed = z.object({ bedNo: z.string().trim().min(1, 'Bed number is required.').max(10) });
const bedStatus = z.object({ status: z.enum(['Available', 'Maintenance']) });
const admissionQuery = z.object({ ...page, status: z.enum(['Admitted', 'Discharged']).optional(), wardId: id.optional(), search: z.string().trim().max(100).optional() });
const admit = z.object({
  patientId: id, doctorId: id, bedId: id,
  reason: z.string().trim().min(3, 'Enter the reason for admission.').max(255),
  admittedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}[ T]([01]\d|2[0-3]):[0-5]\d$/, 'Enter the date and time.').transform((s) => `${s.replace('T', ' ')}:00`).optional(),
});
const discharge = z.object({
  summary: z.string().trim().min(10, 'Write a discharge summary (at least 10 characters).').max(5000),
  followUp: text(255),
  override: z.boolean().default(false),
});

const employee = z.object({
  fullName: z.string().trim().min(3, 'Full name is required.').max(100),
  nic,
  designation: z.string().trim().min(2, 'Designation is required.').max(60),
  departmentId: id,
  phone,
  email: z.string().trim().email('Enter a valid email.').max(100).optional().or(z.literal('')),
  address: text(255),
  joinedOn: date,
  userId: id.nullable().optional(),
});
const employeeQuery = z.object({ ...page, search: z.string().trim().max(100).optional(), departmentId: id.optional(), includeInactive: z.coerce.boolean().optional() });
const status = z.object({ isActive: z.boolean() });
const attendance = z.object({ employeeId: id, date, timeIn: time.optional().or(z.literal('')), timeOut: time.optional().or(z.literal('')) });
const leave = z.object({
  employeeId: id,
  leaveType: z.enum(['Annual', 'Casual', 'Sick', 'Other'], { errorMap: () => ({ message: 'Choose a leave type.' }) }),
  startDate: date, endDate: date, reason: text(255),
});
const leaveQuery = z.object({ status: z.enum(['Pending', 'Approved', 'Rejected']).optional(), employeeId: id.optional() });
const leaveDecision = z.object({ status: z.enum(['Approved', 'Rejected']) });

const report = z.object({
  from: date, to: date,
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  doctorId: id.optional(), departmentId: id.optional(),
  status: z.enum(['Booked', 'CheckedIn', 'InConsultation', 'Completed', 'Cancelled', 'NoShow']).optional(),
});

module.exports = { ward, bed, bedStatus, admissionQuery, admit, discharge, employee, employeeQuery, status, attendance, leave, leaveQuery, leaveDecision, report, date };
