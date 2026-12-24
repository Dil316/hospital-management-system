// Request schemas for pharmacy and billing.
const { z } = require('zod');

const id = z.coerce.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date format YYYY-MM-DD.');
const text = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const money = (label) => z.coerce.number({ invalid_type_error: `Enter the ${label}.` }).min(0, `The ${label} cannot be negative.`).max(10000000)
  .refine((n) => Math.round(n * 100) === n * 100 || Math.abs(Math.round(n * 100) - n * 100) < 1e-6, `Use at most 2 decimals for the ${label}.`);
const page = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };

const medicine = z.object({
  name: z.string().trim().min(2, 'Name is required.').max(100),
  genericName: text(100),
  form: z.enum(['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Drops', 'Other'], { errorMap: () => ({ message: 'Choose a form.' }) }),
  strength: text(30),
  unitPrice: money('unit price'),
  reorderLevel: z.coerce.number().int().min(0).max(1000000),
  isActive: z.boolean().default(true),
});
const medicineQuery = z.object({ ...page, search: z.string().trim().max(100).optional(),
  lowOnly: z.coerce.boolean().optional(), includeInactive: z.coerce.boolean().optional() });
const batch = z.object({
  batchNo: z.string().trim().min(1, 'Batch number is required.').max(30),
  expiryDate: date,
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1.').max(1000000),
  unitCost: money('unit cost'),
  supplier: text(100),
});
const adjustment = z.object({
  quantityChange: z.coerce.number().int().refine((n) => n !== 0, 'Enter a quantity other than 0.'),
  reason: z.enum(['Damaged', 'Returned', 'Expired', 'Correction']),
  note: text(255),
});
const prescriptionQuery = z.object({ ...page, status: z.enum(['Pending', 'PartiallyDispensed', 'Dispensed']).optional() });
const dispense = z.object({
  items: z.array(z.object({ itemId: id, quantity: z.coerce.number().int().min(0).max(100000) })).min(1),
});

const billQuery = z.object({ ...page, status: z.enum(['Unpaid', 'PartiallyPaid', 'Paid', 'Cancelled', 'Outstanding']).optional(),
  search: z.string().trim().max(100).optional(), from: date.optional(), to: date.optional() });
const billItem = z.object({
  description: z.string().trim().min(2, 'Description is required.').max(150),
  quantity: z.coerce.number().int().min(1).max(10000).default(1),
  unitPrice: money('price').refine((n) => n > 0, 'Enter a price above 0.'),
});
const discount = z.object({ amount: money('discount'), reason: text(255) });
const payment = z.object({
  amount: money('amount').refine((n) => n > 0, 'Enter an amount above 0.'),
  method: z.enum(['Cash', 'Card', 'BankTransfer'], { errorMap: () => ({ message: 'Choose a payment method.' }) }),
  referenceNo: text(50),
});
const cancel = z.object({ reason: z.string().trim().min(3, 'Give a reason for cancelling.').max(255) });

module.exports = { medicine, medicineQuery, batch, adjustment, prescriptionQuery, dispense, billQuery, billItem, discount, payment, cancel };
