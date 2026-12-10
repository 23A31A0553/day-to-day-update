import React from 'react';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
  Save,
  User,
  UserPlus,
} from 'lucide-react';
import { formatDisplayDate, shiftClinicalDate } from '../utils/ist';
import { normalizePatientKey } from '../utils/firestoreCharts';

export default function Toolbar({
  viewMode,
  onChangeViewMode,
  clinicalDate,
  currentClinicalDate,
  patientName,
  savedPatients,
  onChangeDate,
  onSelectPatient,
  onOpenPatientGate,
  savedCharts,
  saveStatus,
  lastSavedIst,
  saveError,
  onManualSave,
  onExportExcel,
  onExportPdf,
  onExportPng,
  onPrint,
  isExporting,
  netBalance,
  isFirebaseConfigured,
}) {
  const isToday = clinicalDate === currentClinicalDate;
  const activePatientKey = normalizePatientKey(patientName);

  const selectedChartDocId =
    savedCharts.find(
      (c) =>
        c.clinicalDate === clinicalDate &&
        normalizePatientKey(c.patientName) === activePatientKey
    )?.docId || '';

  const renderStatusBadge = () => {
    if (saveStatus === 'saving') {
      return (
        <span className="status-badge status-saving">
          <span className="status-dot" />
          {isFirebaseConfigured ? 'Saving to Firestore...' : 'Saving locally...'}
        </span>
      );
    }
    if (saveStatus === 'error') {
      return (
        <span className="status-badge status-error" title={saveError || 'Save failed'}>
          <span className="status-dot" />
          Save failed{saveError ? `: ${saveError}` : ' — retry'}
        </span>
      );
    }
    if (saveStatus === 'dirty') {
      return (
        <span className="status-badge status-dirty">
          <span className="status-dot" />
          Unsaved changes
        </span>
      );
    }
    if (saveStatus === 'saved') {
      return (
        <span
          className="status-badge status-saved"
          title={lastSavedIst ? `Last saved: ${lastSavedIst}` : 'Saved to database (IST)'}
        >
          <span className="status-dot" />
          {isFirebaseConfigured
            ? `Saved (${patientName})`
            : `Saved locally (${patientName})`}
        </span>
      );
    }
    return (
      <span className="status-badge status-idle">
        <span className="status-dot" />
        {isFirebaseConfigured ? `Firestore Ready (${patientName})` : `Local Preview (${patientName})`}
      </span>
    );
  };

  return (
    <div className="app-toolbar no-print">
      {!isFirebaseConfigured && (
        <div className="firebase-notice">
          <strong>Firebase .env not configured yet:</strong> Add your{' '}
          <code>VITE_FIREBASE_*</code> variables to <code>.env</code> (and Vercel Dashboard) to
          persist charts in Firestore. Currently using browser localStorage preview.
        </div>
      )}

      {/* Row 1: Patient Identity + View Mode Tabs */}
      <div className="toolbar-row">
        <div className="toolbar-group patient-bar">
          <span className="active-patient-chip" title="Active Patient Username">
            <User size={14} />
            <span>Patient: <strong>{patientName}</strong></span>
          </span>

          {savedPatients.length > 1 && (
            <select
              className="patient-select-boxed"
              value={
                savedPatients.some((p) => p.patientKey === activePatientKey)
                  ? activePatientKey
                  : ''
              }
              onChange={(e) => {
                const chosen = savedPatients.find((p) => p.patientKey === e.target.value);
                if (chosen) onSelectPatient(chosen.patientName);
              }}
              aria-label="Switch active patient"
              title="Switch to another patient"
            >
              {savedPatients.map((p) => (
                <option key={p.patientKey} value={p.patientKey}>
                  Switch: {p.patientName}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenPatientGate}
            title="Enter a new patient username or select from all patients"
          >
            <UserPlus size={14} />
            Switch / Add Patient
          </button>
        </div>

        <div className="toolbar-group">
          <div className="segmented-toggle" role="tablist" aria-label="Workspace view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'daily'}
              className={`seg-btn ${viewMode === 'daily' ? 'seg-btn-active' : ''}`}
              onClick={() => onChangeViewMode('daily')}
            >
              <ClipboardList size={14} />
              Daily Chart
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'reports'}
              className={`seg-btn ${viewMode === 'reports' ? 'seg-btn-active' : ''}`}
              onClick={() => onChangeViewMode('reports')}
            >
              <BarChart3 size={14} />
              Weekly / Monthly Report
            </button>
          </div>
        </div>
      </div>

      {/* Row 2 & 3: Daily Chart Controls (only in Daily Chart view) */}
      {viewMode === 'daily' && (
        <>
          <div className="toolbar-row export-row">
            <div className="toolbar-group date-controls">
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => onChangeDate(shiftClinicalDate(clinicalDate, -1))}
                title="Previous clinical day"
                aria-label="Previous clinical day"
              >
                <ChevronLeft size={16} />
              </button>

              <label className="date-picker-wrap" title="Select clinical chart date (IST)">
                <Calendar size={15} className="date-picker-icon" />
                <input
                  type="date"
                  className="date-picker-input"
                  value={clinicalDate}
                  onChange={(e) => {
                    if (e.target.value) onChangeDate(e.target.value);
                  }}
                />
              </label>

              <button
                type="button"
                className="btn btn-icon"
                onClick={() => onChangeDate(shiftClinicalDate(clinicalDate, 1))}
                title="Next clinical day"
                aria-label="Next clinical day"
              >
                <ChevronRight size={16} />
              </button>

              <button
                type="button"
                className={`btn btn-secondary ${isToday ? 'btn-active-day' : ''}`}
                onClick={() => onChangeDate(currentClinicalDate)}
                disabled={isToday}
              >
                <Clock size={14} />
                Today (IST)
              </button>

              {savedCharts.length > 0 && (
                <select
                  className="history-select"
                  value={selectedChartDocId}
                  onChange={(e) => {
                    const chosen = savedCharts.find((c) => c.docId === e.target.value);
                    if (chosen) {
                      onChangeDate(chosen.clinicalDate);
                    }
                  }}
                  aria-label="Jump to saved date for this patient"
                  title="Jump to saved date for this patient"
                >
                  <option value="">
                    {patientName}&apos;s Saved Dates ({savedCharts.length})
                  </option>
                  {savedCharts.map((item) => (
                    <option key={item.docId} value={item.docId}>
                      {formatDisplayDate(item.clinicalDate)} — In: {item.totalIntake} ml / Out:{' '}
                      {item.totalOutput} ml
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="toolbar-group action-controls">
              {renderStatusBadge()}

              <span
                className={`balance-pill ${netBalance >= 0 ? 'balance-pos' : 'balance-neg'}`}
                title="24-hour Net Fluid Balance (Total Intake - Total Output)"
              >
                Net Balance: {netBalance > 0 ? `+${netBalance}` : netBalance} ml
              </span>

              <button
                type="button"
                className="btn btn-primary"
                onClick={onManualSave}
                disabled={saveStatus === 'saving'}
              >
                <Save size={15} />
                Save Report
              </button>
            </div>
          </div>

          <div className="toolbar-row export-row">
            <div className="export-label">
              <Download size={14} />
              <span>Export Chart:</span>
            </div>
            <div className="toolbar-group export-buttons">
              <button
                type="button"
                className="btn btn-export btn-excel"
                onClick={onExportExcel}
                disabled={isExporting}
              >
                <FileSpreadsheet size={15} />
                Download Excel (.xlsx)
              </button>
              <button
                type="button"
                className="btn btn-export btn-pdf"
                onClick={onExportPdf}
                disabled={isExporting}
              >
                <FileText size={15} />
                Download PDF (.pdf)
              </button>
              <button
                type="button"
                className="btn btn-export btn-png"
                onClick={onExportPng}
                disabled={isExporting}
              >
                <ImageIcon size={15} />
                Download PNG (.png)
              </button>
              <button
                type="button"
                className="btn btn-export"
                onClick={onPrint}
                disabled={isExporting}
              >
                <Printer size={15} />
                Print
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
