export const IST_TIMEZONE = 'Asia/Kolkata';

export const TIME_SLOTS = [
  '07:00 AM - 08:00 AM',
  '08:00 AM - 09:00 AM',
  '09:00 AM - 10:00 AM',
  '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 NOON',
  '12:00 PM - 01:00 PM',
  '01:00 PM - 02:00 PM',
  '02:00 PM - 03:00 PM',
  '03:00 PM - 04:00 PM',
  '04:00 PM - 05:00 PM',
  '05:00 PM - 06:00 PM',
  '06:00 PM - 07:00 PM',
  '07:00 PM - 08:00 PM',
  '08:00 PM - 09:00 PM',
  '09:00 PM - 10:00 PM',
  '10:00 PM - 11:00 PM',
  '11:00 PM - 12:00 MIDNIGHT',
  '12:00 AM - 01:00 AM',
  '01:00 AM - 02:00 AM',
  '02:00 AM - 03:00 AM',
  '03:00 AM - 04:00 AM',
  '04:00 AM - 05:00 AM',
  '05:00 AM - 06:00 AM',
  '06:00 AM - 07:00 AM',
];

export function getISTParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function getCurrentClinicalDateIST(date = new Date()) {
  const { year, month, day, hour } = getISTParts(date);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (hour < 7) {
    utcDate.setUTCDate(utcDate.getUTCDate() - 1);
  }
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getActiveSlotIndexIST(date = new Date()) {
  const { hour } = getISTParts(date);
  return (hour - 7 + 24) % 24;
}

export function formatLiveISTClock(date = new Date()) {
  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  const calendarStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);

  return {
    timeStr: timeStr.toUpperCase(),
    calendarStr,
  };
}

export function formatISTTimestamp(date = new Date()) {
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export function formatDisplayDate(clinicalDate) {
  if (!clinicalDate || !/^\d{4}-\d{2}-\d{2}$/.test(clinicalDate)) return '';
  const [y, m, d] = clinicalDate.split('-');
  return `${d}/${m}/${y}`;
}

export function parseDisplayDate(ddmmyyyy) {
  const trimmed = String(ddmmyyyy || '').trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]);
  const y = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function shiftClinicalDate(clinicalDate, deltaDays) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clinicalDate)) return clinicalDate;
  const [y, m, d] = clinicalDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function createEmptyRows() {
  return TIME_SLOTS.map((timeSlot, slotIndex) => ({
    slotIndex,
    timeSlot,
    intake: '',
    output: '',
    bp: '',
    pr: '',
    weight: '',
    temp: '',
    spo2: '',
  }));
}

function sanitizeCell(val) {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, 60);
}

export function normalizeRows(rows) {
  const incoming = Array.isArray(rows) ? rows : [];
  return TIME_SLOTS.map((timeSlot, slotIndex) => {
    const src = incoming[slotIndex] || {};
    return {
      slotIndex,
      timeSlot,
      intake: sanitizeCell(src.intake),
      output: sanitizeCell(src.output),
      bp: sanitizeCell(src.bp),
      pr: sanitizeCell(src.pr),
      weight: sanitizeCell(src.weight),
      temp: sanitizeCell(src.temp),
      spo2: sanitizeCell(src.spo2),
    };
  });
}
