// Request schemas for departments, doctors, patients and appointments.
const { z } = require('zod');
const { password } = require('./userValidators');

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD.')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Enter a valid date.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the time format HH:MM.');
const phone = z.string().trim().regex(/^(0\d{9}|\+94\d{9})$/, 'Enter a valid phone number, e.g. 0771234567.');
const optionalPhone = phone.optional().or(z.literal(''));
const optionalText = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const id = z.coerce.number().int().positive();

const page = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
};

const department = z.object({
  name: z.string({ required_error: 'Name is required.' }).trim().min(2, 'Name is required.').max(80),
  description: optionalText(255),
  isActive: z.boolean().default(true),
});

const doctorBase = {
  departmentId: id,
  fullName: z.string({ required_error: 'Full name is required.' }).trim().min(2, 'Full name is required.').max(100),
  specialisation: z.string({ required_error: 'Specialisation is required.' }).trim().min(2, 'Specialisation is required.').max(100),
  registrationNo: z.string({ required_error: 'Registration number is required.' }).trim().min(2, 'Registration number is required.').max(30),
  phone,
  email: z.string().trim().email('Enter a valid email address.').max(100).optional().or(z.literal('')),
  consultationFee: z.coerce.number({ invalid_type_error: 'Enter the fee.' }).min(0, 'Fee cannot be negative.').max(1000000),
};
const createDoctor = z.object({
  ...doctorBase,
  username: z.string().trim().min(3, 'Username must be at least 3 characters.').max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can use letters, numbers, dot, dash and underscore only.'),
  password,
});
const updateDoctor = z.object(doctorBase);
const schedule = z.object({
  sessions: z.array(z.object({
    dayOfWeek: z.coerce.number().int().min(1).max(7),
    startTime: time,
    endTime: time,
    slotMinutes: z.coerce.number().int().min(5).max(120).default(15),
  })).max(28),
});
const leave = z.object({ leaveDate: date, reason: optionalText(150) });
const doctorQuery = z.object({ ...page, departmentId: id.optional(), activeOnly: z.coerce.boolean().optional() });

const nic = z.string().trim().toUpperCase().regex(/^(\d{9}[VX]|\d{12})$/, 'Enter a valid NIC (9 digits + V/X, or 12 digits).');
const patient = z.object({
  fullName: z.string({ required_error: 'Full name is required.' }).trim().min(2, 'Full name is required.').max(100),
  dateOfBirth: date.refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    const now = new Date();
    return d <= now && now.getUTCFullYear() - d.getUTCFullYear() <= 130;
  }, 'Date of birth cannot be in the future.'),
  gender: z.enum(['Male', 'Female', 'Other'], { errorMap: () => ({ message: 'Gender is required.' }) }),
  nic: nic.optional().or(z.literal('')),
  phone,
  address: optionalText(255),
  emergencyName: optionalText(100),
  emergencyPhone: optionalPhone,
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional().or(z.literal('')),
  allergies: optionalText(255),
  confirmDuplicate: z.boolean().optional(),
});
const patientQuery = z.object({ ...page, includeInactive: z.coerce.boolean().optional() });
const status = z.object({ isActive: z.boolean({ required_error: 'isActive is required.' }) });

const slotsQuery = z.object({ date });
const book = z.object({ patientId: id, doctorId: id, date, slotTime: time });
const walkIn = z.object({ patientId: id, doctorId: id });
const apptStatus = z.object({
  status: z.enum(['CheckedIn', 'InConsultation', 'Completed', 'Cancelled', 'NoShow']),
  reason: optionalText(255),
});
const reschedule = z.object({ date, slotTime: time });
const apptQuery = z.object({
  from: date, to: date.optional(),
  doctorId: id.optional(), departmentId: id.optional(), patientId: id.optional(),
  status: z.enum(['Booked', 'CheckedIn', 'InConsultation', 'Completed', 'Cancelled', 'NoShow']).optional(),
  page: page.page, limit: z.coerce.number().int().min(1).max(500).default(200),
});
const weekQuery = z.object({ from: date, departmentId: id.optional(), doctorId: id.optional() });

module.exports = {
  department, createDoctor, updateDoctor, schedule, leave, doctorQuery,
  patient, patientQuery, status, slotsQuery, book, walkIn, apptStatus, reschedule, apptQuery, weekQuery,
};
