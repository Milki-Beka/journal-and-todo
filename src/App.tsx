import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  Cloud,
  Contrast,
  LogIn,
  Monitor,
  Moon,
  PenLine,
  PlusCircle,
  Smartphone,
  X,
} from 'lucide-react';
import {
  I18N,
  INITIAL_JOURNAL_ENTRIES,
  INITIAL_REFLECTIONS,
  INITIAL_TASKS,
  INITIAL_WEEKLY_SCORES,
} from './data/plannerData';
import { auth, googleProvider } from './lib/firebase';
import {
  deleteCloudJournalEntry,
  deleteCloudReflection,
  deleteCloudTask,
  ensureUserProfile,
  patchCloudTask,
  saveCloudJournalEntry,
  saveCloudReflection,
  saveCloudTask,
  subscribeUserPlannerData,
  updateCloudPrefs,
  uploadLocalDataToCloud,
} from './lib/cloudSync';
import type {
  CalendarMode,
  DesignMode,
  JournalEntry,
  Language,
  MoodName,
  PlannerDay,
  ReflectionItem,
  TabId,
  TaskItem,
  ThemeId,
  ViewportMode,
} from './types/planner';
import {
  addDaysIso,
  buildPlannerDayFromIso,
  buildWeekDays,
  diffDaysIso,
  formatDualDateLabel,
  getIsoDateKey,
  getMondayWeekdayIndex,
  isRepeatingTask,
  isValidIsoDate,
  taskOccursOnDate,
} from './utils/ethiopianCalendar';
import { formatTimeDisplay } from './utils/contrast';
import { DEFAULT_PIN, hashPin, isValidPinHash } from './utils/pinHash';
import { PlannerView } from './components/PlannerView';
import { AddTaskView } from './components/AddTaskView';
import { WriteJournalView } from './components/WriteJournalView';
import { ReflectionView } from './components/ReflectionView';
import { InsightsView } from './components/InsightsView';
import { AuditPanel } from './components/AuditPanel';
import { LockModal } from './components/LockModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_KEY = 'handwritten_planner_a11y_v1';
const FIRED_REMINDERS_KEY = 'handwritten_planner_fired_reminders_v1';
const COMPLETED_OCCURRENCES_KEY = 'handwritten_planner_completed_occurrences_v1';
const STARTER_TASK_IDS = new Set(['t1', 't2', 't3', 't4', 't5']);
const STARTER_JOURNAL_IDS = new Set(['j1']);
const STARTER_REFLECTION_IDS = new Set(['r1']);

interface StoredState {
  tasks: TaskItem[];
  journalEntries: JournalEntry[];
  reflections: ReflectionItem[];
  weeklyScores: number[];
  theme: ThemeId;
  design: DesignMode;
  lang: Language;
  calendar: CalendarMode;
  offlineBackup: boolean;
  privacyEnabled: boolean;
  pinHash?: string;
  pinCode?: string; // legacy plaintext field migrated automatically on load
  reflectionTime: string;
  notificationsEnabled?: boolean;
}

type DeletedRecord =
  | { kind: 'task'; item: TaskItem; index: number }
  | { kind: 'journal'; item: JournalEntry; index: number }
  | { kind: 'reflection'; item: ReflectionItem; index: number };

function loadInitialState(): Partial<StoredState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<StoredState>;
  } catch {
    return {};
  }
}

interface ActiveReminderAlert {
  key: string;
  taskId?: string;
  title: string;
  timeLabel: string;
  body: string;
}

function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function loadCompletedOccurrences(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COMPLETED_OCCURRENCES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (val === true) clean[key] = true;
    }
    return clean;
  } catch {
    return {};
  }
}

function loadFiredReminderKeys(todayIso: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(FIRED_REMINDERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== todayIso || !Array.isArray(parsed.keys)) return new Set();
    return new Set(parsed.keys.filter((k) => typeof k === 'string'));
  } catch {
    return new Set();
  }
}

function saveFiredReminderKeys(todayIso: string, keys: Set<string>): void {
  try {
    window.localStorage.setItem(
      FIRED_REMINDERS_KEY,
      JSON.stringify({ date: todayIso, keys: Array.from(keys).slice(-200) })
    );
  } catch {
    // Ignore storage errors
  }
}

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration + 0.02);
    };
    playTone(587.33, 0, 0.25); // D5
    playTone(880, 0.16, 0.35); // A5
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 800);
  } catch {
    // Ignore Web Audio errors when autoplay is blocked
  }
}

async function showSystemNotification(title: string, body: string, tag: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    requireInteraction: true,
  };

  // On Android Chrome & installed PWAs, new Notification() throws — must use service worker registration
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      // Fall back to Notification constructor below
    }
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignore restricted contexts
  }
}

function migrateTasksWithIsoDates(rawTasks: TaskItem[], todayIso: string): TaskItem[] {
  return rawTasks.map((task) => {
    const fixedIso = isValidIsoDate(task.isoDate)
      ? task.isoDate
      : addDaysIso(todayIso, Math.round(task.dayOffset || 0));
    return {
      ...task,
      isoDate: fixedIso,
      dayOffset: diffDaysIso(todayIso, fixedIso),
    };
  });
}

function mergeById<T extends { id: string; updatedAtMs?: number }>(
  remoteItems: T[],
  localItems: T[],
  starterIds: Set<string>,
  preserveAllLocal: boolean
): { merged: T[]; unsyncedLocal: T[] } {
  const remoteMap = new Map<string, T>();
  for (const item of remoteItems) {
    remoteMap.set(item.id, item);
  }

  const unsyncedLocal: T[] = [];
  for (const localItem of localItems) {
    if (!remoteMap.has(localItem.id)) {
      if (preserveAllLocal || !starterIds.has(localItem.id)) {
        unsyncedLocal.push(localItem);
      }
    }
  }

  const merged = [...remoteItems];
  for (const extra of unsyncedLocal) {
    merged.push(extra);
  }

  return { merged, unsyncedLocal };
}

export default function App() {
  const initialRef = useRef<Partial<StoredState>>(loadInitialState());
  const initial = initialRef.current;
  const mountTodayIsoRef = useRef<string>(getIsoDateKey(new Date()));

  const [todayIso, setTodayIso] = useState<string>(mountTodayIsoRef.current);
  const [weekStartIso, setWeekStartIso] = useState<string>(mountTodayIsoRef.current);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(mountTodayIsoRef.current);
  const days: PlannerDay[] = buildWeekDays(weekStartIso, todayIso);

  const [design, setDesign] = useState<DesignMode>(initial.design ?? 1);
  const [theme, setTheme] = useState<ThemeId>(initial.theme ?? 'warm');
  const [lang, setLang] = useState<Language>(initial.lang ?? 'en');
  const [calendar, setCalendar] = useState<CalendarMode>(initial.calendar ?? 'eth');
  const [viewportMode, setViewportMode] = useState<ViewportMode>('responsive');
  const [activeTab, setActiveTab] = useState<TabId>('planner');
  const [searchQuery, setSearchQuery] = useState('');
  const [tasks, setTasks] = useState<TaskItem[]>(() =>
    migrateTasksWithIsoDates(initial.tasks ?? INITIAL_TASKS, mountTodayIsoRef.current)
  );
  const [completedOccurrences, setCompletedOccurrences] = useState<Record<string, boolean>>(() =>
    loadCompletedOccurrences()
  );
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(
    initial.journalEntries ?? INITIAL_JOURNAL_ENTRIES
  );
  const [reflections, setReflections] = useState<ReflectionItem[]>(
    initial.reflections ?? INITIAL_REFLECTIONS
  );
  const [weeklyScores, setWeeklyScores] = useState<number[]>(
    initial.weeklyScores ?? INITIAL_WEEKLY_SCORES
  );
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [offlineBackup, setOfflineBackup] = useState<boolean>(initial.offlineBackup ?? true);
  const [privacyEnabled, setPrivacyEnabled] = useState<boolean>(initial.privacyEnabled ?? false);
  const [pinHash, setPinHash] = useState<string>(
    initial.pinHash && isValidPinHash(initial.pinHash) ? initial.pinHash : ''
  );
  const [defaultPinHash, setDefaultPinHash] = useState<string>('');
  const [reflectionTime, setReflectionTime] = useState<string>(
    initial.reflectionTime ?? '21:00'
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof initial.notificationsEnabled === 'boolean') return initial.notificationsEnabled;
    return getNotificationPermission() === 'granted';
  });
  const [activeReminder, setActiveReminder] = useState<ActiveReminderAlert | null>(null);

  // Lock immediately on page reload when privacy lock is armed
  const [isLocked, setIsLocked] = useState<boolean>(Boolean(initial.privacyEnabled));
  const [showAuditDrawer, setShowAuditDrawer] = useState<boolean>(false);

  // Network + Firebase Auth & Cloud Sync state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [unsyncedLocal, setUnsyncedLocal] = useState<{
    tasks: TaskItem[];
    journalEntries: JournalEntry[];
    reflections: ReflectionItem[];
  }>({ tasks: [], journalEntries: [], reflections: [] });

  const [toast, setToast] = useState<{ message: string; undo?: boolean } | null>(null);
  const lastDeletedRef = useRef<DeletedRecord | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(loadFiredReminderKeys(mountTodayIsoRef.current));
  const notifiedDayRef = useRef<string>(mountTodayIsoRef.current);
  const hasCloudLockedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const localTasksRef = useRef<TaskItem[]>(tasks);
  const localJournalRef = useRef<JournalEntry[]>(journalEntries);
  const localReflectionsRef = useRef<ReflectionItem[]>(reflections);
  const remoteIdsRef = useRef<{ tasks: Set<string>; journal: Set<string>; reflections: Set<string> }>({
    tasks: new Set(),
    journal: new Set(),
    reflections: new Set(),
  });
  const cloudInitializedRef = useRef(false);

  useEffect(() => {
    localTasksRef.current = tasks;
  }, [tasks]);
  useEffect(() => {
    localJournalRef.current = journalEntries;
  }, [journalEntries]);
  useEffect(() => {
    localReflectionsRef.current = reflections;
  }, [reflections]);

  const dict = I18N[lang];
  const isDefaultPin = Boolean(defaultPinHash && pinHash === defaultPinHash);

  // Initialize hashed PIN (and migrate any legacy plaintext pinCode out of localStorage)
  useEffect(() => {
    let cancelled = false;
    const initPin = async () => {
      const defHash = await hashPin(DEFAULT_PIN, 'local');
      if (cancelled) return;
      setDefaultPinHash(defHash);

      if (initial.pinHash && isValidPinHash(initial.pinHash)) {
        setPinHash(initial.pinHash);
        return;
      }

      if (initial.pinCode && /^[0-9]{4}$/.test(initial.pinCode)) {
        const migrated = await hashPin(initial.pinCode, 'local');
        if (!cancelled) setPinHash(migrated);
        return;
      }

      setPinHash(defHash);
    };
    void initPin();
    return () => {
      cancelled = true;
    };
  }, [initial.pinCode, initial.pinHash]);

  // Track online/offline connectivity status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Keep "today" up to date across midnight without moving existing tasks
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextTodayIso = getIsoDateKey(new Date());
      setTodayIso((prev) => {
        if (prev === nextTodayIso) return prev;
        setWeekStartIso((ws) => (ws === prev ? nextTodayIso : ws));
        setSelectedDateIso((sel) => (sel === prev ? nextTodayIso : sel));
        return nextTodayIso;
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Reliable two-phase reminder engine (15 min before + exact start time)
  // Always triggers an in-app alert banner + optional gentle chime, and uses Service Worker showNotification for Android/PWA.
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const currentTodayIso = getIsoDateKey(now);
      if (notifiedDayRef.current !== currentTodayIso) {
        notifiedDayRef.current = currentTodayIso;
        notifiedIdsRef.current = loadFiredReminderKeys(currentTodayIso);
      }

      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      for (const task of tasks) {
        if (!task.reminder || !task.time) continue;
        if (!taskOccursOnDate(task, currentTodayIso, currentTodayIso)) continue;
        const doneToday = isRepeatingTask(task.repeat)
          ? Boolean(completedOccurrences[`${task.id}:${currentTodayIso}`])
          : task.done;
        if (doneToday) continue;

        const [hRaw, mRaw] = task.time.split(':');
        const h = parseInt(hRaw ?? '', 10);
        const m = parseInt(mRaw ?? '', 10);
        if (Number.isNaN(h) || Number.isNaN(m)) continue;

        const taskMinutes = h * 60 + m;
        const diff = taskMinutes - nowMinutes;

        let phase: '15m' | 'now' | null = null;
        if (diff <= 0 && diff >= -2) {
          phase = 'now';
        } else if (diff > 0 && diff <= 15) {
          phase = '15m';
        }
        if (!phase) continue;

        const noticeKey = `${currentTodayIso}:${task.id}:${task.time}:${phase}`;
        if (notifiedIdsRef.current.has(noticeKey)) continue;

        notifiedIdsRef.current.add(noticeKey);
        saveFiredReminderKeys(currentTodayIso, notifiedIdsRef.current);

        const body =
          phase === 'now'
            ? lang === 'am'
              ? `አሁን: ${task.title}`
              : `Starting now: ${task.title}`
            : lang === 'am'
              ? `በ${diff} ደቂቃ ውስጥ: ${task.title}`
              : `In ${diff} min: ${task.title}`;

        setActiveReminder({
          key: noticeKey,
          taskId: task.id,
          title: task.title,
          timeLabel: formatTimeDisplay(task.time),
          body,
        });
        playGentleChime();

        if (notificationsEnabled && getNotificationPermission() === 'granted') {
          void showSystemNotification('Handwritten Planner', body, noticeKey);
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 10000);
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkReminders();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [completedOccurrences, lang, notificationsEnabled, tasks]);

  // Track Firebase authentication readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Attach Firestore profile load + offline-first non-destructive real-time listeners once authenticated
  useEffect(() => {
    if (!authReady || !user || !pinHash) return;

    let cancelled = false;
    let unsubData: (() => void) | null = null;
    let pendingTasks = false;
    let pendingJournal = false;
    let pendingReflections = false;
    const syncPendingFlag = () => {
      setHasPendingWrites(pendingTasks || pendingJournal || pendingReflections);
    };

    const localCache = loadInitialState();
    const preSignInTasks = migrateTasksWithIsoDates(
      localTasksRef.current,
      getIsoDateKey(new Date())
    );
    const preSignInJournal = localJournalRef.current;
    const preSignInReflections = localReflectionsRef.current;

    const connectCloud = async () => {
      try {
        const prefs = await ensureUserProfile(user, {
          displayName: user.displayName || 'Planner user',
          theme: localCache.theme ?? theme,
          design: localCache.design ?? design,
          lang: localCache.lang ?? lang,
          calendar: localCache.calendar ?? calendar,
          privacyEnabled: localCache.privacyEnabled ?? privacyEnabled,
          pinHash,
          reflectionTime: localCache.reflectionTime ?? reflectionTime,
          weeklyScores: localCache.weeklyScores ?? weeklyScores,
        });

        if (cancelled) return;
        setTheme(prefs.theme);
        setDesign(prefs.design);
        setLang(prefs.lang);
        setCalendar(prefs.calendar);
        setPrivacyEnabled(prefs.privacyEnabled);
        setPinHash(prefs.pinHash);
        setReflectionTime(prefs.reflectionTime);
        setWeeklyScores(prefs.weeklyScores);

        if (prefs.privacyEnabled && !hasCloudLockedRef.current) {
          hasCloudLockedRef.current = true;
          setIsLocked(true);
        }

        cloudInitializedRef.current = true;

        unsubData = subscribeUserPlannerData(user.uid, {
          onTasks: (remoteTasks, meta) => {
            if (cancelled) return;
            pendingTasks = meta.hasPendingWrites;
            syncPendingFlag();
            remoteIdsRef.current.tasks = new Set(remoteTasks.map((t) => t.id));
            const cloudIsEmpty =
              remoteTasks.length === 0 &&
              remoteIdsRef.current.journal.size === 0 &&
              remoteIdsRef.current.reflections.size === 0;
            const { merged, unsyncedLocal: extra } = mergeById(
              remoteTasks,
              preSignInTasks,
              STARTER_TASK_IDS,
              cloudIsEmpty
            );
            setTasks(merged);
            setUnsyncedLocal((prev) => ({ ...prev, tasks: extra }));
          },
          onJournalEntries: (remoteEntries, meta) => {
            if (cancelled) return;
            pendingJournal = meta.hasPendingWrites;
            syncPendingFlag();
            remoteIdsRef.current.journal = new Set(remoteEntries.map((e) => e.id));
            const cloudIsEmpty =
              remoteIdsRef.current.tasks.size === 0 &&
              remoteEntries.length === 0 &&
              remoteIdsRef.current.reflections.size === 0;
            const { merged, unsyncedLocal: extra } = mergeById(
              remoteEntries,
              preSignInJournal,
              STARTER_JOURNAL_IDS,
              cloudIsEmpty
            );
            setJournalEntries(merged);
            setUnsyncedLocal((prev) => ({ ...prev, journalEntries: extra }));
          },
          onReflections: (remoteReflections, meta) => {
            if (cancelled) return;
            pendingReflections = meta.hasPendingWrites;
            syncPendingFlag();
            remoteIdsRef.current.reflections = new Set(remoteReflections.map((r) => r.id));
            const cloudIsEmpty =
              remoteIdsRef.current.tasks.size === 0 &&
              remoteIdsRef.current.journal.size === 0 &&
              remoteReflections.length === 0;
            const { merged, unsyncedLocal: extra } = mergeById(
              remoteReflections,
              preSignInReflections,
              STARTER_REFLECTION_IDS,
              cloudIsEmpty
            );
            setReflections(merged);
            setUnsyncedLocal((prev) => ({ ...prev, reflections: extra }));
          },
        });
      } catch (err) {
        console.error('Cloud sync setup error:', err);
        if (!cancelled) {
          showToast(
            navigator.onLine
              ? 'Cloud sync unavailable right now'
              : 'Offline — showing local saved data'
          );
        }
      }
    };

    void connectCloud();

    return () => {
      cancelled = true;
      cloudInitializedRef.current = false;
      if (unsubData) unsubData();
    };
    // Run when auth user changes or initial pinHash becomes ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, Boolean(pinHash)]);

  // Sync theme & lang attributes on <html> for screen readers & CSS variables
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Persist per-occurrence completion map for repeating tasks
  useEffect(() => {
    try {
      window.localStorage.setItem(
        COMPLETED_OCCURRENCES_KEY,
        JSON.stringify(completedOccurrences)
      );
    } catch {
      // Ignore storage errors silently
    }
  }, [completedOccurrences]);

  // Persist hashed local cache when Offline Backup is ON; remove cache when turned OFF
  useEffect(() => {
    if (!offlineBackup) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors silently
      }
      return;
    }
    if (!pinHash) return;

    try {
      const payload: StoredState = {
        tasks,
        journalEntries,
        reflections,
        weeklyScores,
        theme,
        design,
        lang,
        calendar,
        offlineBackup,
        privacyEnabled,
        pinHash,
        reflectionTime,
        notificationsEnabled,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [
    tasks,
    journalEntries,
    reflections,
    weeklyScores,
    theme,
    design,
    lang,
    calendar,
    offlineBackup,
    privacyEnabled,
    pinHash,
    reflectionTime,
    notificationsEnabled,
  ]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, undo = false) => {
    setToast({ message, undo });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, undo ? 4800 : 2400);
  };

  const handleSignIn = async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in · Cloud sync active');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sign-in cancelled';
      if (!message.includes('popup-closed-by-user')) {
        showToast('Could not sign in with Google');
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (cloudBusy) return;
    setCloudBusy(true);
    try {
      await signOut(auth);
      setUnsyncedLocal({ tasks: [], journalEntries: [], reflections: [] });
      setHasPendingWrites(false);
      hasCloudLockedRef.current = false;
      showToast('Signed out · Using local browser storage');
    } catch {
      showToast('Could not sign out right now');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadLocal = async () => {
    if (!user || cloudBusy) return;
    const total =
      unsyncedLocal.tasks.length +
      unsyncedLocal.journalEntries.length +
      unsyncedLocal.reflections.length;
    if (total === 0) return;
    setCloudBusy(true);
    try {
      const uploadedCount = await uploadLocalDataToCloud(
        user.uid,
        unsyncedLocal.tasks,
        unsyncedLocal.journalEntries,
        unsyncedLocal.reflections
      );
      setUnsyncedLocal({ tasks: [], journalEntries: [], reflections: [] });
      showToast(`Synced ${uploadedCount} items to your account`);
    } catch {
      showToast('Failed to sync local items');
    } finally {
      setCloudBusy(false);
    }
  };

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    if (tab !== 'add') {
      setEditingTaskId(null);
    }
    mainScrollRef.current?.scrollTo({ top: 0 });
  };

  const handleToggleLanguage = () => {
    setLang((prev) => {
      const next = prev === 'en' ? 'am' : 'en';
      showToast(next === 'am' ? 'ቋንቋ: አማርኛ' : 'Language: English');
      if (user) void updateCloudPrefs(user.uid, { lang: next });
      return next;
    });
  };

  const handleSetCalendar = (next: CalendarMode) => {
    setCalendar(next);
    if (user) void updateCloudPrefs(user.uid, { calendar: next });
  };

  const handleSetDesign = (next: DesignMode) => {
    setDesign(next);
    showToast(next === 1 ? 'Modern Planner layout' : 'Artisanal Journal layout');
    if (user) void updateCloudPrefs(user.uid, { design: next });
  };

  const handleSetTheme = (next: ThemeId) => {
    setTheme(next);
    showToast(`Theme: ${next.charAt(0).toUpperCase() + next.slice(1)}`);
    if (user) void updateCloudPrefs(user.uid, { theme: next });
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('In-app reminders active (system notifications unsupported)');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = Notification.permission;
      }
    }
    setNotificationPermission(perm);

    if (perm === 'granted') {
      setNotificationsEnabled(true);
      showToast('Phone & browser reminders enabled');
    } else {
      setNotificationsEnabled(false);
      showToast('Blocked in browser — in-app alerts will still show');
    }
  };

  const handleToggleNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('In-app reminders active (system notifications unsupported)');
      return;
    }

    if (notificationsEnabled && Notification.permission === 'granted') {
      setNotificationsEnabled(false);
      showToast('System notifications paused (in-app alerts remain active)');
      return;
    }

    await handleRequestNotificationPermission();
  };

  const handleSendTestReminder = () => {
    const body =
      lang === 'am'
        ? 'የሙከራ ማስታወሻ — ማሳወቂያዎች በትክክል ይሰራሉ!'
        : 'Test alert — your task reminders are working!';
    const tag = `test-${Date.now()}`;
    setActiveReminder({
      key: tag,
      title: lang === 'am' ? 'የሙከራ ማስታወሻ' : 'Test Reminder',
      timeLabel: formatTimeDisplay(
        `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`
      ),
      body,
    });
    playGentleChime();
    if (getNotificationPermission() === 'granted') {
      void showSystemNotification('Handwritten Planner', body, tag);
    }
  };

  const handleTogglePrivacyEnabled = () => {
    setPrivacyEnabled((prev) => {
      const next = !prev;
      if (user) void updateCloudPrefs(user.uid, { privacyEnabled: next });
      return next;
    });
  };

  const handleChangePin = async (nextPin: string) => {
    const nextHash = await hashPin(nextPin, 'local');
    setPinHash(nextHash);
    setPrivacyEnabled(true);
    showToast('PIN lock updated');
    if (user) void updateCloudPrefs(user.uid, { pinHash: nextHash, privacyEnabled: true });
  };

  const handleChangeReflectionTime = (nextTime: string) => {
    setReflectionTime(nextTime);
    showToast('Reflection time updated');
    if (user) void updateCloudPrefs(user.uid, { reflectionTime: nextTime });
  };

  const handleSelectDate = (isoDate: string) => {
    setSelectedDateIso(isoDate);
    // Shift visible week strip if user jumps outside current 7-day window
    const inCurrentWeek = days.some((d) => d.isoDate === isoDate);
    if (!inCurrentWeek) {
      setWeekStartIso(isoDate);
    }
  };

  const handleShiftWeek = (deltaDays: number) => {
    const nextStart = addDaysIso(weekStartIso, deltaDays);
    setWeekStartIso(nextStart);
    setSelectedDateIso((prev) => addDaysIso(prev, deltaDays));
  };

  const handleJumpToday = () => {
    setWeekStartIso(todayIso);
    setSelectedDateIso(todayIso);
  };

  const handleToggleDone = (id: string, occurrenceIso?: string) => {
    const existingTask = tasks.find((t) => t.id === id);
    if (!existingTask) return;

    // For repeating tasks, toggle completion only for that specific day so future weeks stay open
    if (isRepeatingTask(existingTask.repeat)) {
      const targetIso = isValidIsoDate(occurrenceIso) ? occurrenceIso : selectedDateIso;
      const key = `${id}:${targetIso}`;
      setCompletedOccurrences((prev) => {
        const next = { ...prev };
        if (next[key]) {
          delete next[key];
        } else {
          next[key] = true;
        }
        return next;
      });
      return;
    }

    const nextDone = !existingTask.done;
    const nowMs = Date.now();
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: nextDone, updatedAtMs: nowMs } : t))
    );
    if (user && !unsyncedLocal.tasks.some((t) => t.id === id)) {
      void patchCloudTask(user.uid, id, { done: nextDone }).catch(() => {
        showToast('Saved offline — will sync when online');
      });
    }
  };

  const handleMoveTaskToDate = (id: string, targetIso: string) => {
    const existingTask = tasks.find((t) => t.id === id);
    if (!existingTask || !isValidIsoDate(targetIso)) return;
    const targetDay = buildPlannerDayFromIso(targetIso, todayIso);
    const nowMs = Date.now();
    showToast(
      targetIso === todayIso
        ? lang === 'am'
          ? 'ወደ ዛሬ ተዛውሯል'
          : 'Moved to today'
        : `Moved to ${calendar === 'eth' ? targetDay.ethLabel : targetDay.gregLabel}`
    );
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              isoDate: targetIso,
              dayOffset: diffDaysIso(todayIso, targetIso),
              updatedAtMs: nowMs,
            }
          : t
      )
    );
    if (user && !unsyncedLocal.tasks.some((t) => t.id === id)) {
      void patchCloudTask(user.uid, id, { isoDate: targetIso }).catch(() => {
        showToast('Saved offline — will sync when online');
      });
    }
  };

  const handleDeleteTask = (id: string) => {
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const wasLocalOnly = unsyncedLocal.tasks.some((t) => t.id === id);
    lastDeletedRef.current = { kind: 'task', item: tasks[idx], index: idx };
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (wasLocalOnly) {
      setUnsyncedLocal((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
    }
    showToast('Task deleted', true);
    if (user && !wasLocalOnly) {
      void deleteCloudTask(user.uid, id).catch(() => {
        showToast('Deleted locally — will sync when online');
      });
    }
  };

  const handleDeleteJournalEntry = (id: string) => {
    const idx = journalEntries.findIndex((e) => e.id === id);
    if (idx === -1) return;
    lastDeletedRef.current = { kind: 'journal', item: journalEntries[idx], index: idx };
    setJournalEntries((prev) => prev.filter((item) => item.id !== id));
    showToast('Journal page deleted', true);
    if (user) void deleteCloudJournalEntry(user.uid, id);
  };

  const handleDeleteReflection = (id: string) => {
    const idx = reflections.findIndex((r) => r.id === id);
    if (idx === -1) return;
    lastDeletedRef.current = { kind: 'reflection', item: reflections[idx], index: idx };
    setReflections((prev) => prev.filter((item) => item.id !== id));
    showToast('Reflection deleted', true);
    if (user) void deleteCloudReflection(user.uid, id);
  };

  const handleUndoDelete = () => {
    const deleted = lastDeletedRef.current;
    if (!deleted) return;
    if (deleted.kind === 'task') {
      setTasks((prev) => {
        const copy = [...prev];
        copy.splice(Math.min(deleted.index, copy.length), 0, deleted.item);
        return copy;
      });
      if (user) void saveCloudTask(user.uid, deleted.item, true);
    } else if (deleted.kind === 'journal') {
      setJournalEntries((prev) => {
        const copy = [...prev];
        copy.splice(Math.min(deleted.index, copy.length), 0, deleted.item);
        return copy;
      });
      if (user) void saveCloudJournalEntry(user.uid, deleted.item, true);
    } else if (deleted.kind === 'reflection') {
      setReflections((prev) => {
        const copy = [...prev];
        copy.splice(Math.min(deleted.index, copy.length), 0, deleted.item);
        return copy;
      });
      if (user) void saveCloudReflection(user.uid, deleted.item, true);
    }
    lastDeletedRef.current = null;
    setToast(null);
  };

  const handleEditTask = (id: string) => {
    setEditingTaskId(id);
    setActiveTab('add');
  };

  const handleSaveTask = (payload: Omit<TaskItem, 'id' | 'done'>, editingId?: string) => {
    const safeIso = isValidIsoDate(payload.isoDate)
      ? payload.isoDate
      : addDaysIso(todayIso, Math.round(payload.dayOffset || 0));
    const safeDay = buildPlannerDayFromIso(safeIso, todayIso);
    const nowMs = Date.now();

    if (editingId) {
      const existingTask = tasks.find((t) => t.id === editingId);
      const updatedTask: TaskItem = {
        ...payload,
        isoDate: safeIso,
        dayOffset: safeDay.offset,
        id: editingId,
        done: existingTask?.done ?? false,
        updatedAtMs: nowMs,
      };
      // Allow re-notifying if user changed time or date
      for (const key of Array.from(notifiedIdsRef.current)) {
        if (key.includes(`:${editingId}:`)) {
          notifiedIdsRef.current.delete(key);
        }
      }
      saveFiredReminderKeys(todayIso, notifiedIdsRef.current);

      setTasks((prev) => prev.map((t) => (t.id === editingId ? updatedTask : t)));
      if (user) {
        const isLocalOnly = unsyncedLocal.tasks.some((t) => t.id === editingId);
        void saveCloudTask(user.uid, updatedTask, isLocalOnly).catch(() => {
          showToast('Saved offline — will sync when online');
        });
        if (isLocalOnly) {
          setUnsyncedLocal((prev) => ({
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== editingId),
          }));
        }
      }
      showToast('Task updated');
    } else {
      const created: TaskItem = {
        ...payload,
        isoDate: safeIso,
        dayOffset: safeDay.offset,
        id: `t${Date.now()}`,
        done: false,
        updatedAtMs: nowMs,
      };
      setTasks((prev) => [created, ...prev]);
      if (user) {
        void saveCloudTask(user.uid, created, true).catch(() => {
          showToast('Saved offline — will sync when online');
        });
      }
      showToast(
        `Planned for ${calendar === 'eth' ? safeDay.ethLabel : safeDay.gregLabel}`
      );
    }
    setEditingTaskId(null);
    handleSelectDate(safeIso);
    setActiveTab('planner');
  };

  const handleSaveReflection = (
    mood: MoodName,
    score: number,
    text: string,
    sketchDataUrl?: string,
    editingId?: string
  ) => {
    const today = new Date();
    const todayDay = days[0];
    const todayIso = getIsoDateKey(today);
    const weekdayIndex = getMondayWeekdayIndex(today);
    const nextScores = [...weeklyScores];
    nextScores[weekdayIndex] = score;

    if (editingId) {
      const existing = reflections.find((item) => item.id === editingId);
      if (!existing) return;
      const updated: ReflectionItem = {
        ...existing,
        mood,
        score,
        text,
        sketchDataUrl,
      };
      setReflections((prev) => prev.map((item) => (item.id === editingId ? updated : item)));
      if (existing.isoDate === todayIso) {
        setWeeklyScores(nextScores);
        if (user) void updateCloudPrefs(user.uid, { weeklyScores: nextScores });
      }
      if (user) void saveCloudReflection(user.uid, updated, false);
      showToast(`Reflection updated (${mood} · ${score}/5)`);
      return;
    }

    const entry: ReflectionItem = {
      id: `r${Date.now()}`,
      dateLabel: formatDualDateLabel(todayDay, calendar),
      isoDate: todayIso,
      mood,
      score,
      text,
      sketchDataUrl,
    };
    setReflections((prev) => [entry, ...prev]);
    setWeeklyScores(nextScores);
    if (user) {
      void saveCloudReflection(user.uid, entry, true);
      void updateCloudPrefs(user.uid, { weeklyScores: nextScores });
    }
    showToast(`Reflection saved (${mood} · ${score}/5)`);
  };

  const handleSaveJournalEntry = (
    title: string,
    text: string,
    sketchDataUrl?: string,
    editingId?: string
  ) => {
    if (editingId) {
      const existing = journalEntries.find((item) => item.id === editingId);
      if (!existing) return;
      const updated: JournalEntry = {
        ...existing,
        title,
        text,
        sketchDataUrl,
      };
      setJournalEntries((prev) => prev.map((item) => (item.id === editingId ? updated : item)));
      if (user) void saveCloudJournalEntry(user.uid, updated, false);
      showToast('Journal page updated');
      return;
    }

    const activeDay =
      days.find((d) => d.isoDate === selectedDateIso) ??
      buildPlannerDayFromIso(selectedDateIso, todayIso);
    const entry: JournalEntry = {
      id: `j${Date.now()}`,
      title,
      dateLabel: formatDualDateLabel(activeDay, calendar),
      isoDate: activeDay.isoDate,
      text,
      sketchDataUrl,
    };
    setJournalEntries((prev) => [entry, ...prev]);
    if (user) void saveCloudJournalEntry(user.uid, entry, true);
    showToast('Journal page saved');
  };

  const editingTask = editingTaskId
    ? tasks.find((task) => task.id === editingTaskId) ?? null
    : null;

  const unsyncedLocalCount =
    unsyncedLocal.tasks.length +
    unsyncedLocal.journalEntries.length +
    unsyncedLocal.reflections.length;
  const hasLocalSnapshotToUpload = Boolean(user && unsyncedLocalCount > 0);
  const selectedDayIndex = Math.max(
    0,
    days.findIndex((d) => d.isoDate === selectedDateIso)
  );

  const navItems: Array<{ id: TabId; label: string; Icon: React.ElementType }> = [
    { id: 'planner', label: dict.navPlanner, Icon: CalendarDays },
    { id: 'add', label: dict.navAdd, Icon: PlusCircle },
    { id: 'write', label: dict.navWrite, Icon: PenLine },
    { id: 'reflection', label: dict.navReflect, Icon: Moon },
    { id: 'insights', label: dict.navInsights, Icon: BarChart3 },
  ];

  const spiralRings = Array.from({ length: 9 });

  const renderActiveView = () => (
    <>
      {activeTab === 'planner' && (
        <PlannerView
          lang={lang}
          calendar={calendar}
          design={design}
          days={days}
          todayIso={todayIso}
          selectedDateIso={selectedDateIso}
          searchQuery={searchQuery}
          tasks={tasks}
          completedOccurrences={completedOccurrences}
          onToggleLanguage={handleToggleLanguage}
          onSetCalendar={handleSetCalendar}
          onSelectDate={handleSelectDate}
          onShiftWeek={handleShiftWeek}
          onJumpToday={handleJumpToday}
          onSearchChange={setSearchQuery}
          onQuickAdd={() => switchTab('add')}
          onToggleDone={handleToggleDone}
          onEditTask={handleEditTask}
          onMoveTaskToDate={handleMoveTaskToDate}
          onDeleteTask={handleDeleteTask}
        />
      )}
      {activeTab === 'add' && (
        <AddTaskView
          lang={lang}
          calendar={calendar}
          todayIso={todayIso}
          selectedDateIso={selectedDateIso}
          editingTask={editingTask}
          notificationPermission={notificationPermission}
          onRequestNotificationPermission={() => void handleRequestNotificationPermission()}
          onSave={handleSaveTask}
          onCancelEdit={() => switchTab('planner')}
        />
      )}
      {activeTab === 'write' && (
        <WriteJournalView
          lang={lang}
          calendar={calendar}
          theme={theme}
          days={days}
          selectedDayOffset={selectedDayIndex}
          entries={journalEntries}
          onSaveEntry={handleSaveJournalEntry}
          onDeleteEntry={handleDeleteJournalEntry}
        />
      )}
      {activeTab === 'reflection' && (
        <ReflectionView
          lang={lang}
          theme={theme}
          reflectionTime={reflectionTime}
          onOpenSettings={() => switchTab('insights')}
          reflections={reflections}
          onSaveReflection={handleSaveReflection}
          onDeleteReflection={handleDeleteReflection}
        />
      )}
      {activeTab === 'insights' && (
        <InsightsView
          lang={lang}
          theme={theme}
          design={design}
          onSetDesign={handleSetDesign}
          weeklyScores={weeklyScores}
          reflectionTime={reflectionTime}
          onChangeReflectionTime={handleChangeReflectionTime}
          notificationsEnabled={notificationsEnabled}
          notificationPermission={notificationPermission}
          onToggleNotifications={() => void handleToggleNotifications()}
          onTestReminder={handleSendTestReminder}
          offlineBackup={offlineBackup}
          privacyEnabled={privacyEnabled}
          currentPinHash={pinHash}
          isDefaultPin={isDefaultPin}
          user={user}
          authReady={authReady}
          cloudBusy={cloudBusy}
          isOnline={isOnline}
          hasPendingWrites={hasPendingWrites}
          unsyncedLocalCount={unsyncedLocalCount}
          hasLocalSnapshotToUpload={hasLocalSnapshotToUpload}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onUploadLocal={() => void handleUploadLocal()}
          onSetTheme={handleSetTheme}
          onToggleOfflineBackup={() => setOfflineBackup((prev) => !prev)}
          onTogglePrivacyEnabled={handleTogglePrivacyEnabled}
          onLockNow={() => setIsLocked(true)}
          onChangePin={(next) => void handleChangePin(next)}
        />
      )}
    </>
  );

  return (
    <div
      className={`min-h-screen transition-colors ${design === 2 ? 'design-2' : 'design-1'}`}
      style={{ backgroundColor: 'var(--app-canvas)', color: 'var(--app-text)' }}
    >
      <a href="#main-content" className="skip-link">
        Skip to planner content
      </a>

      {/* Clean Single-Row Top Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--app-nav-bg)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1: Brand Title */}
          <span className="truncate whitespace-nowrap text-base font-bold tracking-tight shrink-0">
            Handwritten Planner
          </span>

          {/* Zone 2: Viewport Mode Controls */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            <div
              role="group"
              aria-label="Preview viewport"
              className="flex items-center gap-1 rounded-lg border p-0.5"
              style={{
                backgroundColor: 'var(--app-surface-alt)',
                borderColor: 'var(--app-border)',
              }}
            >
              <button
                type="button"
                aria-pressed={viewportMode === 'responsive'}
                onClick={() => setViewportMode('responsive')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap"
                style={
                  viewportMode === 'responsive'
                    ? { backgroundColor: 'var(--app-surface)', color: 'var(--app-text)' }
                    : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                }
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                Workspace
              </button>
              <button
                type="button"
                aria-pressed={viewportMode === 'mobile'}
                onClick={() => setViewportMode('mobile')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap"
                style={
                  viewportMode === 'mobile'
                    ? { backgroundColor: 'var(--app-surface)', color: 'var(--app-text)' }
                    : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                }
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Mobile
              </button>
            </div>
          </div>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => setShowAuditDrawer((prev) => !prev)}
            aria-expanded={showAuditDrawer}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap shrink-0"
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-on-accent)',
            }}
          >
            <Contrast className="h-4 w-4" aria-hidden="true" />
            <span>{showAuditDrawer ? 'Hide audit' : 'A11y audit'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="mx-auto max-w-[1380px] px-4 py-4 sm:px-6 lg:py-6">
        {viewportMode === 'mobile' ? (
          <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-start lg:justify-center">
            <div
              className="flex h-[min(780px,calc(100vh-116px))] min-h-[600px] w-full max-w-[410px] flex-col overflow-hidden rounded-[40px] border-[8px] shadow-xl"
              style={{
                backgroundColor: 'var(--app-bg)',
                borderColor: '#1e1c1a',
              }}
            >
              {design === 2 && (
                <div
                  className="flex justify-around border-b border-dashed px-4 py-2"
                  style={{ borderColor: 'var(--app-control-border)' }}
                  aria-hidden="true"
                >
                  {spiralRings.map((_, i) => (
                    <span key={i} className="spiral-ring" />
                  ))}
                </div>
              )}

              <main
                id="main-content"
                ref={mainScrollRef}
                className="app-scroll flex-1 overflow-y-auto px-4 py-4 pb-6"
              >
                {renderActiveView()}
              </main>

              <nav
                aria-label="Primary planner navigation"
                className="grid grid-cols-5 border-t px-1 py-1.5"
                style={{
                  backgroundColor: 'var(--app-nav-bg)',
                  borderColor: 'var(--app-border)',
                }}
              >
                {navItems.map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => switchTab(id)}
                      className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition-colors"
                      style={{
                        color: active ? 'var(--app-accent)' : 'var(--app-muted)',
                        fontWeight: active ? 700 : 500,
                      }}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {showAuditDrawer && (
              <div className="w-full max-w-[520px] lg:max-h-[calc(100vh-116px)] lg:overflow-hidden">
                <AuditPanel
                  theme={theme}
                  onSetTheme={handleSetTheme}
                  onClose={() => setShowAuditDrawer(false)}
                />
              </div>
            )}
          </div>
        ) : (
          <div
            className={`grid gap-6 pb-20 lg:pb-0 ${
              showAuditDrawer
                ? 'lg:grid-cols-[200px_minmax(0,1fr)_400px]'
                : 'lg:grid-cols-[220px_minmax(0,1fr)]'
            }`}
          >
            {/* Desktop Left Sidebar Nav + Quick Account Control */}
            <aside className="hidden lg:flex flex-col gap-3 self-start sticky top-20">
              <nav
                aria-label="Primary planner navigation"
                className="flex flex-col gap-1.5 rounded-2xl border p-3"
                style={{
                  backgroundColor: 'var(--app-surface)',
                  borderColor: 'var(--app-border)',
                }}
              >
                {navItems.map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => switchTab(id)}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3.5 text-sm transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--app-accent-soft)',
                              color: 'var(--app-accent)',
                              fontWeight: 700,
                            }
                          : {
                              backgroundColor: 'transparent',
                              color: 'var(--app-muted)',
                              fontWeight: 500,
                            }
                      }
                    >
                      <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>

              <div
                className="space-y-2 rounded-2xl border p-3.5 text-xs"
                style={{
                  backgroundColor: 'var(--app-surface)',
                  borderColor: 'var(--app-border)',
                }}
              >
                {user ? (
                  <>
                    <div
                      className="flex items-center gap-1.5 font-semibold"
                      style={{ color: 'var(--app-success)' }}
                    >
                      <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{lang === 'am' ? 'ደመና ተመሳስሏል' : 'Cloud synced'}</span>
                    </div>
                    <p className="truncate" style={{ color: 'var(--app-muted)' }}>
                      {user.email}
                    </p>
                    <button
                      type="button"
                      onClick={() => switchTab('insights')}
                      className="min-h-[36px] w-full rounded-lg border px-2.5 text-xs font-semibold"
                      style={{
                        borderColor: 'var(--app-control-border)',
                        color: 'var(--app-text)',
                      }}
                    >
                      {lang === 'am' ? 'የመለያ ቅንብር' : 'Account settings'}
                    </button>
                  </>
                ) : (
                  <>
                    <p style={{ color: 'var(--app-muted)' }}>
                      {lang === 'am'
                        ? 'በስልክ እና በኮምፒዩተር ለማመሳሰል ይግቡ።'
                        : 'Sign in to sync across your phone and desktop.'}
                    </p>
                    <button
                      type="button"
                      disabled={!authReady || cloudBusy}
                      onClick={() => void handleSignIn()}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--app-accent)',
                        color: 'var(--app-on-accent)',
                      }}
                    >
                      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      {lang === 'am' ? 'ይግቡ' : 'Sign in'}
                    </button>
                  </>
                )}
              </div>
            </aside>

            {/* Primary Planner Canvas */}
            <main
              id="main-content"
              ref={mainScrollRef}
              className="overflow-hidden rounded-3xl border shadow-sm"
              style={{
                backgroundColor: 'var(--app-bg)',
                borderColor: 'var(--app-border)',
              }}
            >
              {design === 2 && (
                <div
                  className="flex justify-around border-b border-dashed px-6 py-2.5"
                  style={{ borderColor: 'var(--app-control-border)' }}
                  aria-hidden="true"
                >
                  {spiralRings.map((_, i) => (
                    <span key={i} className="spiral-ring" />
                  ))}
                </div>
              )}

              <div className="p-5 sm:p-7">{renderActiveView()}</div>
            </main>

            {showAuditDrawer && (
              <div className="self-start lg:sticky lg:top-20 lg:max-h-[calc(100vh-100px)] lg:overflow-hidden">
                <AuditPanel
                  theme={theme}
                  onSetTheme={handleSetTheme}
                  onClose={() => setShowAuditDrawer(false)}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fixed Bottom Navigation for small viewports in responsive mode */}
      {viewportMode === 'responsive' && (
        <nav
          aria-label="Primary planner navigation"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t px-1 py-1 backdrop-blur-md lg:hidden"
          style={{
            backgroundColor: 'var(--app-nav-bg)',
            borderColor: 'var(--app-border)',
          }}
        >
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => switchTab(id)}
                className="flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition-colors"
                style={{
                  color: active ? 'var(--app-accent)' : 'var(--app-muted)',
                  fontWeight: active ? 700 : 500,
                }}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Accessible Live Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="toast-enter fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg whitespace-nowrap"
          style={{
            backgroundColor: 'var(--app-toast-bg)',
            color: 'var(--app-toast-text)',
          }}
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="min-h-[32px] underline font-bold"
              style={{ color: 'var(--app-toast-action)' }}
            >
              {dict.undo}
            </button>
          )}
        </div>
      )}

      {/* In-App Task Reminder Alert Banner (works even when OS notifications are blocked) */}
      {activeReminder && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label={activeReminder.title}
          className="fixed inset-x-3 top-16 z-50 mx-auto max-w-md rounded-2xl border p-4 shadow-xl"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-accent)',
            color: 'var(--app-text)',
          }}
        >
          <div className="flex items-start gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-on-accent)',
              }}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold tabular-nums" style={{ color: 'var(--app-accent)' }}>
                {dict.reminderLabel} · {activeReminder.timeLabel}
              </div>
              <p className="mt-0.5 text-sm font-semibold">{activeReminder.body}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {activeReminder.taskId && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeReminder.taskId) handleToggleDone(activeReminder.taskId, todayIso);
                      setActiveReminder(null);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--app-accent)',
                      color: 'var(--app-on-accent)',
                    }}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {dict.markDone}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveReminder(null)}
                  className="min-h-[36px] rounded-lg border px-3 text-xs font-semibold"
                  style={{
                    borderColor: 'var(--app-control-border)',
                    color: 'var(--app-text)',
                  }}
                >
                  {dict.dismiss}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveReminder(null)}
              aria-label={dict.dismiss}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              style={{ color: 'var(--app-muted)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Offline State Banner */}
      <OfflineIndicator lang={lang} />

      {/* Accessible Privacy Lock Dialog */}
      <LockModal
        open={isLocked}
        lang={lang}
        expectedPinHash={pinHash}
        isDefaultPin={isDefaultPin}
        onUnlock={() => setIsLocked(false)}
      />
    </div>
  );
}
