// Request schemas for consultations and the laboratory.
const { z } = require('zod');

const id = z.coerce.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD.');
const text = (max) => z.string().trim().max(max).optional().or(z.literal(''));
// Empty input means "not measured"; otherwise a number inside a sensible range.
const measure = (min, max, label) =>
  z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number({ invalid_type_error: `${label} must be a number.` }).min(min, `${label} looks wrong.`).max(max, `${label} looks wrong.`).optional());

const openVisit = z.object({ appointmentId: id });
const queueQuery = z.object({ date: date.optional() });
const notes = z.object({ symptoms: text(4000), diagnosis: text(4000), treatmentNotes: text(4000) });
const vitals = z.object({
  bpSystolic: measure(40, 300, 'Systolic BP'),
  bpDiastolic: measure(20, 200, 'Diastolic BP'),
  temperatureC: measure(30, 45, 'Temperature'),
  pulseBpm: measure(20, 250, 'Pulse'),
  weightKg: measure(0.3, 350, 'Weight'),
  heightCm: measure(20, 250, 'Height'),
  notes: text(500),
}).refine((v) => Object.entries(v).some(([k, x]) => k !== 'notes' && x !== undefined) || (v.notes && v.notes.trim()),
  { message: 'Enter at least one measurement or a note.' });
const prescription = z.object({
  items: z.array(z.object({
    medicineId: id,
    dose: z.string().trim().min(1, 'Dose is required.').max(50),
    frequency: z.string().trim().min(1, 'Frequency is required.').max(50),
    durationDays: z.coerce.number().int().min(1, 'Duration must be at least 1 day.').max(365),
    quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(10000),
    instructions: text(255),
  })).min(1, 'Add at least one medicine.').max(20),
});
const labRequest = z.object({ testIds: z.array(id).min(1, 'Choose at least one test.').max(30) });
const amend = z.object({
  field: z.enum(['symptoms', 'diagnosis', 'treatmentNotes']),
  value: z.string().trim().min(1, 'Enter the corrected text.').max(4000),
  reason: z.string().trim().min(3, 'Give a reason for the amendment.').max(255),
});
const medicineQuery = z.object({ search: z.string().trim().max(100).optional() });

const labTest = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(100),
  sampleType: z.string().trim().min(2, 'Sample type is required.').max(50),
  unit: text(20),
  normalMin: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().nullable()),
  normalMax: z.preprocess((v) => (v === '' || v == null ? null : v), z.coerce.number().nullable()),
  price: z.coerce.number({ invalid_type_error: 'Enter the price.' }).min(0).max(1000000),
  isActive: z.boolean().default(true),
}).refine((t) => t.normalMin == null || t.normalMax == null || t.normalMax >= t.normalMin,
  { message: 'Normal maximum must not be below the minimum.', path: ['normalMax'] });
const labQuery = z.object({
  status: z.enum(['Requested', 'SampleCollected', 'InProgress', 'Completed']).optional(),
  from: date.optional(), to: date.optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50),
});
const results = z.object({
  results: z.array(z.object({
    resultId: id,
    value: z.union([z.string().trim().max(50), z.number()]).optional(),
    remarks: text(255),
  })).min(1),
});

module.exports = { openVisit, queueQuery, notes, vitals, prescription, labRequest, amend, medicineQuery, labTest, labQuery, results };
