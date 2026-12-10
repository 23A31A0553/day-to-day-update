import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { computeChartMetrics } from './calculations';
import { createEmptyRows, formatISTTimestamp, normalizeRows } from './ist';

const CHARTS_COLLECTION = 'charts';
const PATIENTS_COLLECTION = 'patients';
const SETTINGS_COLLECTION = 'settings';
const PROFILE_DOC_ID = 'profile';

const LOCAL_CHARTS_KEY = 'io_chart_records_v2';
const LOCAL_PATIENTS_KEY = 'io_chart_patients_v1';
const LOCAL_LEGACY_CHARTS_KEY = 'io_chart_records_v1';
const LOCAL_PROFILE_KEY = 'io_chart_default_patient_v1';

export function normalizePatientName(name) {
  return String(name ?? '').trim() || 'Sawan';
}

export function normalizePatientKey(name) {
  const cleaned = normalizePatientName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'sawan';
}

export function buildChartDocId(patientName, clinicalDate) {
  return `${normalizePatientKey(patientName)}__${clinicalDate}`;
}

function readLocalChartsMap() {
  try {
    const rawV2 = localStorage.getItem(LOCAL_CHARTS_KEY);
    const map = rawV2 ? JSON.parse(rawV2) : {};

    const rawV1 = localStorage.getItem(LOCAL_LEGACY_CHARTS_KEY);
    if (rawV1) {
      const legacy = JSON.parse(rawV1);
      for (const [dateKey, rec] of Object.entries(legacy)) {
        const docId = buildChartDocId(rec?.patientName || 'Sawan', rec?.clinicalDate || dateKey);
        if (!map[docId]) {
          map[docId] = {
            ...rec,
            docId,
            patientKey: normalizePatientKey(rec?.patientName || 'Sawan'),
            clinicalDate: rec?.clinicalDate || dateKey,
          };
        }
      }
    }
    return map;
  } catch {
    return {};
  }
}

function writeLocalChartsMap(map) {
  localStorage.setItem(LOCAL_CHARTS_KEY, JSON.stringify(map));
}

function readLocalPatientsMap() {
  try {
    const raw = localStorage.getItem(LOCAL_PATIENTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalPatientsMap(map) {
  localStorage.setItem(LOCAL_PATIENTS_KEY, JSON.stringify(map));
}

function setLocalDefaultPatientName(name) {
  const cleaned = normalizePatientName(name);
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, cleaned);
  } catch {
    // Ignore storage quota issues
  }
  return cleaned;
}

function mapChartDoc(docId, data) {
  const rows = normalizeRows(data.rows);
  const metrics = computeChartMetrics(rows);
  const name = normalizePatientName(data.patientName);
  const clinicalDate = data.clinicalDate || docId.split('__').pop();

  return {
    docId,
    clinicalDate,
    patientKey: data.patientKey || normalizePatientKey(name),
    patientName: name,
    rows,
    totalIntake: data.totalIntake ?? metrics.totalIntake,
    totalOutput: data.totalOutput ?? metrics.totalOutput,
    latestWeight: data.latestWeight ?? metrics.latestWeight,
    updatedAtIst: data.updatedAtIst || null,
    updatedAtIso: data.updatedAtIso || null,
  };
}

export async function fetchPatients() {
  if (!isFirebaseConfigured || !db) {
    const patientsMap = readLocalPatientsMap();
    const chartsMap = readLocalChartsMap();
    const merged = new Map();

    for (const p of Object.values(patientsMap)) {
      if (p?.patientKey) {
        merged.set(p.patientKey, p);
      }
    }
    for (const c of Object.values(chartsMap)) {
      const key = c.patientKey || normalizePatientKey(c.patientName);
      if (!merged.has(key)) {
        merged.set(key, {
          patientKey: key,
          patientName: normalizePatientName(c.patientName),
          lastClinicalDate: c.clinicalDate || null,
          updatedAtIst: c.updatedAtIst || null,
        });
      }
    }

    return {
      patients: Array.from(merged.values()).sort((a, b) =>
        a.patientName.localeCompare(b.patientName)
      ),
      storageMode: 'local-preview',
    };
  }

  const [patientsSnap, chartsSnap] = await Promise.all([
    getDocs(collection(db, PATIENTS_COLLECTION)),
    getDocs(collection(db, CHARTS_COLLECTION)).catch(() => null),
  ]);

  const merged = new Map();
  for (const pDoc of patientsSnap.docs) {
    const data = pDoc.data();
    const name = normalizePatientName(data.patientName);
    const key = data.patientKey || pDoc.id || normalizePatientKey(name);
    merged.set(key, {
      patientKey: key,
      patientName: name,
      lastClinicalDate: data.lastClinicalDate || null,
      updatedAtIst: data.updatedAtIst || null,
    });
  }

  if (chartsSnap) {
    for (const cDoc of chartsSnap.docs) {
      const data = cDoc.data();
      const name = normalizePatientName(data.patientName);
      const key = data.patientKey || normalizePatientKey(name);
      if (!merged.has(key)) {
        merged.set(key, {
          patientKey: key,
          patientName: name,
          lastClinicalDate: data.clinicalDate || null,
          updatedAtIst: data.updatedAtIst || null,
        });
      }
    }
  }

  return {
    patients: Array.from(merged.values()).sort((a, b) =>
      a.patientName.localeCompare(b.patientName)
    ),
    storageMode: 'firestore',
  };
}

export async function registerPatientProfile(patientName) {
  const cleanedName = normalizePatientName(patientName);
  const patientKey = normalizePatientKey(cleanedName);
  const now = new Date();
  const updatedAtIst = formatISTTimestamp(now);
  const updatedAtIso = now.toISOString();

  const patientRecord = {
    patientKey,
    patientName: cleanedName,
    updatedAtIst,
    updatedAtIso,
  };

  if (!isFirebaseConfigured || !db) {
    setLocalDefaultPatientName(cleanedName);
    const patientsMap = readLocalPatientsMap();
    patientsMap[patientKey] = {
      ...(patientsMap[patientKey] || {}),
      ...patientRecord,
    };
    writeLocalPatientsMap(patientsMap);
    return { ...patientRecord, storageMode: 'local-preview' };
  }

  await Promise.all([
    setDoc(doc(db, PATIENTS_COLLECTION, patientKey), patientRecord, { merge: true }),
    setDoc(
      doc(db, SETTINGS_COLLECTION, PROFILE_DOC_ID),
      { patientName: cleanedName, patientKey, updatedAtIso },
      { merge: true }
    ),
  ]);

  return { ...patientRecord, storageMode: 'firestore' };
}

export async function fetchPatientCharts(patientName) {
  const targetKey = normalizePatientKey(patientName);

  if (!isFirebaseConfigured || !db) {
    const map = readLocalChartsMap();
    const charts = Object.values(map)
      .filter((c) => (c.patientKey || normalizePatientKey(c.patientName)) === targetKey)
      .map((c) => mapChartDoc(c.docId || buildChartDocId(c.patientName, c.clinicalDate), c))
      .sort((a, b) => String(b.clinicalDate).localeCompare(String(a.clinicalDate)));

    return { charts, storageMode: 'local-preview' };
  }

  // Query only by patientKey so no Firestore composite index is required
  const patientChartsQuery = query(
    collection(db, CHARTS_COLLECTION),
    where('patientKey', '==', targetKey)
  );
  const snapshot = await getDocs(patientChartsQuery);

  const chartsMap = new Map();
  for (const docSnap of snapshot.docs) {
    const mapped = mapChartDoc(docSnap.id, docSnap.data());
    chartsMap.set(mapped.clinicalDate, mapped);
  }

  // Include any legacy docs without patientKey if their patientName matches
  if (chartsMap.size === 0) {
    const allSnap = await getDocs(collection(db, CHARTS_COLLECTION)).catch(() => null);
    if (allSnap) {
      for (const docSnap of allSnap.docs) {
        const data = docSnap.data();
        if (normalizePatientKey(data.patientName) === targetKey) {
          const mapped = mapChartDoc(docSnap.id, data);
          chartsMap.set(mapped.clinicalDate, mapped);
        }
      }
    }
  }

  const charts = Array.from(chartsMap.values()).sort((a, b) =>
    String(b.clinicalDate).localeCompare(String(a.clinicalDate))
  );

  return { charts, storageMode: 'firestore' };
}

export async function fetchChart(clinicalDate, patientName) {
  const targetName = normalizePatientName(patientName);
  const targetKey = normalizePatientKey(targetName);
  const docId = buildChartDocId(targetName, clinicalDate);

  if (!isFirebaseConfigured || !db) {
    const map = readLocalChartsMap();
    const existing = map[docId];
    if (!existing) {
      return {
        docId,
        clinicalDate,
        patientKey: targetKey,
        patientName: targetName,
        rows: createEmptyRows(),
        exists: false,
        updatedAtIst: null,
        updatedAtIso: null,
        storageMode: 'local-preview',
      };
    }
    return {
      docId,
      clinicalDate,
      patientKey: existing.patientKey || targetKey,
      patientName: existing.patientName || targetName,
      rows: normalizeRows(existing.rows),
      exists: true,
      updatedAtIst: existing.updatedAtIst || null,
      updatedAtIso: existing.updatedAtIso || null,
      storageMode: 'local-preview',
    };
  }

  const chartRef = doc(db, CHARTS_COLLECTION, docId);
  let snap = await getDoc(chartRef);

  if (!snap.exists()) {
    const legacySnap = await getDoc(doc(db, CHARTS_COLLECTION, clinicalDate));
    if (legacySnap.exists()) {
      const legacyData = legacySnap.data();
      if (normalizePatientKey(legacyData.patientName || 'Sawan') === targetKey) {
        snap = legacySnap;
      }
    }
  }

  if (!snap.exists()) {
    return {
      docId,
      clinicalDate,
      patientKey: targetKey,
      patientName: targetName,
      rows: createEmptyRows(),
      exists: false,
      updatedAtIst: null,
      updatedAtIso: null,
      storageMode: 'firestore',
    };
  }

  const data = snap.data();
  return {
    docId,
    clinicalDate,
    patientKey: data.patientKey || targetKey,
    patientName: normalizePatientName(data.patientName || targetName),
    rows: normalizeRows(data.rows),
    exists: true,
    updatedAtIst: data.updatedAtIst || null,
    updatedAtIso: data.updatedAtIso || null,
    storageMode: 'firestore',
  };
}

export async function saveChartData(clinicalDate, { patientName, rows }) {
  const cleanedName = normalizePatientName(patientName);
  const patientKey = normalizePatientKey(cleanedName);
  const docId = buildChartDocId(cleanedName, clinicalDate);

  const normalizedRows = normalizeRows(rows);
  const metrics = computeChartMetrics(normalizedRows);
  const now = new Date();
  const updatedAtIst = formatISTTimestamp(now);
  const updatedAtIso = now.toISOString();

  const record = {
    docId,
    clinicalDate,
    patientKey,
    patientName: cleanedName,
    rows: normalizedRows,
    totalIntake: metrics.totalIntake,
    totalOutput: metrics.totalOutput,
    latestWeight: metrics.latestWeight,
    updatedAtIst,
    updatedAtIso,
  };

  if (!isFirebaseConfigured || !db) {
    setLocalDefaultPatientName(cleanedName);
    const map = readLocalChartsMap();
    map[docId] = record;
    writeLocalChartsMap(map);

    const patientsMap = readLocalPatientsMap();
    patientsMap[patientKey] = {
      patientKey,
      patientName: cleanedName,
      lastClinicalDate: clinicalDate,
      updatedAtIst,
      updatedAtIso,
    };
    writeLocalPatientsMap(patientsMap);

    return { ...record, exists: true, storageMode: 'local-preview' };
  }

  await Promise.all([
    setDoc(doc(db, CHARTS_COLLECTION, docId), record, { merge: true }),
    setDoc(
      doc(db, PATIENTS_COLLECTION, patientKey),
      {
        patientKey,
        patientName: cleanedName,
        lastClinicalDate: clinicalDate,
        updatedAtIst,
        updatedAtIso,
      },
      { merge: true }
    ),
    setDoc(
      doc(db, SETTINGS_COLLECTION, PROFILE_DOC_ID),
      { patientName: cleanedName, patientKey, updatedAtIso },
      { merge: true }
    ),
  ]);

  return { ...record, exists: true, storageMode: 'firestore' };
}
