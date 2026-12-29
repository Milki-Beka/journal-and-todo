import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CalendarMode,
  DesignMode,
  JournalEntry,
  Language,
  MoodName,
  ReflectionItem,
  TaskItem,
  ThemeId,
} from '../types/planner';
import { OperationType, db, handleFirestoreError } from './firebase';
import { BLUEPRINT_LIMITS, sanitizeId, sanitizeSketchForCloud } from './plannerSchema';
import { DEFAULT_PIN, DEFAULT_PIN_SENTINEL, hashPin, isValidPinHash } from '../utils/pinHash';
import { addDaysIso, diffDaysIso, getIsoDateKey, isValidIsoDate } from '../utils/ethiopianCalendar';

export interface CloudUserPrefs {
  displayName: string;
  theme: ThemeId;
  design: DesignMode;
  lang: Language;
  calendar: CalendarMode;
  privacyEnabled: boolean;
  pinHash: string;
  reflectionTime: string;
  weeklyScores: number[];
}

function clampWeeklyScores(scores: number[]): number[] {
  const padded = Array.from({ length: 7 }, (_, i) => {
    const val = Number(scores[i]);
    if (Number.isNaN(val)) return 3;
    return Math.min(5, Math.max(1, Math.round(val * 10) / 10));
  });
  return padded;
}

/**
 * Downscales a drawing canvas to fit safely inside Firestore's document limit
 * and BLUEPRINT_LIMITS.sketchMaxLength (250,000 chars).
 */
export function exportSafeCanvasPng(canvas: HTMLCanvasElement): string | undefined {
  const raw = canvas.toDataURL('image/png');
  if (raw.length <= BLUEPRINT_LIMITS.sketchMaxLength) return raw;

  const scale = 0.6;
  const off = document.createElement('canvas');
  off.width = Math.max(160, Math.floor(canvas.width * scale));
  off.height = Math.max(90, Math.floor(canvas.height * scale));
  const ctx = off.getContext('2d');
  if (!ctx) return undefined;
  ctx.drawImage(canvas, 0, 0, off.width, off.height);
  return sanitizeSketchForCloud(off.toDataURL('image/png'));
}

export async function ensureUserProfile(
  user: User,
  defaults: CloudUserPrefs
): Promise<CloudUserPrefs> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      let resolvedPinHash = defaults.pinHash;

      if (typeof data.pinHash === 'string' && isValidPinHash(data.pinHash)) {
        resolvedPinHash = data.pinHash;
      } else if (
        typeof data.pinCode === 'string' &&
        BLUEPRINT_LIMITS.pinPattern.test(data.pinCode)
      ) {
        // One-time migration from legacy plaintext pinCode -> SHA-256 pinHash
        const legacyPin = data.pinCode === DEFAULT_PIN_SENTINEL ? DEFAULT_PIN : data.pinCode;
        resolvedPinHash = await hashPin(legacyPin, 'local');
        await updateDoc(ref, {
          pinCode: DEFAULT_PIN_SENTINEL,
          pinHash: resolvedPinHash,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        displayName: String(data.displayName ?? defaults.displayName).slice(
          0,
          BLUEPRINT_LIMITS.displayNameMaxLength
        ),
        theme: (data.theme as ThemeId) ?? defaults.theme,
        design: (data.design === 2 ? 2 : 1) as DesignMode,
        lang: (data.lang === 'am' ? 'am' : 'en') as Language,
        calendar: (data.calendar === 'greg' ? 'greg' : 'eth') as CalendarMode,
        privacyEnabled: Boolean(data.privacyEnabled),
        pinHash: resolvedPinHash,
        reflectionTime: BLUEPRINT_LIMITS.reflectionTimePattern.test(String(data.reflectionTime))
          ? String(data.reflectionTime)
          : defaults.reflectionTime,
        weeklyScores: Array.isArray(data.weeklyScores)
          ? clampWeeklyScores(data.weeklyScores as number[])
          : clampWeeklyScores(defaults.weeklyScores),
      };
    }

    const fallbackHash = isValidPinHash(defaults.pinHash)
      ? defaults.pinHash
      : await hashPin(DEFAULT_PIN, 'local');

    const safeDefaults: CloudUserPrefs = {
      ...defaults,
      displayName: (user.displayName || defaults.displayName || 'Planner user').slice(
        0,
        BLUEPRINT_LIMITS.displayNameMaxLength
      ),
      pinHash: fallbackHash,
      reflectionTime: BLUEPRINT_LIMITS.reflectionTimePattern.test(defaults.reflectionTime)
        ? defaults.reflectionTime
        : '21:00',
      weeklyScores: clampWeeklyScores(defaults.weeklyScores),
    };

    await setDoc(ref, {
      ownerId: uid,
      displayName: safeDefaults.displayName,
      theme: safeDefaults.theme,
      design: safeDefaults.design,
      lang: safeDefaults.lang,
      calendar: safeDefaults.calendar,
      privacyEnabled: safeDefaults.privacyEnabled,
      pinCode: DEFAULT_PIN_SENTINEL,
      pinHash: safeDefaults.pinHash,
      reflectionTime: safeDefaults.reflectionTime,
      weeklyScores: safeDefaults.weeklyScores,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safeDefaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudPrefs(
  uid: string,
  patch: Partial<CloudUserPrefs>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (patch.displayName !== undefined) {
    payload.displayName = patch.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMaxLength);
  }
  if (patch.theme !== undefined) payload.theme = patch.theme;
  if (patch.design !== undefined) payload.design = patch.design;
  if (patch.lang !== undefined) payload.lang = patch.lang;
  if (patch.calendar !== undefined) payload.calendar = patch.calendar;
  if (patch.privacyEnabled !== undefined) payload.privacyEnabled = patch.privacyEnabled;
  if (patch.pinHash !== undefined && isValidPinHash(patch.pinHash)) {
    payload.pinCode = DEFAULT_PIN_SENTINEL;
    payload.pinHash = patch.pinHash;
  }
  if (
    patch.reflectionTime !== undefined &&
    BLUEPRINT_LIMITS.reflectionTimePattern.test(patch.reflectionTime)
  ) {
    payload.reflectionTime = patch.reflectionTime;
  }
  if (patch.weeklyScores !== undefined) {
    payload.weeklyScores = clampWeeklyScores(patch.weeklyScores);
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface SnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

function getDocUpdatedAtMs(data: Record<string, unknown>): number {
  const updated = data.updatedAt as { toMillis?: () => number } | undefined;
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  if (typeof updated?.toMillis === 'function') return updated.toMillis();
  if (typeof created?.toMillis === 'function') return created.toMillis();
  return 0;
}

function resolveTaskIsoDate(data: Record<string, unknown>): string {
  if (isValidIsoDate(data.isoDate as string | undefined)) {
    return data.isoDate as string;
  }
  // Legacy task without isoDate: anchor it to its createdAt date + dayOffset so it never rolls forward
  const created = data.createdAt as { toDate?: () => Date } | undefined;
  const baseDate = typeof created?.toDate === 'function' ? created.toDate() : new Date();
  const baseIso = getIsoDateKey(baseDate);
  const rawOffset = Number(data.dayOffset ?? 0);
  const safeOffset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(6, Math.round(rawOffset))) : 0;
  return addDaysIso(baseIso, safeOffset);
}

export function subscribeUserPlannerData(
  uid: string,
  callbacks: {
    onTasks: (tasks: TaskItem[], meta: SnapshotMeta) => void;
    onJournalEntries: (entries: JournalEntry[], meta: SnapshotMeta) => void;
    onReflections: (reflections: ReflectionItem[], meta: SnapshotMeta) => void;
  }
): () => void {
  const unsubs: Unsubscribe[] = [];

  const tasksPath = `users/${uid}/tasks`;
  const tasksQuery = query(
    collection(db, 'users', uid, 'tasks'),
    where('ownerId', '==', uid),
    limit(200)
  );
  unsubs.push(
    onSnapshot(
      tasksQuery,
      { includeMetadataChanges: true },
      (snap) => {
        const todayIso = getIsoDateKey(new Date());
        const items: TaskItem[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const isoDate = resolveTaskIsoDate(data);
          return {
            id: d.id,
            title: String(data.title ?? ''),
            time: String(data.time ?? ''),
            dayOffset: diffDaysIso(todayIso, isoDate),
            isoDate,
            repeat: String(data.repeat ?? ''),
            people: Array.isArray(data.people) ? data.people.map(String) : [],
            reminder: Boolean(data.reminder),
            done: Boolean(data.done),
            updatedAtMs: getDocUpdatedAtMs(data),
          };
        });
        callbacks.onTasks(items, {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, tasksPath)
    )
  );

  const journalPath = `users/${uid}/journalEntries`;
  const journalQuery = query(
    collection(db, 'users', uid, 'journalEntries'),
    where('ownerId', '==', uid),
    limit(100)
  );
  unsubs.push(
    onSnapshot(
      journalQuery,
      { includeMetadataChanges: true },
      (snap) => {
        const items: JournalEntry[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            title: String(data.title ?? ''),
            dateLabel: String(data.dateLabel ?? ''),
            isoDate: typeof data.isoDate === 'string' ? data.isoDate : undefined,
            text: String(data.text ?? ''),
            sketchDataUrl:
              typeof data.sketchDataUrl === 'string' ? data.sketchDataUrl : undefined,
            updatedAtMs: getDocUpdatedAtMs(data),
          };
        });
        callbacks.onJournalEntries(items, {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, journalPath)
    )
  );

  const reflectionsPath = `users/${uid}/reflections`;
  const reflectionsQuery = query(
    collection(db, 'users', uid, 'reflections'),
    where('ownerId', '==', uid),
    limit(100)
  );
  unsubs.push(
    onSnapshot(
      reflectionsQuery,
      { includeMetadataChanges: true },
      (snap) => {
        const items: ReflectionItem[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            dateLabel: String(data.dateLabel ?? ''),
            isoDate: typeof data.isoDate === 'string' ? data.isoDate : undefined,
            mood: (data.mood as MoodName) ?? 'Calm',
            score: Number(data.score ?? 4),
            text: String(data.text ?? ''),
            sketchDataUrl:
              typeof data.sketchDataUrl === 'string' ? data.sketchDataUrl : undefined,
            updatedAtMs: getDocUpdatedAtMs(data),
          };
        });
        callbacks.onReflections(items, {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, reflectionsPath)
    )
  );

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}

function clampLegacyDayOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0;
  return Math.min(6, Math.max(0, Math.round(offset)));
}

export async function saveCloudTask(uid: string, task: TaskItem, isNew: boolean): Promise<void> {
  const id = sanitizeId(task.id);
  const path = `users/${uid}/tasks/${id}`;
  const ref = doc(db, 'users', uid, 'tasks', id);
  const sanitizedPeople = task.people
    .slice(0, BLUEPRINT_LIMITS.taskPeopleMaxCount)
    .map((p) => p.slice(0, BLUEPRINT_LIMITS.taskPersonMaxLength));
  const todayIso = getIsoDateKey(new Date());
  const safeIsoDate = isValidIsoDate(task.isoDate)
    ? task.isoDate
    : addDaysIso(todayIso, Math.round(task.dayOffset || 0));
  const legacyOffset = clampLegacyDayOffset(diffDaysIso(todayIso, safeIsoDate));

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        title: (task.title.trim() || 'Untitled task').slice(0, BLUEPRINT_LIMITS.taskTitleMaxLength),
        time: task.time.slice(0, BLUEPRINT_LIMITS.taskTimeMaxLength),
        dayOffset: legacyOffset,
        isoDate: safeIsoDate,
        repeat: task.repeat.slice(0, BLUEPRINT_LIMITS.taskRepeatMaxLength),
        people: sanitizedPeople,
        reminder: Boolean(task.reminder),
        done: Boolean(task.done),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: (task.title.trim() || 'Untitled task').slice(0, BLUEPRINT_LIMITS.taskTitleMaxLength),
        time: task.time.slice(0, BLUEPRINT_LIMITS.taskTimeMaxLength),
        dayOffset: legacyOffset,
        isoDate: safeIsoDate,
        repeat: task.repeat.slice(0, BLUEPRINT_LIMITS.taskRepeatMaxLength),
        people: sanitizedPeople,
        reminder: Boolean(task.reminder),
        done: Boolean(task.done),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function patchCloudTask(
  uid: string,
  taskId: string,
  patch: Partial<Pick<TaskItem, 'done' | 'dayOffset' | 'isoDate'>>
): Promise<void> {
  const id = sanitizeId(taskId);
  const path = `users/${uid}/tasks/${id}`;
  const ref = doc(db, 'users', uid, 'tasks', id);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.done !== undefined) {
    payload.done = Boolean(patch.done);
  }
  if (patch.isoDate !== undefined && isValidIsoDate(patch.isoDate)) {
    const todayIso = getIsoDateKey(new Date());
    payload.isoDate = patch.isoDate;
    payload.dayOffset = clampLegacyDayOffset(diffDaysIso(todayIso, patch.isoDate));
  } else if (patch.dayOffset !== undefined) {
    payload.dayOffset = clampLegacyDayOffset(patch.dayOffset);
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudTask(uid: string, taskId: string): Promise<void> {
  const id = sanitizeId(taskId);
  const path = `users/${uid}/tasks/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudJournalEntry(
  uid: string,
  entry: JournalEntry,
  isNew = true
): Promise<void> {
  const id = sanitizeId(entry.id);
  const path = `users/${uid}/journalEntries/${id}`;
  const ref = doc(db, 'users', uid, 'journalEntries', id);
  const safeSketch = sanitizeSketchForCloud(entry.sketchDataUrl);
  const fields: Record<string, unknown> = {
    title: (entry.title.trim() || 'Journal note').slice(0, BLUEPRINT_LIMITS.journalTitleMaxLength),
    dateLabel: entry.dateLabel.slice(0, BLUEPRINT_LIMITS.dateLabelMaxLength),
    text: entry.text.slice(0, BLUEPRINT_LIMITS.journalTextMaxLength),
    updatedAt: serverTimestamp(),
  };
  if (entry.isoDate && BLUEPRINT_LIMITS.isoDatePattern.test(entry.isoDate)) {
    fields.isoDate = entry.isoDate;
  }
  if (safeSketch) {
    fields.sketchDataUrl = safeSketch;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, fields);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudJournalEntry(uid: string, entryId: string): Promise<void> {
  const id = sanitizeId(entryId);
  const path = `users/${uid}/journalEntries/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'journalEntries', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudReflection(
  uid: string,
  reflection: ReflectionItem,
  isNew = true
): Promise<void> {
  const id = sanitizeId(reflection.id);
  const path = `users/${uid}/reflections/${id}`;
  const ref = doc(db, 'users', uid, 'reflections', id);
  const safeSketch = sanitizeSketchForCloud(reflection.sketchDataUrl);
  const fields: Record<string, unknown> = {
    dateLabel: reflection.dateLabel.slice(0, BLUEPRINT_LIMITS.dateLabelMaxLength),
    mood: reflection.mood,
    score: Math.min(5, Math.max(1, Math.round(reflection.score))),
    text: (reflection.text.trim() || `Felt ${reflection.mood.toLowerCase()} today.`).slice(
      0,
      BLUEPRINT_LIMITS.reflectionTextMaxLength
    ),
    updatedAt: serverTimestamp(),
  };
  if (reflection.isoDate && BLUEPRINT_LIMITS.isoDatePattern.test(reflection.isoDate)) {
    fields.isoDate = reflection.isoDate;
  }
  if (safeSketch) {
    fields.sketchDataUrl = safeSketch;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, fields);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudReflection(uid: string, reflectionId: string): Promise<void> {
  const id = sanitizeId(reflectionId);
  const path = `users/${uid}/reflections/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reflections', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered upload of local browser entries to the signed-in account.
 */
export async function uploadLocalDataToCloud(
  uid: string,
  tasks: TaskItem[],
  journalEntries: JournalEntry[],
  reflections: ReflectionItem[]
): Promise<number> {
  let count = 0;
  for (const task of tasks.slice(0, 100)) {
    await saveCloudTask(uid, task, true);
    count++;
  }
  for (const entry of journalEntries.slice(0, 50)) {
    await saveCloudJournalEntry(uid, entry, true);
    count++;
  }
  for (const reflection of reflections.slice(0, 50)) {
    await saveCloudReflection(uid, reflection, true);
    count++;
  }
  return count;
}
