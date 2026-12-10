import React, { useEffect, useRef, useState } from 'react';
import { formatDisplayDate, parseDisplayDate } from '../utils/ist';
import { formatFluidNumber } from '../utils/calculations';

const EDITABLE_FIELDS = ['intake', 'output', 'bp', 'pr', 'weight', 'temp', 'spo2'];

function formatVitalExport(value) {
  const s = String(value ?? '').trim();
  return s === '' ? '-' : s;
}

export default function ClinicalChart({
  chartRef,
  clinicalDate,
  patientName,
  rows,
  metrics,
  istClock,
  isCurrentClinicalDay,
  activeSlotIndex,
  isExporting,
  onChangeDate,
  onChangeCell,
}) {
  const [dateInput, setDateInput] = useState(formatDisplayDate(clinicalDate));
  const [dateInputError, setDateInputError] = useState(false);
  const inputRefs = useRef({});

  useEffect(() => {
    setDateInput(formatDisplayDate(clinicalDate));
    setDateInputError(false);
  }, [clinicalDate]);

  const commitDateInput = () => {
    const parsed = parseDisplayDate(dateInput);
    if (parsed) {
      setDateInputError(false);
      if (parsed !== clinicalDate) {
        onChangeDate(parsed);
      }
    } else {
      setDateInputError(true);
    }
  };

  const focusCell = (rowIndex, fieldIndex) => {
    if (rowIndex < 0 || rowIndex >= 24) return;
    const field = EDITABLE_FIELDS[fieldIndex];
    const key = `${rowIndex}-${field}`;
    const el = inputRefs.current[key];
    if (el) {
      el.focus();
      el.select?.();
    }
  };

  const handleCellKeyDown = (e, rowIndex, fieldName) => {
    const fieldIndex = EDITABLE_FIELDS.indexOf(fieldName);
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        if (fieldIndex > 0) {
          focusCell(rowIndex, fieldIndex - 1);
        } else if (rowIndex > 0) {
          focusCell(rowIndex - 1, EDITABLE_FIELDS.length - 1);
        }
      } else {
        if (fieldIndex < EDITABLE_FIELDS.length - 1) {
          focusCell(rowIndex, fieldIndex + 1);
        } else if (rowIndex < 23) {
          focusCell(rowIndex + 1, 0);
        }
      }
    } else if (e.key === 'ArrowDown') {
      if (rowIndex < 23) {
        e.preventDefault();
        focusCell(rowIndex + 1, fieldIndex);
      }
    } else if (e.key === 'ArrowUp') {
      if (rowIndex > 0) {
        e.preventDefault();
        focusCell(rowIndex - 1, fieldIndex);
      }
    }
  };

  return (
    <div
      id="clinical-chart-sheet"
      ref={chartRef}
      className={`chart-sheet ${isExporting ? 'export-mode' : ''}`}
    >
      {/* Header Section */}
      <header className="chart-header">
        <div className="chart-title-row">
          <h1 className="chart-title">HOURLY INTAKE / OUTPUT CHART</h1>

          <div className="ist-clock-badge" title="Indian Standard Time (Asia/Kolkata)">
            <span className={`ist-live-dot ${isExporting ? 'hidden-in-export' : ''}`} />
            <span className="ist-clock-text">
              IST: {istClock.calendarStr} {istClock.timeStr}
            </span>
          </div>
        </div>

        <div className="chart-meta-grid">
          <div className="meta-field">
            <label htmlFor="chart-date-text" className="meta-label">
              Date:
            </label>
            {isExporting ? (
              <span className="meta-static-value">{formatDisplayDate(clinicalDate)}</span>
            ) : (
              <input
                id="chart-date-text"
                type="text"
                className={`meta-input meta-input-date ${dateInputError ? 'input-invalid' : ''}`}
                value={dateInput}
                placeholder="DD/MM/YYYY"
                onChange={(e) => {
                  setDateInput(e.target.value);
                  if (dateInputError) setDateInputError(false);
                }}
                onBlur={commitDateInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitDateInput();
                    e.currentTarget.blur();
                  }
                }}
                title="DD/MM/YYYY (synced with Calendar Picker)"
              />
            )}
          </div>

          <div className="meta-field meta-field-patient">
            <span className="meta-label">Patient name:</span>
            <span className="meta-static-value">{patientName}</span>
          </div>

          <div className="meta-cycle-note">
            24-Hr Cycle: 07:00 AM to 07:00 AM (IST)
          </div>
        </div>
      </header>

      {/* Main 24-Row Clinical Table */}
      <div className="chart-table-scroll">
        <table className="chart-table">
          <thead>
            <tr>
              <th className="col-time">TIME</th>
              <th className="col-intake">INTAKE</th>
              <th className="col-intake-total">INTAKE TOTAL</th>
              <th className="col-output">OUTPUT</th>
              <th className="col-output-total">OUTPUT TOTAL</th>
              <th className="col-bp">BP</th>
              <th className="col-pr">PR</th>
              <th className="col-weight">WEIGHT</th>
              <th className="col-temp">TEMP</th>
              <th className="col-spo2">SpO2</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const isActiveRow =
                !isExporting && isCurrentClinicalDay && rowIndex === activeSlotIndex;
              const intakeTotal = formatFluidNumber(metrics.intakeTotals[rowIndex]);
              const outputTotal = formatFluidNumber(metrics.outputTotals[rowIndex]);

              return (
                <tr key={row.timeSlot} className={isActiveRow ? 'active-hour-row' : ''}>
                  <td className="cell-time">
                    <span className="time-label">{row.timeSlot}</span>
                    {isActiveRow && <span className="now-pill no-print">NOW</span>}
                  </td>

                  {/* INTAKE */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{row.intake}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-intake`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        className="cell-input"
                        value={row.intake}
                        placeholder=""
                        aria-label={`${row.timeSlot} Intake (ml)`}
                        onChange={(e) => onChangeCell(rowIndex, 'intake', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'intake')}
                      />
                    )}
                  </td>

                  {/* INTAKE TOTAL (read-only cumulative) */}
                  <td className="cell-total">{intakeTotal}</td>

                  {/* OUTPUT */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{row.output}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-output`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        className="cell-input"
                        value={row.output}
                        placeholder=""
                        aria-label={`${row.timeSlot} Output (ml)`}
                        onChange={(e) => onChangeCell(rowIndex, 'output', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'output')}
                      />
                    )}
                  </td>

                  {/* OUTPUT TOTAL (read-only cumulative) */}
                  <td className="cell-total">{outputTotal}</td>

                  {/* BP */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{formatVitalExport(row.bp)}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-bp`] = el;
                        }}
                        type="text"
                        className="cell-input"
                        value={row.bp}
                        placeholder=""
                        aria-label={`${row.timeSlot} BP`}
                        onChange={(e) => onChangeCell(rowIndex, 'bp', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'bp')}
                      />
                    )}
                  </td>

                  {/* PR */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{formatVitalExport(row.pr)}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-pr`] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        className="cell-input"
                        value={row.pr}
                        placeholder=""
                        aria-label={`${row.timeSlot} PR`}
                        onChange={(e) => onChangeCell(rowIndex, 'pr', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'pr')}
                      />
                    )}
                  </td>

                  {/* WEIGHT */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{formatVitalExport(row.weight)}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-weight`] = el;
                        }}
                        type="text"
                        className="cell-input"
                        value={row.weight}
                        placeholder=""
                        aria-label={`${row.timeSlot} Weight`}
                        onChange={(e) => onChangeCell(rowIndex, 'weight', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'weight')}
                      />
                    )}
                  </td>

                  {/* TEMP */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{formatVitalExport(row.temp)}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-temp`] = el;
                        }}
                        type="text"
                        className="cell-input"
                        value={row.temp}
                        placeholder=""
                        aria-label={`${row.timeSlot} Temp`}
                        onChange={(e) => onChangeCell(rowIndex, 'temp', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'temp')}
                      />
                    )}
                  </td>

                  {/* SpO2 */}
                  <td className="cell-editable">
                    {isExporting ? (
                      <span className="cell-static-val">{formatVitalExport(row.spo2)}</span>
                    ) : (
                      <input
                        ref={(el) => {
                          inputRefs.current[`${rowIndex}-spo2`] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        className="cell-input"
                        value={row.spo2}
                        placeholder=""
                        aria-label={`${row.timeSlot} SpO2`}
                        onChange={(e) => onChangeCell(rowIndex, 'spo2', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'spo2')}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Summary Section */}
      <footer className="chart-footer">
        <div className="footer-summary-item">
          <span className="footer-label">Total Intake:</span>
          <span className="footer-value">{formatFluidNumber(metrics.totalIntake)} ml</span>
        </div>
        <div className="footer-summary-item">
          <span className="footer-label">Total Urine Output:</span>
          <span className="footer-value">{formatFluidNumber(metrics.totalOutput)} ml</span>
        </div>
        <div className="footer-summary-item">
          <span className="footer-label">Weight:</span>
          <span className="footer-value">{metrics.latestWeight || '-'}</span>
        </div>
      </footer>
    </div>
  );
}
