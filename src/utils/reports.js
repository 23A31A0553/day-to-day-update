import { formatDisplayDate, shiftClinicalDate } from './ist.js';
import { computeChartMetrics } from './calculations.js';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDateUTC(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekRange(clinicalDate) {
  const [y, m, d] = clinicalDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  // Monday = 0 ... Sunday = 6
  const dayOfWeek = (dt.getUTCDay() + 6) % 7;
  const startDt = new Date(Date.UTC(y, m - 1, d - dayOfWeek));
  const endDt = new Date(Date.UTC(y, m - 1, d - dayOfWeek + 6));
  const startDate = formatDateUTC(startDt);
  const endDate = formatDateUTC(endDt);

  return {
    startDate,
    endDate,
    label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`,
    totalDays: 7,
  };
}

export function shiftWeekStart(startDate, deltaWeeks) {
  return shiftClinicalDate(startDate, deltaWeeks * 7);
}

export function getMonthRange(monthKeyOrDate) {
  const parts = String(monthKeyOrDate || '').split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStr = String(month).padStart(2, '0');
  const startDate = `${year}-${monthStr}-01`;
  const endDate = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

  return {
    monthKey: `${year}-${monthStr}`,
    startDate,
    endDate,
    label: `${MONTH_NAMES[month - 1]} ${year}`,
    totalDays: lastDay,
  };
}

export function shiftMonthKey(monthKey, deltaMonths) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function parseBP(bpStr) {
  const s = String(bpStr || '').trim();
  const match = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(s);
  if (!match) return null;
  const systolic = Number(match[1]);
  const diastolic = Number(match[2]);
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic)) return null;
  return { systolic, diastolic };
}

export function parseNumericVital(val) {
  const s = String(val ?? '').trim();
  if (!s || s === '-') return null;
  const match = /-?\d+(?:\.\d+)?/.exec(s);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function roundTo(val, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function average(nums, decimals = 1) {
  if (!nums.length) return null;
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return roundTo(sum / nums.length, decimals);
}

function hasAnyChartEntry(rows) {
  return rows.some((r) => {
    return (
      String(r.intake || '').trim() !== '' ||
      String(r.output || '').trim() !== '' ||
      (String(r.bp || '').trim() !== '' && String(r.bp || '').trim() !== '-') ||
      (String(r.pr || '').trim() !== '' && String(r.pr || '').trim() !== '-') ||
      (String(r.weight || '').trim() !== '' && String(r.weight || '').trim() !== '-') ||
      (String(r.temp || '').trim() !== '' && String(r.temp || '').trim() !== '-') ||
      (String(r.spo2 || '').trim() !== '' && String(r.spo2 || '').trim() !== '-')
    );
  });
}

export function computePeriodReport({ patientName, charts, startDate, endDate }) {
  const inRange = (Array.isArray(charts) ? charts : [])
    .filter(
      (c) =>
        c.clinicalDate >= startDate &&
        c.clinicalDate <= endDate &&
        hasAnyChartEntry(c.rows || [])
    )
    .sort((a, b) => String(a.clinicalDate).localeCompare(String(b.clinicalDate)));

  const allSystolic = [];
  const allDiastolic = [];
  const allPr = [];
  const allWeights = [];
  const allTemps = [];
  const allSpo2 = [];

  let totalIntake = 0;
  let totalOutput = 0;
  let latestWeight = '';

  const dailyRows = inRange.map((chart) => {
    const rows = chart.rows || [];
    const metrics = computeChartMetrics(rows);
    const dayIntake = metrics.totalIntake;
    const dayOutput = metrics.totalOutput;
    const netBalance = roundTo(dayIntake - dayOutput, 2);

    totalIntake += dayIntake;
    totalOutput += dayOutput;

    if (metrics.latestWeight) {
      latestWeight = metrics.latestWeight;
    }

    const daySys = [];
    const dayDia = [];
    const dayPr = [];
    const dayTemp = [];
    const daySpo2 = [];
    let entriesCount = 0;

    for (const row of rows) {
      const hasFluid =
        String(row.intake || '').trim() !== '' || String(row.output || '').trim() !== '';
      const bp = parseBP(row.bp);
      const pr = parseNumericVital(row.pr);
      const w = parseNumericVital(row.weight);
      const temp = parseNumericVital(row.temp);
      const spo2 = parseNumericVital(row.spo2);

      if (hasFluid || bp || pr !== null || w !== null || temp !== null || spo2 !== null) {
        entriesCount += 1;
      }

      if (bp) {
        daySys.push(bp.systolic);
        dayDia.push(bp.diastolic);
        allSystolic.push(bp.systolic);
        allDiastolic.push(bp.diastolic);
      }
      if (pr !== null) {
        dayPr.push(pr);
        allPr.push(pr);
      }
      if (w !== null) {
        allWeights.push(w);
      }
      if (temp !== null) {
        dayTemp.push(temp);
        allTemps.push(temp);
      }
      if (spo2 !== null) {
        daySpo2.push(spo2);
        allSpo2.push(spo2);
      }
    }

    const avgDaySys = average(daySys, 0);
    const avgDayDia = average(dayDia, 0);

    return {
      clinicalDate: chart.clinicalDate,
      displayDate: formatDisplayDate(chart.clinicalDate),
      totalIntake: roundTo(dayIntake, 2),
      totalOutput: roundTo(dayOutput, 2),
      netBalance,
      avgBP: avgDaySys !== null && avgDayDia !== null ? `${avgDaySys}/${avgDayDia}` : '-',
      avgPR: average(dayPr, 0),
      latestWeight: metrics.latestWeight || '-',
      avgTemp: average(dayTemp, 1),
      avgSpO2: average(daySpo2, 0),
      entriesCount,
    };
  });

  const daysRecorded = dailyRows.length;
  const totalNetBalance = roundTo(totalIntake - totalOutput, 2);
  const avgSys = average(allSystolic, 0);
  const avgDia = average(allDiastolic, 0);

  return {
    patientName,
    startDate,
    endDate,
    daysRecorded,
    totalIntake: roundTo(totalIntake, 2),
    avgIntake: daysRecorded > 0 ? roundTo(totalIntake / daysRecorded, 1) : 0,
    totalOutput: roundTo(totalOutput, 2),
    avgOutput: daysRecorded > 0 ? roundTo(totalOutput / daysRecorded, 1) : 0,
    totalNetBalance,
    avgNetBalance: daysRecorded > 0 ? roundTo(totalNetBalance / daysRecorded, 1) : 0,
    avgWeight: average(allWeights, 1),
    latestWeight: latestWeight || '-',
    avgBP: avgSys !== null && avgDia !== null ? `${avgSys}/${avgDia}` : '-',
    avgPR: average(allPr, 0),
    avgTemp: average(allTemps, 1),
    avgSpO2: average(allSpo2, 0),
    dailyRows,
  };
}
