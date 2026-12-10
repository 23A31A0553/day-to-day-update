import React, { useState } from 'react';
import { ArrowRight, Clock, UserCheck, UserPlus, Users } from 'lucide-react';
import { formatDisplayDate } from '../utils/ist';

export default function PatientGate({
  patients,
  isLoadingPatients,
  isFirebaseConfigured,
  istClock,
  onSelectPatient,
  canCancel,
  onCancel,
}) {
  const [usernameInput, setUsernameInput] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = usernameInput.trim();
    if (!cleaned) {
      setError('Please enter a patient username.');
      return;
    }
    setError('');
    onSelectPatient(cleaned);
  };

  return (
    <div className="patient-gate-shell">
      <div className="patient-gate-card">
        <div className="gate-header">
          <div>
            <p className="gate-eyebrow">CLINICAL FLUID & VITALS RECORD</p>
            <h1 className="gate-title">HOURLY INTAKE / OUTPUT CHART</h1>
          </div>
          <div className="ist-clock-badge">
            <span className="ist-live-dot" />
            <span>
              IST: {istClock.calendarStr} {istClock.timeStr}
            </span>
          </div>
        </div>

        {!isFirebaseConfigured && (
          <div className="firebase-notice">
            <strong>Local Preview Mode:</strong> Add <code>VITE_FIREBASE_*</code> variables in{' '}
            Vercel / <code>.env</code> for cloud Firestore sync across devices.
          </div>
        )}

        <form onSubmit={handleSubmit} className="gate-form">
          <label htmlFor="gate-patient-username" className="gate-label">
            <UserPlus size={16} />
            <span>Enter Patient Username (New or Existing)</span>
          </label>

          <div className="gate-input-row">
            <input
              id="gate-patient-username"
              type="text"
              className="gate-input"
              placeholder="e.g. Sawan, Ramesh, Anita..."
              value={usernameInput}
              onChange={(e) => {
                setUsernameInput(e.target.value);
                if (error) setError('');
              }}
              autoFocus
            />
            <button type="submit" className="btn btn-primary gate-submit-btn">
              <span>Open Chart</span>
              <ArrowRight size={16} />
            </button>
          </div>
          {error && <p className="gate-error">{error}</p>}
          <p className="gate-helper">
            All hourly intake/output entries, vitals, weekly reports, and monthly averages are saved
            strictly under this patient&apos;s username.
          </p>
        </form>

        <div className="gate-patients-section">
          <div className="gate-section-title">
            <Users size={15} />
            <span>Saved Patients ({patients.length})</span>
          </div>

          {isLoadingPatients ? (
            <div className="gate-empty">Loading saved patients...</div>
          ) : patients.length === 0 ? (
            <div className="gate-empty">
              No patients saved yet. Enter a patient username above (e.g. <strong>Sawan</strong>)
              to start.
            </div>
          ) : (
            <div className="gate-patient-grid">
              {patients.map((p) => (
                <button
                  key={p.patientKey}
                  type="button"
                  className="gate-patient-tile"
                  onClick={() => onSelectPatient(p.patientName)}
                >
                  <div className="tile-main">
                    <UserCheck size={16} className="tile-icon" />
                    <span className="tile-name">{p.patientName}</span>
                  </div>
                  <div className="tile-meta">
                    <Clock size={12} />
                    <span>
                      {p.lastClinicalDate
                        ? `Last entry: ${formatDisplayDate(p.lastClinicalDate)}`
                        : 'Profile saved'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {canCancel && (
          <div className="gate-footer">
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Back to Active Chart
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
