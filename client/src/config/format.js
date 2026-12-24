// Shared labels and colours for statuses and dates.
export const APPT_STATUS = {
  Booked: { label: 'Booked', tone: 'grey' },
  CheckedIn: { label: 'Checked-in', tone: 'blue' },
  InConsultation: { label: 'In consultation', tone: 'blue' },
  Completed: { label: 'Completed', tone: 'green' },
  Cancelled: { label: 'Cancelled', tone: 'red' },
  NoShow: { label: 'No-show', tone: 'amber' },
};

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Today's date in Sri Lanka as YYYY-MM-DD.
export function todayLocal() {
  const d = new Date(Date.now() + 330 * 60000);
  return d.toISOString().slice(0, 10);
}
export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function dayName(dateStr) {
  const i = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  return DAYS[(i + 6) % 7];
}
export function shortDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
export function ageFrom(dob) {
  if (!dob) return '';
  const b = new Date(`${dob}T00:00:00Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) age -= 1;
  return age;
}
export const money = (n) => Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const LAB_STATUS = {
  Requested: { label: 'Requested', tone: 'grey' },
  SampleCollected: { label: 'Sample collected', tone: 'blue' },
  InProgress: { label: 'In progress', tone: 'amber' },
  Completed: { label: 'Completed', tone: 'green' },
};

export const normalRange = (t) =>
  t.normal_min != null && t.normal_max != null ? `${t.normal_min} - ${t.normal_max}`
    : t.normal_max != null ? `below ${t.normal_max}` : t.normal_min != null ? `above ${t.normal_min}` : '';

export const BILL_STATUS = {
  Unpaid: { label: 'Unpaid', tone: 'red' },
  PartiallyPaid: { label: 'Partially paid', tone: 'amber' },
  Paid: { label: 'Paid', tone: 'green' },
  Cancelled: { label: 'Cancelled', tone: 'grey' },
};

export const RX_STATUS = {
  Pending: { label: 'Pending', tone: 'grey' },
  PartiallyDispensed: { label: 'Partly dispensed', tone: 'amber' },
  Dispensed: { label: 'Dispensed', tone: 'green' },
};

export const PAY_METHODS = { Cash: 'Cash', Card: 'Card', BankTransfer: 'Bank transfer' };
