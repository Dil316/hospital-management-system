// Small date/time helpers. All dates are Sri Lanka local dates as 'YYYY-MM-DD'; times 'HH:MM'.
const pad = (n) => String(n).padStart(2, '0');

// Today's date and current time in Sri Lanka (UTC+05:30), whatever the server's own zone.
function nowLocal() {
  const d = new Date(Date.now() + 330 * 60000);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    year: d.getUTCFullYear(),
  };
}

// 1 = Monday ... 7 = Sunday, as stored in doctor_schedules.day_of_week
function dayOfWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return d === 0 ? 7 : d;
}

const toMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const fromMinutes = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

module.exports = { nowLocal, dayOfWeek, toMinutes, fromMinutes, hhmm, addDays };
