import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_SLOTS,
  createEmptyRows,
  formatDisplayDate,
  getActiveSlotIndexIST,
  getCurrentClinicalDateIST,
  parseDisplayDate,
} from '../src/utils/ist.js';
import {
  computeChartMetrics,
  formatFluidNumber,
} from '../src/utils/calculations.js';
import {
  computePeriodReport,
  getMonthRange,
  getWeekRange,
  parseBP,
  parseNumericVital,
} from '../src/utils/reports.js';

function normalizePatientKey(name) {
  const cleaned = (String(name ?? '').trim() || 'Sawan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'sawan';
}

function buildChartDocId(patientName, clinicalDate) {
  return `${normalizePatientKey(patientName)}__${clinicalDate}`;
}

test('IST 24-hour clinical day boundary (07:00 AM to 07:00 AM)', () => {
  const justBeforeSeven = new Date('2026-12-10T01:29:59Z');
  assert.equal(getCurrentClinicalDateIST(justBeforeSeven), '2026-12-09');
  assert.equal(getActiveSlotIndexIST(justBeforeSeven), 23);

  const atSeven = new Date('2026-12-10T01:30:00Z');
  assert.equal(getCurrentClinicalDateIST(atSeven), '2026-12-10');
  assert.equal(getActiveSlotIndexIST(atSeven), 0);

  const afterMidnight = new Date('2026-12-10T18:45:00Z');
  assert.equal(getCurrentClinicalDateIST(afterMidnight), '2026-12-10');
  assert.equal(getActiveSlotIndexIST(afterMidnight), 17);
});

test('24 fixed time slots match exact clinical labels', () => {
  assert.equal(TIME_SLOTS.length, 24);
  assert.equal(TIME_SLOTS[0], '07:00 AM - 08:00 AM');
  assert.equal(TIME_SLOTS[4], '11:00 AM - 12:00 NOON');
  assert.equal(TIME_SLOTS[16], '11:00 PM - 12:00 MIDNIGHT');
  assert.equal(TIME_SLOTS[23], '06:00 AM - 07:00 AM');
});

test('Cumulative running totals and footer summary', () => {
  const rows = createEmptyRows();
  rows[0].intake = '250';
  rows[0].output = '100';
  rows[0].weight = '92 kg';

  rows[1].intake = '250';
  rows[1].output = '150';
  rows[1].weight = '-';

  rows[17].intake = '100';
  rows[17].weight = '91.5 kg';

  const metrics = computeChartMetrics(rows);
  assert.equal(metrics.intakeTotals[0], 250);
  assert.equal(metrics.intakeTotals[1], 500);
  assert.equal(metrics.intakeTotals[16], 500);
  assert.equal(metrics.intakeTotals[17], 600);
  assert.equal(metrics.intakeTotals[23], 600);

  assert.equal(metrics.outputTotals[0], 100);
  assert.equal(metrics.outputTotals[1], 250);
  assert.equal(metrics.outputTotals[23], 250);

  assert.equal(metrics.totalIntake, 600);
  assert.equal(metrics.totalOutput, 250);
  assert.equal(metrics.latestWeight, '91.5 kg');
  assert.equal(formatFluidNumber(metrics.totalIntake), '600');
});

test('Date formatting & validation helpers', () => {
  assert.equal(formatDisplayDate('2026-12-10'), '10/12/2026');
  assert.equal(parseDisplayDate('10/12/2026'), '2026-12-10');
  assert.equal(parseDisplayDate('31/02/2026'), null);
});

test('Per-patient Firestore document ID generation', () => {
  assert.equal(buildChartDocId('Sawan', '2026-12-10'), 'sawan__2026-12-10');
  assert.equal(buildChartDocId('  Ramesh Kumar  ', '2026-12-10'), 'ramesh-kumar__2026-12-10');
  assert.equal(buildChartDocId('', '2026-12-10'), 'sawan__2026-12-10');
});

test('Weekly and Monthly patient average report computation', () => {
  // 2026-12-10 is Thursday -> Monday 2026-12-07 to Sunday 2026-12-13
  const week = getWeekRange('2026-12-10');
  assert.equal(week.startDate, '2026-12-07');
  assert.equal(week.endDate, '2026-12-13');

  const month = getMonthRange('2026-12-10');
  assert.equal(month.startDate, '2026-12-01');
  assert.equal(month.endDate, '2026-12-31');
  assert.equal(month.totalDays, 31);

  assert.deepEqual(parseBP('136/90'), { systolic: 136, diastolic: 90 });
  assert.equal(parseNumericVital('92 kg'), 92);
  assert.equal(parseNumericVital('97.7°F'), 97.7);

  const day1 = createEmptyRows();
  day1[0].intake = '1000';
  day1[0].output = '600';
  day1[0].bp = '130/80';
  day1[0].pr = '76';
  day1[0].weight = '92 kg';
  day1[0].temp = '98.0°F';
  day1[0].spo2 = '98';

  const day2 = createEmptyRows();
  day2[0].intake = '1400';
  day2[0].output = '1000';
  day2[0].bp = '140/90';
  day2[0].pr = '80';
  day2[0].weight = '91 kg';
  day2[0].temp = '98.4°F';
  day2[0].spo2 = '99';

  const outOfRangeDay = createEmptyRows();
  outOfRangeDay[0].intake = '9999';

  const report = computePeriodReport({
    patientName: 'Sawan',
    charts: [
      { clinicalDate: '2026-12-08', rows: day1 },
      { clinicalDate: '2026-12-10', rows: day2 },
      { clinicalDate: '2026-11-30', rows: outOfRangeDay },
    ],
    startDate: week.startDate,
    endDate: week.endDate,
  });

  assert.equal(report.daysRecorded, 2);
  assert.equal(report.totalIntake, 2400);
  assert.equal(report.avgIntake, 1200);
  assert.equal(report.totalOutput, 1600);
  assert.equal(report.avgOutput, 800);
  assert.equal(report.avgNetBalance, 400);
  assert.equal(report.avgWeight, 91.5);
  assert.equal(report.latestWeight, '91 kg');
  assert.equal(report.avgBP, '135/85');
  assert.equal(report.avgPR, 78);
  assert.equal(report.avgTemp, 98.2);
  assert.equal(report.avgSpO2, 99);
});
