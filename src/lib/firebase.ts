import { initializeApp, getApps, getApp, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  collection,
  doc,
  setDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  FirebaseStorage,
} from 'firebase/storage';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  Complaint,
  OfficialAccount,
  ConsumerUser,
  FieldWorkerAccount,
  FieldWorkerUser,
  WorkerAssignmentStatus,
  WorkerUpdateLog,
} from '../types';
import { INITIAL_SEED_COMPLAINTS } from '../utils/storage';
import { safeLocalStorage } from '../utils/safeStorage';

export const DEFAULT_SEED_OFFICIALS: OfficialAccount[] = [
  {
    id: 'OFF-7721',
    officialId: 'OFF-7721',
    govtEmail: 'vikram.mcd@gov.in',
    name: 'Er. Vikram Malhotra',
    designation: 'Zonal Chief Grievance Officer',
    department: 'Municipal Public Works & Utilities Dept.',
    badgeNumber: 'MCD-ENG-089',
    jurisdiction: 'Zone 4 (Central & West Sectors)',
    pin: '7721',
    createdAt: new Date().toISOString(),
    isActive: true,
  },
  {
    id: 'OFF-101',
    officialId: 'OFF-101',
    govtEmail: 'alsheikhrehan922@gmail.com',
    name: 'Sheikh Rehan (Admin Officer)',
    designation: 'Senior Municipal Superintendent',
    department: 'Municipal Administrative Office',
    badgeNumber: 'MCD-SUP-101',
    jurisdiction: 'Headquarters & All City Zones',
    pin: '8969',
    createdAt: new Date().toISOString(),
    isActive: true,
  },
];

// User provided Firebase configuration for ComplainX
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDBvNQVufMLwuwDWC03SSRFqnVm6RpvdpA",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "complainx-4d4e3.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "complainx-4d4e3",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "complainx-4d4e3.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "483898748789",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:483898748789:web:5fba5ef3f8a6cb1df1ed3c",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-MEH06YQY2B",
};

// Safe non-throwing initialization
let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;
let isFirebaseAvailable = false;
let firebaseInitError: string | null = null;

try {
  // Silence verbose Firestore internal connection warnings (e.g. offline/sandboxed preview environments)
  setLogLevel('silent');
} catch {
  // Non-fatal
}

try {
  if (firebaseConfig && firebaseConfig.apiKey && !firebaseConfig.apiKey.includes('YOUR_')) {
    appInstance = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    authInstance = getAuth(appInstance);
    try {
      dbInstance = initializeFirestore(appInstance, {
        experimentalForceLongPolling: true,
      });
    } catch {
      dbInstance = getFirestore(appInstance);
    }
    try {
      storageInstance = getStorage(appInstance);
    } catch (storageErr) {
      console.warn('Firebase Storage initialization skipped:', storageErr);
      storageInstance = null;
    }
    isFirebaseAvailable = true;
  } else {
    firebaseInitError = 'Firebase configuration is incomplete or missing valid API key';
  }
} catch (err: any) {
  console.warn('Firebase safe startup mode active (offline/fallback):', err?.message || err);
  firebaseInitError = err?.message || String(err);
  appInstance = null;
  authInstance = null;
  dbInstance = null;
  storageInstance = null;
  isFirebaseAvailable = false;
}

export const app = appInstance;
export const auth = authInstance;
export const db = dbInstance;
export const storage = storageInstance;
export { isFirebaseAvailable, firebaseInitError };

// Initialize analytics safely in browser environment without throwing
if (typeof window !== 'undefined' && appInstance) {
  try {
    isSupported()
      .then((supported) => {
        if (supported && appInstance) {
          try {
            getAnalytics(appInstance);
          } catch (e) {
            console.warn('Firebase analytics initialization skipped:', e);
          }
        }
      })
      .catch(() => {
        // Analytics unsupported or sandboxed
      });
  } catch (e) {
    // Non-fatal
  }
}

// Local storage fallback keys
const LOCAL_COMPLAINTS_KEY = 'complainx_real_complaints';
const LOCAL_OFFICIALS_KEY = 'complainx_real_officials';
const LOCAL_WORKERS_KEY = 'complainx_field_workers';

function stripUndefinedFields<T extends Record<string, any>>(obj: T): Record<string, any> {
  const cleaned: Record<string, any> = {};
  Object.keys(obj).forEach((key) => {
    if (obj[key] !== undefined) {
      cleaned[key] = obj[key];
    }
  });
  return cleaned;
}

// Helper to validate a single complaint object structure
export function isValidComplaintObject(item: any): item is Complaint {
  return Boolean(
    item &&
    typeof item === 'object' &&
    typeof item.complaintId === 'string' &&
    item.complaintId.trim().length > 0 &&
    typeof item.title === 'string'
  );
}

// Helper to get local cache safely with verification against corrupted data
export function getLocalCachedComplaints(): Complaint[] {
  try {
    const raw = safeLocalStorage.getItem(LOCAL_COMPLAINTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const validList = parsed.filter(isValidComplaintObject);
        if (validList.length > 0) {
          return validList;
        }
      }
    }
    // Fallback to legacy key
    const legacyRaw = safeLocalStorage.getItem('smart_community_complaints');
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed)) {
        const validLegacy = legacyParsed.filter(isValidComplaintObject);
        if (validLegacy.length > 0) {
          return validLegacy;
        }
      }
    }
    safeLocalStorage.setItem(LOCAL_COMPLAINTS_KEY, JSON.stringify(INITIAL_SEED_COMPLAINTS));
    return INITIAL_SEED_COMPLAINTS;
  } catch {
    return INITIAL_SEED_COMPLAINTS;
  }
}

export function setLocalCachedComplaints(complaints: Complaint[]): void {
  try {
    const validList = Array.isArray(complaints) ? complaints.filter(isValidComplaintObject) : [];
    const toSave = validList.length > 0 ? validList : INITIAL_SEED_COMPLAINTS;
    safeLocalStorage.setItem(LOCAL_COMPLAINTS_KEY, JSON.stringify(toSave));
  } catch (e) {
    console.error('Failed to cache complaints locally:', e);
  }
}

export function getLocalCachedOfficials(): OfficialAccount[] {
  try {
    const raw = safeLocalStorage.getItem(LOCAL_OFFICIALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((o) => o && typeof o === 'object' && typeof o.officialId === 'string');
        if (valid.length > 0) {
          return valid;
        }
      }
    }
    safeLocalStorage.setItem(LOCAL_OFFICIALS_KEY, JSON.stringify(DEFAULT_SEED_OFFICIALS));
    return DEFAULT_SEED_OFFICIALS;
  } catch {
    return DEFAULT_SEED_OFFICIALS;
  }
}

export function setLocalCachedOfficials(officials: OfficialAccount[]): void {
  try {
    const valid = Array.isArray(officials) ? officials.filter((o) => o && typeof o === 'object' && typeof o.officialId === 'string') : [];
    safeLocalStorage.setItem(LOCAL_OFFICIALS_KEY, JSON.stringify(valid.length > 0 ? valid : DEFAULT_SEED_OFFICIALS));
  } catch (e) {
    console.error('Failed to cache officials locally:', e);
  }
}

// =========================================================================
// REAL COMPLAINTS FIRESTORE OPERATIONS (WITH INSTANT SAFE LOCAL FALLBACK)
// =========================================================================

export function subscribeToComplaints(
  onUpdate: (complaints: Complaint[]) => void,
  onError?: (err: Error) => void
): () => void {
  // 1. Immediately emit local cached complaints for instant, non-blocking UI render
  try {
    const cached = getLocalCachedComplaints();
    onUpdate(cached);
  } catch (err) {
    console.warn('Error reading local complaints cache:', err);
    onUpdate(INITIAL_SEED_COMPLAINTS);
  }

  // 2. If Firebase Firestore is not initialized or unavailable, return safe no-op
  if (!db) {
    return () => {};
  }

  try {
    const complaintsCol = collection(db, 'complaints');
    const q = query(complaintsCol);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Complaint[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data) {
            list.push({
              complaintId: data.complaintId || docSnap.id,
              name: data.name || '',
              email: data.email || '',
              phone: data.phone || '',
              category: data.category || 'Other',
              title: data.title || '',
              description: data.description || '',
              location: data.location || '',
              priority: data.priority || 'Medium',
              status: data.status || 'Pending',
              date: data.date || new Date().toISOString().split('T')[0],
              lastUpdated: data.lastUpdated,
              adminNotes: data.adminNotes,
              assignedOfficer: data.assignedOfficer,
              resolutionRemark: data.resolutionRemark,
              assignedWorkerId: data.assignedWorkerId,
              assignedWorkerName: data.assignedWorkerName,
              assignedWorkerPhone: data.assignedWorkerPhone,
              assignedWorkerDepartment: data.assignedWorkerDepartment,
              assignedByOfficialId: data.assignedByOfficialId,
              assignedByOfficialName: data.assignedByOfficialName,
              assignedAt: data.assignedAt,
              officialInstructions: data.officialInstructions,
              workerStatus: data.workerStatus,
              workerAcceptedAt: data.workerAcceptedAt,
              workerRejectedAt: data.workerRejectedAt,
              workerRejectionReason: data.workerRejectionReason,
              workerStartedAt: data.workerStartedAt,
              workerCompletedAt: data.workerCompletedAt,
              workerRemarks: data.workerRemarks,
              workerWorkPerformed: data.workerWorkPerformed,
              workerProgressPercent: data.workerProgressPercent,
              beforeWorkPhotoUrl: data.beforeWorkPhotoUrl,
              afterWorkPhotoUrl: data.afterWorkPhotoUrl,
              workerReportSubmittedAt: data.workerReportSubmittedAt,
              officialReviewStatus: data.officialReviewStatus,
              officialReviewNotes: data.officialReviewNotes,
              officialReviewedAt: data.officialReviewedAt,
              officialReviewedBy: data.officialReviewedBy,
              workerUpdateLogs: Array.isArray(data.workerUpdateLogs) ? data.workerUpdateLogs : undefined,
            });
          }
        });

        // Sort latest first
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const finalComplaints = list.length > 0 ? list : getLocalCachedComplaints();
        setLocalCachedComplaints(finalComplaints);
        onUpdate(finalComplaints);
      },
      (err) => {
        console.warn('Firestore complaints live sync notice (using local storage cache):', err);
        const cached = getLocalCachedComplaints();
        onUpdate(cached);
        if (onError) onError(err);
      }
    );

    return unsubscribe;
  } catch (e) {
    console.warn('Failed to subscribe to complaints in Firestore, running in local mode:', e);
    return () => {};
  }
}

export async function addComplaintToFirebase(complaint: Complaint): Promise<void> {
  // Update local cache immediately
  const existing = getLocalCachedComplaints();
  const updated = [complaint, ...existing.filter((c) => c.complaintId !== complaint.complaintId)];
  setLocalCachedComplaints(updated);

  if (!db) return;

  try {
    const docRef = doc(db, 'complaints', complaint.complaintId);
    await setDoc(docRef, {
      ...complaint,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('Could not write complaint directly to Firestore, cached locally:', e);
  }
}

export async function updateComplaintStatusInFirebase(
  complaintId: string,
  newStatus: Complaint['status'],
  adminNotes?: string
): Promise<void> {
  const existing = getLocalCachedComplaints();
  const now = new Date().toISOString();
  const updated = existing.map((c) =>
    c.complaintId === complaintId
      ? { ...c, status: newStatus, lastUpdated: now, adminNotes: adminNotes ?? c.adminNotes }
      : c
  );
  setLocalCachedComplaints(updated);

  if (!db) return;

  try {
    const docRef = doc(db, 'complaints', complaintId);
    await updateDoc(docRef, {
      status: newStatus,
      lastUpdated: now,
      ...(adminNotes ? { adminNotes } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('Failed to update complaint in Firestore, updated locally:', e);
  }
}

export async function updateComplaintOfficialDetailsInFirebase(
  complaintId: string,
  updates: Partial<Complaint>
): Promise<void> {
  const existing = getLocalCachedComplaints();
  const now = new Date().toISOString();
  const updated = existing.map((c) =>
    c.complaintId === complaintId
      ? { ...c, ...updates, lastUpdated: now }
      : c
  );
  setLocalCachedComplaints(updated);

  if (!db) return;

  try {
    const docRef = doc(db, 'complaints', complaintId);
    await setDoc(
      docRef,
      {
        ...stripUndefinedFields(updates),
        lastUpdated: now,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('Failed to update complaint in Firestore, updated locally:', e);
  }
}

export async function deleteComplaintFromFirebase(complaintId: string): Promise<void> {
  const existing = getLocalCachedComplaints();
  const filtered = existing.filter((c) => c.complaintId !== complaintId);
  setLocalCachedComplaints(filtered);

  if (!db) return;

  try {
    const docRef = doc(db, 'complaints', complaintId);
    await deleteDoc(docRef);
  } catch (e) {
    console.warn('Failed to delete complaint from Firestore:', e);
  }
}

// =========================================================================
// DEVELOPER CONSOLE: OFFICIAL STAFF ACCOUNTS MANAGEMENT
// =========================================================================

export function subscribeToOfficials(
  onUpdate: (officials: OfficialAccount[]) => void
): () => void {
  // Emit local cache immediately
  try {
    onUpdate(getLocalCachedOfficials());
  } catch (e) {
    onUpdate(DEFAULT_SEED_OFFICIALS);
  }

  if (!db) {
    return () => {};
  }

  try {
    const officialsCol = collection(db, 'officials');
    const unsubscribe = onSnapshot(
      officialsCol,
      (snapshot) => {
        const list: OfficialAccount[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d) {
            list.push({
              id: docSnap.id,
              officialId: d.officialId || docSnap.id,
              govtEmail: d.govtEmail || '',
              name: d.name || '',
              designation: d.designation || '',
              department: d.department || '',
              badgeNumber: d.badgeNumber || '',
              jurisdiction: d.jurisdiction || '',
              pin: d.pin || '',
              createdAt: d.createdAt || new Date().toISOString(),
              createdBy: d.createdBy || 'alsheikhrehan922@gmail.com',
              isActive: d.isActive !== false,
            });
          }
        });
        const finalOfficials = list.length > 0 ? list : getLocalCachedOfficials();
        setLocalCachedOfficials(finalOfficials);
        onUpdate(finalOfficials);
      },
      (err) => {
        console.warn('Firestore officials live sync notice (using local storage cache):', err);
        onUpdate(getLocalCachedOfficials());
      }
    );
    return unsubscribe;
  } catch (e) {
    console.warn('Failed to subscribe to officials:', e);
    onUpdate(getLocalCachedOfficials());
    return () => {};
  }
}

export async function saveOfficialAccountToFirebase(official: OfficialAccount): Promise<void> {
  // Update local cache first
  const existing = getLocalCachedOfficials();
  const updated = [
    ...existing.filter(
      (o) => o.officialId !== official.officialId && o.govtEmail !== official.govtEmail
    ),
    official,
  ];
  setLocalCachedOfficials(updated);

  if (!db) return;

  try {
    const docId = official.officialId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const docRef = doc(db, 'officials', docId);
    await setDoc(
      docRef,
      {
        ...official,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('Failed to write official to Firestore, saved in local cache:', e);
  }
}

export async function deleteOfficialAccountFromFirebase(officialId: string): Promise<void> {
  const existing = getLocalCachedOfficials();
  const filtered = existing.filter((o) => o.officialId !== officialId);
  setLocalCachedOfficials(filtered);

  if (!db) return;

  try {
    const docId = officialId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const docRef = doc(db, 'officials', docId);
    await deleteDoc(docRef);
  } catch (e) {
    console.warn('Failed to delete official from Firestore:', e);
  }
}

// Find and validate official credentials
export async function authenticateOfficial(
  identifier: string, // officialId OR govtEmail
  pin: string
): Promise<OfficialAccount | null> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPin = pin.trim();

  // Check local cache first
  const cached = getLocalCachedOfficials();
  const match = cached.find(
    (o) =>
      o.isActive &&
      (o.officialId.toLowerCase() === cleanId || o.govtEmail.toLowerCase() === cleanId) &&
      o.pin === cleanPin
  );

  if (match) return match;

  if (!db) return null;

  // Try fetching directly from Firestore
  try {
    const officialsCol = collection(db, 'officials');
    const snapshot = await getDocs(officialsCol);
    let found: OfficialAccount | null = null;

    snapshot.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        d &&
        (d.officialId?.toLowerCase() === cleanId || d.govtEmail?.toLowerCase() === cleanId) &&
        d.pin === cleanPin &&
        d.isActive !== false
      ) {
        found = {
          id: docSnap.id,
          officialId: d.officialId,
          govtEmail: d.govtEmail,
          name: d.name,
          designation: d.designation,
          department: d.department,
          badgeNumber: d.badgeNumber,
          jurisdiction: d.jurisdiction,
          pin: d.pin,
          createdAt: d.createdAt,
          isActive: true,
        };
      }
    });

    if (found) {
      setLocalCachedOfficials([...cached.filter((o) => o.officialId !== (found as OfficialAccount).officialId), found]);
      return found;
    }
  } catch (e) {
    console.warn('Failed to query Firestore for official login:', e);
  }

  return null;
}

// =========================================================================
// CONSUMER FIREBASE AUTHENTICATION (WITH LOCAL FALLBACK)
// =========================================================================

export async function registerConsumerWithFirebase(
  name: string,
  email: string,
  password: string,
  phone: string,
  address?: string,
  wardNo?: string
): Promise<ConsumerUser> {
  const consumerId = 'CNS-' + Math.floor(1000 + Math.random() * 9000);
  const consumerUser: ConsumerUser = {
    role: 'consumer',
    consumerId,
    name: name.trim() || 'Citizen',
    email: email.trim(),
    phone: phone.trim() || 'N/A',
    address: address?.trim() || '',
    wardNo: wardNo?.trim() || '',
  };

  if (!auth) {
    return consumerUser;
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const fbUser = userCredential.user;
    consumerUser.email = fbUser.email || email;
    consumerUser.name = name.trim() || fbUser.displayName || 'Citizen';

    if (db) {
      try {
        const docRef = doc(db, 'consumers', fbUser.uid);
        await setDoc(docRef, {
          ...consumerUser,
          uid: fbUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (e) {
        console.warn('Failed to save consumer profile in Firestore:', e);
      }
    }
  } catch (e) {
    console.warn('Firebase registration notice (operating with local consumer credentials):', e);
  }

  return consumerUser;
}

export async function loginConsumerWithFirebase(
  email: string,
  password: string
): Promise<ConsumerUser> {
  if (!auth) {
    return {
      role: 'consumer',
      consumerId: 'CNS-' + Math.floor(1000 + Math.random() * 9000),
      name: email.split('@')[0] || 'Citizen',
      email: email,
      phone: '',
    };
  }

  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const fbUser = userCredential.user;

    if (db) {
      try {
        const docRef = doc(db, 'consumers', fbUser.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const d = snap.data();
          return {
            role: 'consumer',
            consumerId: d.consumerId || 'CNS-' + fbUser.uid.slice(0, 4).toUpperCase(),
            name: d.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'Citizen',
            email: fbUser.email || email,
            phone: d.phone || '',
            address: d.address || '',
            wardNo: d.wardNo || '',
          };
        }
      } catch (e) {
        console.warn('Failed to fetch consumer document from Firestore:', e);
      }
    }

    return {
      role: 'consumer',
      consumerId: 'CNS-' + Math.floor(1000 + Math.random() * 9000),
      name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Citizen',
      email: fbUser.email || email,
      phone: '',
    };
  } catch (e) {
    console.warn('Firebase login notice (operating with fallback consumer profile):', e);
    return {
      role: 'consumer',
      consumerId: 'CNS-' + Math.floor(1000 + Math.random() * 9000),
      name: email.split('@')[0] || 'Citizen',
      email: email,
      phone: '',
    };
  }
}

export async function logoutUserFromFirebase(): Promise<void> {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (e) {
    console.warn('Notice signing out from Firebase:', e);
  }
}

// =========================================================================
// FIELD WORKERS MANAGEMENT, AUTHENTICATION & WORK PROGRESS INTEGRATION
// =========================================================================

async function hashWorkerPassword(password: string, workerId: string): Promise<string> {
  const input = `${workerId.trim().toUpperCase()}:${password}:complainx-fw-v1`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback hash if subtle crypto is unavailable in non-HTTPS contexts
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fw_${(h >>> 0).toString(16)}`;
}

export function getLocalCachedFieldWorkers(): FieldWorkerAccount[] {
  try {
    const raw = safeLocalStorage.getItem(LOCAL_WORKERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (w): w is FieldWorkerAccount =>
            Boolean(w && typeof w === 'object' && typeof w.workerId === 'string' && typeof w.email === 'string')
        );
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function setLocalCachedFieldWorkers(workers: FieldWorkerAccount[]): void {
  try {
    const valid = Array.isArray(workers)
      ? workers.filter((w) => w && typeof w === 'object' && typeof w.workerId === 'string')
      : [];
    safeLocalStorage.setItem(LOCAL_WORKERS_KEY, JSON.stringify(valid));
  } catch (e) {
    console.error('Failed to cache field workers locally:', e);
  }
}

export function subscribeToFieldWorkers(
  onUpdate: (workers: FieldWorkerAccount[]) => void
): () => void {
  try {
    onUpdate(getLocalCachedFieldWorkers());
  } catch {
    onUpdate([]);
  }

  if (!db) {
    return () => {};
  }

  try {
    const workersCol = collection(db, 'fieldWorkers');
    const unsubscribe = onSnapshot(
      workersCol,
      (snapshot) => {
        const list: FieldWorkerAccount[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d && d.workerId) {
            list.push({
              id: docSnap.id,
              workerId: d.workerId,
              name: d.name || '',
              email: d.email || '',
              phone: d.phone || '',
              department: d.department || '',
              assignedArea: d.assignedArea || '',
              status: d.status === 'Inactive' ? 'Inactive' : 'Active',
              uid: d.uid,
              passwordHash: d.passwordHash,
              createdAt: d.createdAt || new Date().toISOString(),
              createdBy: d.createdBy,
            });
          }
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setLocalCachedFieldWorkers(list);
        onUpdate(list);
      },
      (err) => {
        console.warn('Firestore fieldWorkers live sync notice:', err);
        onUpdate(getLocalCachedFieldWorkers());
      }
    );
    return unsubscribe;
  } catch (e) {
    console.warn('Failed to subscribe to fieldWorkers:', e);
    return () => {};
  }
}

export async function createFieldWorkerAccount(input: {
  workerId: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  assignedArea: string;
  password: string;
  status?: 'Active' | 'Inactive';
  createdBy?: string;
}): Promise<FieldWorkerAccount> {
  const cleanWorkerId = input.workerId.trim().toUpperCase();
  const cleanEmail = input.email.trim().toLowerCase();
  const password = input.password;

  if (!cleanWorkerId || !input.name.trim() || !cleanEmail || !input.phone.trim() || !password) {
    throw new Error('All required field worker fields and password must be provided.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const existing = getLocalCachedFieldWorkers();
  const duplicate = existing.find(
    (w) => w.workerId.toUpperCase() === cleanWorkerId || w.email.toLowerCase() === cleanEmail
  );
  if (duplicate) {
    throw new Error(`A Field Worker with ID "${cleanWorkerId}" or Email "${cleanEmail}" already exists.`);
  }

  let firebaseUid: string | undefined;

  // Create real Firebase Auth user via a secondary app instance so the current Official stays signed in
  if (firebaseConfig.apiKey) {
    let secondaryApp: FirebaseApp | null = null;
    try {
      const secondaryName = `WorkerProvisioner_${Date.now()}`;
      secondaryApp = initializeApp(firebaseConfig, secondaryName);
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
      firebaseUid = cred.user.uid;
      await signOut(secondaryAuth);
    } catch (authErr: any) {
      if (authErr?.code === 'auth/email-already-in-use') {
        console.warn('Firebase Auth account already exists for worker email; linking worker profile.');
      } else {
        console.warn('Firebase Auth worker provisioning notice:', authErr?.message || authErr);
      }
    } finally {
      if (secondaryApp) {
        try {
          await deleteApp(secondaryApp);
        } catch {
          // Ignore cleanup error
        }
      }
    }
  }

  const passwordHash = await hashWorkerPassword(password, cleanWorkerId);

  const workerAccount: FieldWorkerAccount = {
    id: cleanWorkerId.replace(/[^a-zA-Z0-9_-]/g, '_'),
    workerId: cleanWorkerId,
    name: input.name.trim(),
    email: cleanEmail,
    phone: input.phone.trim(),
    department: input.department.trim(),
    assignedArea: input.assignedArea.trim(),
    status: input.status || 'Active',
    uid: firebaseUid,
    passwordHash,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy,
  };

  setLocalCachedFieldWorkers([workerAccount, ...existing]);

  if (db) {
    const docRef = doc(db, 'fieldWorkers', workerAccount.id);
    await setDoc(
      docRef,
      {
        ...stripUndefinedFields(workerAccount),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  return workerAccount;
}

export async function updateFieldWorkerStatusInFirebase(
  workerId: string,
  status: 'Active' | 'Inactive'
): Promise<void> {
  const cleanId = workerId.trim().toUpperCase();
  const existing = getLocalCachedFieldWorkers();
  const updated = existing.map((w) =>
    w.workerId.toUpperCase() === cleanId ? { ...w, status } : w
  );
  setLocalCachedFieldWorkers(updated);

  if (!db) return;
  try {
    const docId = cleanId.replace(/[^a-zA-Z0-9_-]/g, '_');
    await setDoc(
      doc(db, 'fieldWorkers', docId),
      { status, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch (e) {
    console.warn('Failed to update worker status in Firestore:', e);
  }
}

export async function deleteFieldWorkerFromFirebase(workerId: string): Promise<void> {
  const cleanId = workerId.trim().toUpperCase();
  const existing = getLocalCachedFieldWorkers();
  setLocalCachedFieldWorkers(existing.filter((w) => w.workerId.toUpperCase() !== cleanId));

  if (!db) return;
  try {
    const docId = cleanId.replace(/[^a-zA-Z0-9_-]/g, '_');
    await deleteDoc(doc(db, 'fieldWorkers', docId));
  } catch (e) {
    console.warn('Failed to delete field worker from Firestore:', e);
  }
}

export async function authenticateFieldWorker(
  identifier: string, // workerId OR email
  password: string
): Promise<FieldWorkerUser> {
  const cleanIdentifier = identifier.trim().toLowerCase();
  const cleanPassword = password;

  if (!cleanIdentifier || !cleanPassword) {
    throw new Error('Please enter your Worker ID (or Email) and Password.');
  }

  let candidates = getLocalCachedFieldWorkers();
  let matchedWorker = candidates.find(
    (w) =>
      w.workerId.toLowerCase() === cleanIdentifier ||
      w.email.toLowerCase() === cleanIdentifier
  );

  // Always check Firestore if not found locally or to get latest status
  if (db) {
    try {
      const snapshot = await getDocs(collection(db, 'fieldWorkers'));
      const remoteList: FieldWorkerAccount[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (d && d.workerId) {
          remoteList.push({
            id: docSnap.id,
            workerId: d.workerId,
            name: d.name || '',
            email: d.email || '',
            phone: d.phone || '',
            department: d.department || '',
            assignedArea: d.assignedArea || '',
            status: d.status === 'Inactive' ? 'Inactive' : 'Active',
            uid: d.uid,
            passwordHash: d.passwordHash,
            createdAt: d.createdAt || new Date().toISOString(),
            createdBy: d.createdBy,
          });
        }
      });
      if (remoteList.length > 0) {
        setLocalCachedFieldWorkers(remoteList);
        const remoteMatch = remoteList.find(
          (w) =>
            w.workerId.toLowerCase() === cleanIdentifier ||
            w.email.toLowerCase() === cleanIdentifier
        );
        if (remoteMatch) matchedWorker = remoteMatch;
      }
    } catch (e) {
      console.warn('Firestore worker lookup notice:', e);
    }
  }

  if (!matchedWorker) {
    throw new Error('Field Worker account not found. Contact a Municipal Official to create your account.');
  }

  if (matchedWorker.status !== 'Active') {
    throw new Error('This Field Worker account is currently Inactive. Please contact your Municipal Official.');
  }

  let authenticated = false;
  let fbUid = matchedWorker.uid;

  if (auth && matchedWorker.email) {
    try {
      const cred = await signInWithEmailAndPassword(auth, matchedWorker.email, cleanPassword);
      authenticated = true;
      fbUid = cred.user.uid;
    } catch (authErr: any) {
      if (authErr?.code === 'auth/wrong-password' || authErr?.code === 'auth/invalid-credential') {
        throw new Error('Incorrect password. Please check your Field Worker credentials.');
      }
      // If user wasn't in Firebase Auth (e.g. offline-created), check hashed password
    }
  }

  if (!authenticated) {
    if (matchedWorker.passwordHash) {
      const candidateHash = await hashWorkerPassword(cleanPassword, matchedWorker.workerId);
      if (candidateHash === matchedWorker.passwordHash) {
        authenticated = true;
      }
    }
  }

  if (!authenticated) {
    throw new Error('Invalid Worker ID / Email or Password.');
  }

  return {
    role: 'worker',
    workerId: matchedWorker.workerId,
    name: matchedWorker.name,
    email: matchedWorker.email,
    phone: matchedWorker.phone,
    department: matchedWorker.department,
    assignedArea: matchedWorker.assignedArea,
    status: matchedWorker.status,
    uid: fbUid,
  };
}

export async function assignFieldWorkerToComplaint(params: {
  complaintId: string;
  worker: FieldWorkerAccount;
  officialId: string;
  officialName: string;
  instructions?: string;
}): Promise<void> {
  const { complaintId, worker, officialId, officialName, instructions } = params;
  if (worker.status !== 'Active') {
    throw new Error('Cannot assign an inactive Field Worker.');
  }

  const now = new Date().toISOString();
  const existing = getLocalCachedComplaints();
  const target = existing.find((c) => c.complaintId === complaintId);
  const existingLogs: WorkerUpdateLog[] = Array.isArray(target?.workerUpdateLogs)
    ? target!.workerUpdateLogs!
    : [];

  const newLog: WorkerUpdateLog = {
    id: `LOG-${Date.now()}`,
    action: `Assigned to Field Worker ${worker.name} (${worker.workerId})`,
    status: 'Assigned',
    remarks: instructions?.trim() || 'Dispatched for field inspection and resolution.',
    updatedBy: `${officialName} (${officialId})`,
    updatedByRole: 'official',
    timestamp: now,
  };

  const updates: Partial<Complaint> = {
    assignedWorkerId: worker.workerId,
    assignedWorkerName: worker.name,
    assignedWorkerPhone: worker.phone,
    assignedWorkerDepartment: worker.department,
    assignedByOfficialId: officialId,
    assignedByOfficialName: officialName,
    assignedAt: now,
    officialInstructions: instructions?.trim() || '',
    workerStatus: 'Assigned',
    workerRejectedAt: '',
    workerRejectionReason: '',
    officialReviewStatus: undefined,
    officialReviewNotes: '',
    workerUpdateLogs: [newLog, ...existingLogs],
    lastUpdated: now,
  };

  const updatedList = existing.map((c) =>
    c.complaintId === complaintId ? { ...c, ...updates } : c
  );
  setLocalCachedComplaints(updatedList);

  if (!db) return;

  const firestorePayload: Record<string, any> = {
    ...stripUndefinedFields(updates),
    officialReviewStatus: null,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'complaints', complaintId), firestorePayload, { merge: true });
}

export async function updateComplaintWorkerProgress(params: {
  complaintId: string;
  workerId: string;
  workerName: string;
  updates: Partial<Complaint>;
  logAction: string;
  logStatus: WorkerAssignmentStatus | string;
  logRemarks?: string;
}): Promise<void> {
  const { complaintId, workerId, workerName, updates, logAction, logStatus, logRemarks } = params;

  const existing = getLocalCachedComplaints();
  const target = existing.find((c) => c.complaintId === complaintId);

  if (!target || target.assignedWorkerId !== workerId) {
    throw new Error('Authorization denied: You can only update complaints assigned to you.');
  }

  // Enforce RBAC: Workers can NEVER mark a complaint as officially Resolved
  const sanitizedUpdates: Partial<Complaint> = { ...updates };
  if (sanitizedUpdates.status === 'Resolved') {
    delete sanitizedUpdates.status;
  }

  const now = new Date().toISOString();
  const existingLogs: WorkerUpdateLog[] = Array.isArray(target.workerUpdateLogs)
    ? target.workerUpdateLogs
    : [];

  const newLog: WorkerUpdateLog = {
    id: `LOG-${Date.now()}`,
    action: logAction,
    status: String(logStatus),
    remarks: logRemarks?.trim() || undefined,
    updatedBy: `${workerName} (${workerId})`,
    updatedByRole: 'worker',
    timestamp: now,
  };

  const finalUpdates: Partial<Complaint> = {
    ...sanitizedUpdates,
    workerUpdateLogs: [newLog, ...existingLogs],
    lastUpdated: now,
  };

  const updatedList = existing.map((c) =>
    c.complaintId === complaintId ? { ...c, ...finalUpdates } : c
  );
  setLocalCachedComplaints(updatedList);

  if (!db) return;

  await setDoc(
    doc(db, 'complaints', complaintId),
    {
      ...stripUndefinedFields(finalUpdates),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function reviewWorkerProgressInFirebase(params: {
  complaintId: string;
  officialId: string;
  officialName: string;
  decision: 'Approved' | 'Rejected';
  reviewNotes: string;
  markComplaintResolved?: boolean;
}): Promise<void> {
  const {
    complaintId,
    officialId,
    officialName,
    decision,
    reviewNotes,
    markComplaintResolved,
  } = params;

  const now = new Date().toISOString();
  const existing = getLocalCachedComplaints();
  const target = existing.find((c) => c.complaintId === complaintId);
  const existingLogs: WorkerUpdateLog[] = Array.isArray(target?.workerUpdateLogs)
    ? target!.workerUpdateLogs!
    : [];

  const nextWorkerStatus: WorkerAssignmentStatus =
    decision === 'Approved' ? 'Approved' : 'Changes Requested';

  const newLog: WorkerUpdateLog = {
    id: `LOG-${Date.now()}`,
    action:
      decision === 'Approved'
        ? markComplaintResolved
          ? 'Official Approved Work & Marked Complaint Resolved'
          : 'Official Approved Field Work Report'
        : 'Official Requested Rework / Rejected Field Report',
    status: nextWorkerStatus,
    remarks: reviewNotes.trim() || undefined,
    updatedBy: `${officialName} (${officialId})`,
    updatedByRole: 'official',
    timestamp: now,
  };

  const updates: Partial<Complaint> = {
    workerStatus: nextWorkerStatus,
    officialReviewStatus: decision,
    officialReviewNotes: reviewNotes.trim(),
    officialReviewedAt: now,
    officialReviewedBy: `${officialName} (${officialId})`,
    workerUpdateLogs: [newLog, ...existingLogs],
    lastUpdated: now,
    ...(decision === 'Approved' && markComplaintResolved
      ? {
          status: 'Resolved' as const,
          resolutionRemark:
            reviewNotes.trim() ||
            target?.workerWorkPerformed ||
            'Field work verified and complaint resolved by Municipal Official.',
          adminNotes:
            reviewNotes.trim() ||
            target?.workerWorkPerformed ||
            'Field work verified and complaint resolved by Municipal Official.',
        }
      : decision === 'Rejected'
      ? { status: 'In Progress' as const }
      : {}),
  };

  const updatedList = existing.map((c) =>
    c.complaintId === complaintId ? { ...c, ...updates } : c
  );
  setLocalCachedComplaints(updatedList);

  if (!db) return;

  await setDoc(
    doc(db, 'complaints', complaintId),
    {
      ...stripUndefinedFields(updates),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

async function compressImageToBlobAndDataUrl(
  file: File
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 960;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ blob, dataUrl });
            } else {
              resolve({ blob: file, dataUrl });
            }
          },
          'image/jpeg',
          0.72
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadWorkPhotoToFirebase(
  complaintId: string,
  photoType: 'before' | 'after',
  file: File
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a valid image file (JPG, PNG, WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image size must be under 8 MB.');
  }

  const { blob, dataUrl } = await compressImageToBlobAndDataUrl(file);

  if (storage) {
    try {
      const path = `work_photos/${complaintId}/${photoType}_${Date.now()}.jpg`;
      const refObj = storageRef(storage, path);

      const uploadWithTimeout = Promise.race([
        uploadBytes(refObj, blob, { contentType: 'image/jpeg' }).then(() =>
          getDownloadURL(refObj)
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Storage upload timed out')), 10000)
        ),
      ]);

      const downloadUrl = await uploadWithTimeout;
      return downloadUrl;
    } catch (err) {
      console.warn(
        'Firebase Storage upload unavailable (using compressed Firestore-safe image data):',
        err
      );
    }
  }

  return dataUrl;
}

