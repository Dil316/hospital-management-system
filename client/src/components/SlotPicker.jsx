// Day strip + slot grid used for booking and rescheduling (HMS-07 section 6).
import { useEffect, useState } from 'react';
import { doctorsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { addDays, dayName, shortDate, todayLocal } from '../config/format';

export default function SlotPicker({ doctorId, date, onDate, slot, onSlot, refreshKey }) {
  const today = todayLocal();
  const [start, setStart] = useState(today);
  const [day, setDay] = useState(null);
  const [error, setError] = useState('');
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  useEffect(() => {
    if (!doctorId || !date) return;
    setDay(null);
    setError('');
    doctorsApi.slots(doctorId, date).then(setDay).catch((err) => setError(errorMessage(err)));
  }, [doctorId, date, refreshKey]);

  if (!doctorId) return <p className="text-sm text-slate-500">Choose a doctor to see free times.</p>;

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 flex items-center justify-between text-sm text-slate-700">
          <span>Date</span>
          <span className="space-x-2">
            <button type="button" className="text-blue-600 disabled:text-slate-300" disabled={start <= today}
              onClick={() => setStart(addDays(start, -7))}>Previous week</button>
            <button type="button" className="text-blue-600" onClick={() => setStart(addDays(start, 7))}>Next week</button>
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {days.map((d) => (
            <button key={d} type="button" onClick={() => { onDate(d); onSlot(''); }}
              className={`rounded-md border px-1 py-2 text-center text-sm ${d === date ? 'border-blue-600 bg-blue-50 font-semibold' : 'border-slate-300 bg-white hover:border-blue-600'}`}>
              <div>{dayName(d)}</div>
              <div className="text-xs text-slate-500">{shortDate(d)}</div>
            </button>
          ))}
        </div>
      </div>
      {date && (
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-slate-700">Free times · {dayName(date)} {shortDate(date)}</span>
            <span className="text-xs text-slate-500">grey = booked or passed, blue = selected</span>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          {!day && !error && <p className="text-sm text-slate-500">Loading...</p>}
          {day?.unavailable && <p className="text-sm text-amber-800">{day.unavailable}</p>}
          {day?.onLeave && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">The doctor is on leave this day.</p>}
          {day && !day.onLeave && !day.unavailable && day.slots.length === 0 && (
            <p className="text-sm text-slate-500">No clinic this day.</p>
          )}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {day?.slots.map((s) => (
              <button key={s.time} type="button" disabled={s.status !== 'free'} onClick={() => onSlot(s.time)}
                className={`rounded-md border py-1.5 text-sm ${
                  s.time === slot ? 'border-blue-600 bg-blue-50 font-semibold text-slate-900'
                    : s.status === 'free' ? 'border-slate-300 bg-white hover:border-blue-600'
                      : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'}`}>
                {s.time}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
