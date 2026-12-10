import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
} from 'lucide-react';
import {
  computePeriodReport,
  getMonthRange,
  getWeekRange,
  shiftMonthKey,
  shiftWeekStart,
} from '../utils/reports';
import {
  exportPeriodReportToExcel,
  exportPeriodReportToPdf,
  exportPeriodReportToPng,
} from '../utils/exportChart';
import { formatFluidNumber } from '../utils/calculations';

export default function PeriodReport({
  patientName,
  patientCharts,
  currentClinicalDate,
  selectedClinicalDate,
  onOpenDayChart,
}) {
  const [periodType, setPeriodType] = useState('week'); // 'week' | 'month'
  const [weekAnchorDate, setWeekAnchorDate] = useState(selectedClinicalDate || currentClinicalDate);
  const [monthKey, setMonthKey] = useState(() =>
    (selectedClinicalDate || currentClinicalDate).slice(0, 7)
  );
  const [isExporting, setIsExporting] = useState(false);

  const reportRef = useRef(null);

  const rangeInfo = useMemo(() => {
    if (periodType === 'month') {
      const m = getMonthRange(monthKey);
      return { ...m, periodKey: m.monthKey };
    }
    const w = getWeekRange(weekAnchorDate);
    return { ...w, periodKey: `${w.startDate}_to_${w.endDate}` };
  }, [periodType, weekAnchorDate, monthKey]);

  const report = useMemo(
    () =>
      computePeriodReport({
        patientName,
        charts: patientCharts,
        startDate: rangeInfo.startDate,
        endDate: rangeInfo.endDate,
      }),
    [patientName, patientCharts, rangeInfo.startDate, rangeInfo.endDate]
  );

  const waitForPaint = () =>
    new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });

  const handleExportExcel = () => {
    exportPeriodReportToExcel({
      report,
      periodType,
      periodLabel: rangeInfo.label,
      periodKey: rangeInfo.periodKey,
    });
  };

  const handleExportPdf = async () => {
    if (!reportRef.current) return;
    setIsExporting(true);
    try {
      await waitForPaint();
      await exportPeriodReportToPdf(reportRef.current, {
        patientName,
        periodType,
        periodKey: rangeInfo.periodKey,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPng = async () => {
    if (!reportRef.current) return;
    setIsExporting(true);
    try {
      await waitForPaint();
      await exportPeriodReportToPng(reportRef.current, {
        patientName,
        periodType,
        periodKey: rangeInfo.periodKey,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="period-report-wrapper">
      <div className="report-controls no-print">
        <div className="report-controls-left">
          <div className="segmented-toggle" role="tablist" aria-label="Report period type">
            <button
              type="button"
              role="tab"
              aria-selected={periodType === 'week'}
              className={`seg-btn ${periodType === 'week' ? 'seg-btn-active' : ''}`}
              onClick={() => setPeriodType('week')}
            >
              Whole Week Report
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={periodType === 'month'}
              className={`seg-btn ${periodType === 'month' ? 'seg-btn-active' : ''}`}
              onClick={() => setPeriodType('month')}
            >
              Whole Month Report
            </button>
          </div>

          {periodType === 'week' ? (
            <div className="period-nav">
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setWeekAnchorDate(shiftWeekStart(rangeInfo.startDate, -1))}
                title="Previous week"
              >
                <ChevronLeft size={16} />
              </button>
              <label className="date-picker-wrap" title="Pick any date inside target week">
                <Calendar size={14} className="date-picker-icon" />
                <input
                  type="date"
                  className="date-picker-input"
                  value={weekAnchorDate}
                  onChange={(e) => {
                    if (e.target.value) setWeekAnchorDate(e.target.value);
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setWeekAnchorDate(shiftWeekStart(rangeInfo.startDate, 1))}
                title="Next week"
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setWeekAnchorDate(currentClinicalDate)}
              >
                This Week
              </button>
            </div>
          ) : (
            <div className="period-nav">
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
                title="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <label className="date-picker-wrap" title="Select month">
                <Calendar size={14} className="date-picker-icon" />
                <input
                  type="month"
                  className="date-picker-input"
                  value={monthKey}
                  onChange={(e) => {
                    if (e.target.value) setMonthKey(e.target.value);
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
                title="Next month"
              >
                <ChevronRight size={16} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setMonthKey(currentClinicalDate.slice(0, 7))}
              >
                This Month
              </button>
            </div>
          )}
        </div>

        <div className="toolbar-group export-buttons">
          <span className="export-label">
            <Download size={14} />
            Export:
          </span>
          <button
            type="button"
            className="btn btn-export btn-excel"
            onClick={handleExportExcel}
            disabled={isExporting}
          >
            <FileSpreadsheet size={15} />
            Excel
          </button>
          <button
            type="button"
            className="btn btn-export btn-pdf"
            onClick={handleExportPdf}
            disabled={isExporting}
          >
            <FileText size={15} />
            PDF
          </button>
          <button
            type="button"
            className="btn btn-export btn-png"
            onClick={handleExportPng}
            disabled={isExporting}
          >
            <ImageIcon size={15} />
            PNG
          </button>
          <button
            type="button"
            className="btn btn-export"
            onClick={() => window.print()}
            disabled={isExporting}
          >
            <Printer size={15} />
            Print
          </button>
        </div>
      </div>

      {/* Printable / Exportable Report Sheet */}
      <div
        id="period-report-sheet"
        ref={reportRef}
        className={`chart-sheet ${isExporting ? 'export-mode' : ''}`}
      >
        <header className="chart-header">
          <div className="chart-title-row">
            <h1 className="chart-title">
              {periodType === 'month'
                ? 'MONTHLY INTAKE / OUTPUT AVERAGE REPORT'
                : 'WEEKLY INTAKE / OUTPUT AVERAGE REPORT'}
            </h1>
            <div className="ist-clock-badge">
              <span>{rangeInfo.label}</span>
            </div>
          </div>

          <div className="chart-meta-grid">
            <div className="meta-field">
              <span className="meta-label">Patient Username:</span>
              <span className="meta-static-value">{patientName}</span>
            </div>
            <div className="meta-field">
              <span className="meta-label">Days Recorded:</span>
              <span className="meta-static-value">
                {report.daysRecorded} / {rangeInfo.totalDays} days
              </span>
            </div>
            <div className="meta-cycle-note">24-Hr Clinical Cycle: 07:00 AM – 07:00 AM (IST)</div>
          </div>
        </header>

        {/* Summary KPI Grid */}
        <section className="report-kpi-grid">
          <div className="kpi-card">
            <div className="kpi-title">DAILY AVG INTAKE</div>
            <div className="kpi-value">{formatFluidNumber(report.avgIntake)} ml/day</div>
            <div className="kpi-sub">Period Total: {formatFluidNumber(report.totalIntake)} ml</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-title">DAILY AVG URINE OUTPUT</div>
            <div className="kpi-value">{formatFluidNumber(report.avgOutput)} ml/day</div>
            <div className="kpi-sub">Period Total: {formatFluidNumber(report.totalOutput)} ml</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-title">AVG NET FLUID BALANCE</div>
            <div className="kpi-value">
              {report.avgNetBalance > 0
                ? `+${formatFluidNumber(report.avgNetBalance)}`
                : formatFluidNumber(report.avgNetBalance)}{' '}
              ml/day
            </div>
            <div className="kpi-sub">
              Period Total:{' '}
              {report.totalNetBalance > 0
                ? `+${formatFluidNumber(report.totalNetBalance)}`
                : formatFluidNumber(report.totalNetBalance)}{' '}
              ml
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-title">AVG WEIGHT / LATEST</div>
            <div className="kpi-value">
              {report.avgWeight !== null ? `${report.avgWeight} kg` : '-'}
            </div>
            <div className="kpi-sub">Latest Recorded: {report.latestWeight}</div>
          </div>
        </section>

        <section className="report-vitals-bar">
          <div>
            <strong>Avg BP:</strong> {report.avgBP}
          </div>
          <div>
            <strong>Avg PR:</strong> {report.avgPR !== null ? `${report.avgPR} bpm` : '-'}
          </div>
          <div>
            <strong>Avg Temp:</strong> {report.avgTemp !== null ? `${report.avgTemp}°F` : '-'}
          </div>
          <div>
            <strong>Avg SpO2:</strong> {report.avgSpO2 !== null ? `${report.avgSpO2}%` : '-'}
          </div>
        </section>

        {/* Day-by-Day Table */}
        <div className="chart-table-scroll">
          <table className="chart-table report-table">
            <thead>
              <tr>
                <th>DATE</th>
                <th>TOTAL INTAKE (ml)</th>
                <th>TOTAL OUTPUT (ml)</th>
                <th>NET BALANCE (ml)</th>
                <th>AVG BP</th>
                <th>AVG PR</th>
                <th>WEIGHT</th>
                <th>AVG TEMP</th>
                <th>AVG SpO2</th>
              </tr>
            </thead>
            <tbody>
              {report.dailyRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="report-empty-cell">
                    No entries recorded for <strong>{patientName}</strong> in {rangeInfo.label}.
                  </td>
                </tr>
              ) : (
                report.dailyRows.map((row) => (
                  <tr
                    key={row.clinicalDate}
                    className={!isExporting ? 'report-clickable-row' : ''}
                    onClick={() => {
                      if (!isExporting) onOpenDayChart(row.clinicalDate);
                    }}
                    title={isExporting ? '' : `Click to open ${row.displayDate} chart`}
                  >
                    <td className="cell-total">{row.displayDate}</td>
                    <td>{formatFluidNumber(row.totalIntake)}</td>
                    <td>{formatFluidNumber(row.totalOutput)}</td>
                    <td>
                      {row.netBalance > 0
                        ? `+${formatFluidNumber(row.netBalance)}`
                        : formatFluidNumber(row.netBalance)}
                    </td>
                    <td>{row.avgBP}</td>
                    <td>{row.avgPR ?? '-'}</td>
                    <td>{row.latestWeight}</td>
                    <td>{row.avgTemp ?? '-'}</td>
                    <td>{row.avgSpO2 ?? '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
            {report.dailyRows.length > 0 && (
              <tfoot>
                <tr className="report-summary-row">
                  <td className="cell-total">DAILY AVERAGE</td>
                  <td className="cell-total">{formatFluidNumber(report.avgIntake)} ml</td>
                  <td className="cell-total">{formatFluidNumber(report.avgOutput)} ml</td>
                  <td className="cell-total">
                    {report.avgNetBalance > 0
                      ? `+${formatFluidNumber(report.avgNetBalance)}`
                      : formatFluidNumber(report.avgNetBalance)}{' '}
                    ml
                  </td>
                  <td className="cell-total">{report.avgBP}</td>
                  <td className="cell-total">{report.avgPR ?? '-'}</td>
                  <td className="cell-total">
                    {report.avgWeight !== null ? `${report.avgWeight} kg` : '-'}
                  </td>
                  <td className="cell-total">{report.avgTemp ?? '-'}</td>
                  <td className="cell-total">{report.avgSpO2 ?? '-'}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
