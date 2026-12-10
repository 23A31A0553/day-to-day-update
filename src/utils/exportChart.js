import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDisplayDate } from './ist';
import { computeChartMetrics, formatFluidNumber } from './calculations';

export function buildExportBaseName(patientName, clinicalDate) {
  const safeName =
    String(patientName || 'Patient')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '_') || 'Patient';
  return `IO_Chart_${safeName}_${clinicalDate}`;
}

function vitalOrDash(value) {
  const s = String(value ?? '').trim();
  return s === '' ? '-' : s;
}

export function exportChartToExcel({ clinicalDate, patientName, rows }) {
  const metrics = computeChartMetrics(rows);
  const displayDate = formatDisplayDate(clinicalDate);
  const cleanName = String(patientName || 'Sawan').trim() || 'Sawan';

  const sheetData = [
    ['HOURLY INTAKE / OUTPUT CHART'],
    ['Date:', displayDate, '', 'Patient name:', cleanName, '', 'Clinical Cycle:', '07:00 AM - 07:00 AM (IST)'],
    [],
    [
      'TIME',
      'INTAKE',
      'INTAKE TOTAL',
      'OUTPUT',
      'OUTPUT TOTAL',
      'BP',
      'PR',
      'WEIGHT',
      'TEMP',
      'SpO2',
    ],
  ];

  rows.forEach((row, index) => {
    const intakeVal = String(row.intake ?? '').trim();
    const outputVal = String(row.output ?? '').trim();

    sheetData.push([
      row.timeSlot,
      intakeVal === '' ? '' : Number(intakeVal),
      Number(formatFluidNumber(metrics.intakeTotals[index])),
      outputVal === '' ? '' : Number(outputVal),
      Number(formatFluidNumber(metrics.outputTotals[index])),
      vitalOrDash(row.bp),
      vitalOrDash(row.pr),
      vitalOrDash(row.weight),
      vitalOrDash(row.temp),
      vitalOrDash(row.spo2),
    ]);
  });

  sheetData.push([]);
  sheetData.push(['Total Intake:', `${formatFluidNumber(metrics.totalIntake)} ml`]);
  sheetData.push(['Total Urine Output:', `${formatFluidNumber(metrics.totalOutput)} ml`]);
  sheetData.push(['Weight:', metrics.latestWeight || '-']);

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
  worksheet['!cols'] = [
    { wch: 26 }, // TIME
    { wch: 11 }, // INTAKE
    { wch: 14 }, // INTAKE TOTAL
    { wch: 11 }, // OUTPUT
    { wch: 14 }, // OUTPUT TOTAL
    { wch: 12 }, // BP
    { wch: 9 },  // PR
    { wch: 11 }, // WEIGHT
    { wch: 11 }, // TEMP
    { wch: 9 },  // SpO2
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'IO Chart');

  const filename = `${buildExportBaseName(cleanName, clinicalDate)}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

async function captureChartCanvas(chartElement) {
  return html2canvas(chartElement, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: 1024,
  });
}

export async function exportChartToPng(chartElement, { patientName, clinicalDate }) {
  const canvas = await captureChartCanvas(chartElement);
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.download = `${buildExportBaseName(patientName, clinicalDate)}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportChartToPdf(chartElement, { patientName, clinicalDate }) {
  const canvas = await captureChartCanvas(chartElement);
  const imgData = canvas.toDataURL('image/png', 1.0);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const imgRatio = canvas.width / canvas.height;
  let renderWidth = maxWidth;
  let renderHeight = renderWidth / imgRatio;

  if (renderHeight > maxHeight) {
    renderHeight = maxHeight;
    renderWidth = renderHeight * imgRatio;
  }

  const offsetX = (pageWidth - renderWidth) / 2;
  const offsetY = margin;

  pdf.addImage(imgData, 'PNG', offsetX, offsetY, renderWidth, renderHeight, undefined, 'FAST');
  pdf.save(`${buildExportBaseName(patientName, clinicalDate)}.pdf`);
}

export function buildPeriodExportBaseName(patientName, periodType, periodKey) {
  const safeName =
    String(patientName || 'Patient')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '_') || 'Patient';
  const tag = periodType === 'month' ? 'Monthly_Report' : 'Weekly_Report';
  return `IO_${tag}_${safeName}_${periodKey}`;
}

export function exportPeriodReportToExcel({ report, periodType, periodLabel, periodKey }) {
  const cleanName = String(report.patientName || 'Patient').trim() || 'Patient';
  const title =
    periodType === 'month'
      ? 'MONTHLY PATIENT INTAKE / OUTPUT AVERAGE REPORT'
      : 'WEEKLY PATIENT INTAKE / OUTPUT AVERAGE REPORT';

  const sheetData = [
    [title],
    ['Patient Username:', cleanName, '', 'Period:', periodLabel, '', 'Days Recorded:', report.daysRecorded],
    [],
    ['SUMMARY AVERAGES & TOTALS'],
    ['Total Intake (ml)', report.totalIntake, 'Daily Avg Intake (ml/day)', report.avgIntake],
    ['Total Urine Output (ml)', report.totalOutput, 'Daily Avg Output (ml/day)', report.avgOutput],
    ['Total Net Balance (ml)', report.totalNetBalance, 'Avg Net Balance (ml/day)', report.avgNetBalance],
    ['Avg Weight (kg)', report.avgWeight ?? '-', 'Latest Weight', report.latestWeight || '-'],
    ['Avg BP', report.avgBP, 'Avg PR (bpm)', report.avgPR ?? '-'],
    ['Avg Temp (°F)', report.avgTemp ?? '-', 'Avg SpO2 (%)', report.avgSpO2 ?? '-'],
    [],
    [
      'DATE',
      'TOTAL INTAKE (ml)',
      'TOTAL OUTPUT (ml)',
      'NET BALANCE (ml)',
      'AVG BP',
      'AVG PR',
      'LATEST WEIGHT',
      'AVG TEMP',
      'AVG SpO2',
    ],
  ];

  for (const row of report.dailyRows) {
    sheetData.push([
      row.displayDate,
      row.totalIntake,
      row.totalOutput,
      row.netBalance,
      row.avgBP,
      row.avgPR ?? '-',
      row.latestWeight,
      row.avgTemp ?? '-',
      row.avgSpO2 ?? '-',
    ]);
  }

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }];
  worksheet['!cols'] = [
    { wch: 22 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, periodType === 'month' ? 'Monthly Report' : 'Weekly Report');
  XLSX.writeFile(workbook, `${buildPeriodExportBaseName(cleanName, periodType, periodKey)}.xlsx`);
}

export async function exportPeriodReportToPng(element, { patientName, periodType, periodKey }) {
  const canvas = await captureChartCanvas(element);
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.download = `${buildPeriodExportBaseName(patientName, periodType, periodKey)}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportPeriodReportToPdf(element, { patientName, periodType, periodKey }) {
  const canvas = await captureChartCanvas(element);
  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const imgRatio = canvas.width / canvas.height;
  let renderWidth = maxWidth;
  let renderHeight = renderWidth / imgRatio;

  if (renderHeight > maxHeight) {
    renderHeight = maxHeight;
    renderWidth = renderHeight * imgRatio;
  }

  const offsetX = (pageWidth - renderWidth) / 2;
  pdf.addImage(imgData, 'PNG', offsetX, margin, renderWidth, renderHeight, undefined, 'FAST');
  pdf.save(`${buildPeriodExportBaseName(patientName, periodType, periodKey)}.pdf`);
}
