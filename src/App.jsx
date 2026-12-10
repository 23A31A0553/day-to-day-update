import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PatientGate from './components/PatientGate';
import Toolbar from './components/Toolbar';
import ClinicalChart from './components/ClinicalChart';
import PeriodReport from './components/PeriodReport';
import { isFirebaseConfigured } from './firebase';
import {
  createEmptyRows,
  formatLiveISTClock,
  getActiveSlotIndexIST,
  getCurrentClinicalDateIST,
} from './utils/ist';
import { computeChartMetrics } from './utils/calculations';
import {
  fetchChart,
  fetchPatientCharts,
  fetchPatients,
  normalizePatientName,
  registerPatientProfile,
  saveChartData,
} from './utils/firestoreCharts';
import {
  exportChartToExcel,
  exportChartToPdf,
  exportChartToPng,
} from './utils/exportChart';

const AUTOSAVE_DELAY_MS = 700;

export default function App() {
  const [activePatient, setActivePatient] = useState(null); // null => show PatientGate first
  const [showPatientGate, setShowPatientGate] = useState(true);
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'reports'

  const [clinicalDate, setClinicalDate] = useState(() => getCurrentClinicalDateIST());
  const [rows, setRows] = useState(() => createEmptyRows());
  const [patientCharts, setPatientCharts] = useState([]);
  const [savedPatients, setSavedPatients] = useState([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(true);

  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'dirty' | 'saving' | 'saved' | 'error'
  const [lastSavedIst, setLastSavedIst] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Live IST clock state
  const [nowTick, setNowTick] = useState(() => new Date());

  const chartRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const latestPayloadRef = useRef({ clinicalDate, patientName: activePatient, rows });
  const isDirtyRef = useRef(false);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    latestPayloadRef.current = { clinicalDate, patientName: activePatient, rows };
  }, [clinicalDate, activePatient, rows]);

  // 1-second live IST clock
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentClinicalDate = useMemo(() => getCurrentClinicalDateIST(nowTick), [nowTick]);
  const activeSlotIndex = useMemo(() => getActiveSlotIndexIST(nowTick), [nowTick]);
  const istClock = useMemo(() => formatLiveISTClock(nowTick), [nowTick]);
  const isCurrentClinicalDay = clinicalDate === currentClinicalDate;

  const metrics = useMemo(() => computeChartMetrics(rows), [rows]);
  const netBalance = useMemo(
    () => Number((metrics.totalIntake - metrics.totalOutput).toFixed(2)),
    [metrics.totalIntake, metrics.totalOutput]
  );

  const refreshPatientsList = useCallback(async () => {
    setIsLoadingPatients(true);
    try {
      const data = await fetchPatients();
      setSavedPatients(Array.isArray(data.patients) ? data.patients : []);
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingPatients(false);
    }
  }, []);

  const refreshActivePatientCharts = useCallback(async (patientName) => {
    if (!patientName) return;
    try {
      const data = await fetchPatientCharts(patientName);
      setPatientCharts(Array.isArray(data.charts) ? data.charts : []);
    } catch {
      // Non-blocking
    }
  }, []);

  // Load saved patient usernames on boot
  useEffect(() => {
    refreshPatientsList();
  }, [refreshPatientsList]);

  const persistChart = useCallback(
    async (targetDate, payload) => {
      if (!payload.patientName) return;
      setSaveStatus('saving');
      setSaveError('');
      try {
        const saved = await saveChartData(targetDate, {
          patientName: payload.patientName,
          rows: payload.rows,
        });
        if (
          latestPayloadRef.current.clinicalDate === targetDate &&
          latestPayloadRef.current.patientName === payload.patientName
        ) {
          isDirtyRef.current = false;
          setSaveStatus('saved');
          setLastSavedIst(saved.updatedAtIst || null);
        }
        await Promise.all([
          refreshActivePatientCharts(payload.patientName),
          refreshPatientsList(),
        ]);
      } catch (err) {
        if (latestPayloadRef.current.clinicalDate === targetDate) {
          setSaveStatus('error');
          setSaveError(err.message || 'Failed to save');
        }
      }
    },
    [refreshActivePatientCharts, refreshPatientsList]
  );

  // Load daily chart + patient's full chart list whenever (activePatient, clinicalDate) changes
  useEffect(() => {
    if (!activePatient) return;
    const seq = ++loadSeqRef.current;
    setIsLoadingChart(true);

    (async () => {
      try {
        const [chartData, historyData] = await Promise.all([
          fetchChart(clinicalDate, activePatient),
          fetchPatientCharts(activePatient),
        ]);
        if (seq !== loadSeqRef.current) return;

        setRows(
          Array.isArray(chartData.rows) && chartData.rows.length === 24
            ? chartData.rows
            : createEmptyRows()
        );
        setPatientCharts(Array.isArray(historyData.charts) ? historyData.charts : []);
        isDirtyRef.current = false;
        setSaveError('');
        setLastSavedIst(chartData.updatedAtIst || null);
        setSaveStatus(chartData.exists ? 'saved' : 'idle');
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setSaveStatus('error');
        setSaveError(err.message || 'Unable to connect to Firestore');
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoadingChart(false);
        }
      }
    })();
  }, [activePatient, clinicalDate]);

  const flushPendingChanges = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (isDirtyRef.current && latestPayloadRef.current.patientName) {
      const snapshot = latestPayloadRef.current;
      isDirtyRef.current = false;
      await saveChartData(snapshot.clinicalDate, {
        patientName: snapshot.patientName,
        rows: snapshot.rows,
      }).catch(() => {});
    }
  }, []);

  const scheduleAutoSave = useCallback(
    (nextPayload) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      isDirtyRef.current = true;
      setSaveStatus('dirty');
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        persistChart(nextPayload.clinicalDate, nextPayload);
      }, AUTOSAVE_DELAY_MS);
    },
    [persistChart]
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleSelectPatient = useCallback(
    async (chosenName) => {
      const cleaned = normalizePatientName(chosenName);
      await flushPendingChanges();
      await registerPatientProfile(cleaned).catch(() => {});
      await refreshPatientsList();
      setActivePatient(cleaned);
      setShowPatientGate(false);
    },
    [flushPendingChanges, refreshPatientsList]
  );

  const handleDateChange = useCallback(
    async (nextDate) => {
      if (!nextDate || nextDate === clinicalDate) return;
      await flushPendingChanges();
      setClinicalDate(nextDate);
    },
    [clinicalDate, flushPendingChanges]
  );

  const handleOpenDayFromReport = useCallback(
    async (targetDate) => {
      await flushPendingChanges();
      setClinicalDate(targetDate);
      setViewMode('daily');
    },
    [flushPendingChanges]
  );

  const handleCellChange = useCallback(
    (rowIndex, field, rawValue) => {
      let nextValue = rawValue;

      if (field === 'intake' || field === 'output') {
        if (nextValue !== '' && !/^\d*\.?\d*$/.test(nextValue)) {
          return;
        }
      } else if (field === 'pr' || field === 'spo2') {
        if (nextValue !== '' && !/^\d*$/.test(nextValue)) {
          return;
        }
      }

      setRows((prevRows) => {
        const updated = prevRows.map((row, idx) =>
          idx === rowIndex ? { ...row, [field]: nextValue } : row
        );
        scheduleAutoSave({
          clinicalDate,
          patientName: latestPayloadRef.current.patientName,
          rows: updated,
        });
        return updated;
      });
    },
    [clinicalDate, scheduleAutoSave]
  );

  const handleManualSave = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    persistChart(clinicalDate, latestPayloadRef.current);
  }, [clinicalDate, persistChart]);

  const waitForExportRender = () =>
    new Promise((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(resolve);
      });
    });

  const handleExportExcel = useCallback(() => {
    if (!activePatient) return;
    exportChartToExcel({
      clinicalDate,
      patientName: activePatient,
      rows,
    });
  }, [clinicalDate, activePatient, rows]);

  const handleExportPng = useCallback(async () => {
    if (!chartRef.current || !activePatient) return;
    setIsExporting(true);
    try {
      await waitForExportRender();
      await exportChartToPng(chartRef.current, {
        patientName: activePatient,
        clinicalDate,
      });
    } finally {
      setIsExporting(false);
    }
  }, [activePatient, clinicalDate]);

  const handleExportPdf = useCallback(async () => {
    if (!chartRef.current || !activePatient) return;
    setIsExporting(true);
    try {
      await waitForExportRender();
      await exportChartToPdf(chartRef.current, {
        patientName: activePatient,
        clinicalDate,
      });
    } finally {
      setIsExporting(false);
    }
  }, [activePatient, clinicalDate]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  if (showPatientGate || !activePatient) {
    return (
      <PatientGate
        patients={savedPatients}
        isLoadingPatients={isLoadingPatients}
        isFirebaseConfigured={isFirebaseConfigured}
        istClock={istClock}
        onSelectPatient={handleSelectPatient}
        canCancel={Boolean(activePatient)}
        onCancel={() => setShowPatientGate(false)}
      />
    );
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <Toolbar
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          clinicalDate={clinicalDate}
          currentClinicalDate={currentClinicalDate}
          patientName={activePatient}
          savedPatients={savedPatients}
          onChangeDate={handleDateChange}
          onSelectPatient={handleSelectPatient}
          onOpenPatientGate={async () => {
            await flushPendingChanges();
            await refreshPatientsList();
            setShowPatientGate(true);
          }}
          savedCharts={patientCharts}
          saveStatus={saveStatus}
          lastSavedIst={lastSavedIst}
          saveError={saveError}
          onManualSave={handleManualSave}
          onExportExcel={handleExportExcel}
          onExportPdf={handleExportPdf}
          onExportPng={handleExportPng}
          onPrint={handlePrint}
          isExporting={isExporting}
          netBalance={netBalance}
          isFirebaseConfigured={isFirebaseConfigured}
        />

        {isLoadingChart && viewMode === 'daily' ? (
          <div className="chart-loading-banner no-print">
            Loading {activePatient}&apos;s clinical chart for {clinicalDate}...
          </div>
        ) : null}

        {viewMode === 'daily' ? (
          <>
            <ClinicalChart
              chartRef={chartRef}
              clinicalDate={clinicalDate}
              patientName={activePatient}
              rows={rows}
              metrics={metrics}
              istClock={istClock}
              isCurrentClinicalDay={isCurrentClinicalDay}
              activeSlotIndex={activeSlotIndex}
              isExporting={isExporting}
              onChangeDate={handleDateChange}
              onChangeCell={handleCellChange}
            />

            <p className="ux-hint no-print">
              Tip: All entries save automatically under <strong>{activePatient}</strong>. Use{' '}
              <strong>Switch / Add Patient</strong> to manage multiple patients, or open{' '}
              <strong>Weekly / Monthly Report</strong> for period averages.
            </p>
          </>
        ) : (
          <PeriodReport
            patientName={activePatient}
            patientCharts={patientCharts}
            currentClinicalDate={currentClinicalDate}
            selectedClinicalDate={clinicalDate}
            onOpenDayChart={handleOpenDayFromReport}
          />
        )}
      </div>
    </div>
  );
}
