import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  CalendarDays,
  Cloud,
  Contrast,
  LogIn,
  Monitor,
  Moon,
  PenLine,
  PlusCircle,
  Smartphone,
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
  buildPlannerDays,
  formatDualDateLabel,
  getIsoDateKey,
  getMondayWeekdayIndex,
} from './utils/ethiopianCalendar';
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

function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export default function App() {
  const initialRef = useRef<Partial<StoredState>>(loadInitialState());
  const initial = initialRef.current;

  const [days, setDays] = useState<PlannerDay[]>(() => buildPlannerDays());
  const [design, setDesign] = useState<DesignMode>(initial.design ?? 1);
  const [theme, setTheme] = useState<ThemeId>(initial.theme ?? 'warm');
  const [lang, setLang] = useState<Language>(initial.lang ?? 'en');
  const [calendar, setCalendar] = useState<CalendarMode>(initial.calendar ?? 'eth');
  const [viewportMode, setViewportMode] = useState<ViewportMode>('responsive');
  const [activeTab, setActiveTab] = useState<TabId>('planner');
  const [selectedDayOffset, setSelectedDayOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks ?? INITIAL_TASKS);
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
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    initial.notificationsEnabled ?? false
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());

  // Lock immediately on page reload when privacy lock is armed
  const [isLocked, setIsLocked] = useState<boolean>(Boolean(initial.privacyEnabled));
  const [showAuditDrawer, setShowAuditDrawer] = useState<boolean>(false);

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [localSnapshot, setLocalSnapshot] = useState<{
    tasks: TaskItem[];
    journalEntries: JournalEntry[];
    reflections: ReflectionItem[];
  } | null>(null);
  const [cloudEmpty, setCloudEmpty] = useState(false);

  const [toast, setToast] = useState<{ message: string; undo?: boolean } | null>(null);
  const lastDeletedRef = useRef<DeletedRecord | null>(null);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const hasCloudLockedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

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

  // Keep live 7-day calendar strip up to date across midnight
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextDays = buildPlannerDays();
      setDays((prev) => (prev[0]?.isoDate === nextDays[0]?.isoDate ? prev : nextDays));
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Schedule real browser Notification reminders 15 minutes before today's tasks
  useEffect(() => {
    if (!notificationsEnabled || notificationPermission !== 'granted') return;

    const checkReminders = () => {
      const now = new Date();
      const todayKey = getIsoDateKey(now);
      const nowMinutes = now.getHours() * 60 + now.getMinutes();

      for (const task of tasks) {
        if (task.dayOffset !== 0 || task.done || !task.reminder || !task.time) continue;
        const [hRaw, mRaw] = task.time.split(':');
        const h = parseInt(hRaw ?? '', 10);
        const m = parseInt(mRaw ?? '', 10);
        if (Number.isNaN(h) || Number.isNaN(m)) continue;

        const taskMinutes = h * 60 + m;
        const diff = taskMinutes - nowMinutes;
        const noticeKey = `${todayKey}:${task.id}:${task.time}`;
        if (diff >= 0 && diff <= 15 && !notifiedIdsRef.current.has(noticeKey)) {
          notifiedIdsRef.current.add(noticeKey);
          try {
            new Notification('Handwritten Planner', {
              body:
                diff === 0
                  ? `Now: ${task.title}`
                  : `In ${diff} min: ${task.title}`,
            });
          } catch {
            // Ignore notification errors in restricted contexts
          }
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [notificationsEnabled, notificationPermission, tasks]);

  // Track Firebase authentication readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Attach Firestore profile load + real-time listeners once authenticated
  useEffect(() => {
    if (!authReady || !user || !pinHash) return;

    let cancelled = false;
    let unsubData: (() => void) | null = null;

    const localCache = loadInitialState();
    const cachedTasks = localCache.tasks ?? INITIAL_TASKS;
    const cachedJournal = localCache.journalEntries ?? INITIAL_JOURNAL_ENTRIES;
    const cachedReflections = localCache.reflections ?? INITIAL_REFLECTIONS;
    setLocalSnapshot({
      tasks: cachedTasks,
      journalEntries: cachedJournal,
      reflections: cachedReflections,
    });

    const connectCloud = async () => {
      try {
        const prefs = await ensureUserProfile(user, {
          displayName: user.displayName || 'Planner user',
          theme: localCache.theme ?? 'warm',
          design: localCache.design ?? 1,
          lang: localCache.lang ?? 'en',
          calendar: localCache.calendar ?? 'eth',
          privacyEnabled: localCache.privacyEnabled ?? false,
          pinHash,
          reflectionTime: localCache.reflectionTime ?? '21:00',
          weeklyScores: localCache.weeklyScores ?? INITIAL_WEEKLY_SCORES,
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

        let gotTasks = false;
        let tasksCount = 0;
        let journalCount = 0;
        let reflectionsCount = 0;

        unsubData = subscribeUserPlannerData(user.uid, {
          onTasks: (nextTasks) => {
            if (cancelled) return;
            setTasks(nextTasks);
            gotTasks = true;
            tasksCount = nextTasks.length;
            setCloudEmpty(gotTasks && tasksCount === 0 && journalCount === 0 && reflectionsCount === 0);
          },
          onJournalEntries: (nextEntries) => {
            if (cancelled) return;
            setJournalEntries(nextEntries);
            journalCount = nextEntries.length;
            setCloudEmpty(gotTasks && tasksCount === 0 && journalCount === 0 && reflectionsCount === 0);
          },
          onReflections: (nextReflections) => {
            if (cancelled) return;
            setReflections(nextReflections);
            reflectionsCount = nextReflections.length;
            setCloudEmpty(gotTasks && tasksCount === 0 && journalCount === 0 && reflectionsCount === 0);
          },
        });
      } catch (err) {
        console.error('Cloud sync setup error:', err);
        if (!cancelled) {
          showToast('Cloud sync unavailable right now');
        }
      }
    };

    void connectCloud();

    return () => {
      cancelled = true;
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
      setCloudEmpty(false);
      hasCloudLockedRef.current = false;
      showToast('Signed out · Using local browser storage');
    } catch {
      showToast('Could not sign out right now');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadLocal = async () => {
    if (!user || !localSnapshot || cloudBusy) return;
    setCloudBusy(true);
    try {
      const uploadedCount = await uploadLocalDataToCloud(
        user.uid,
        localSnapshot.tasks,
        localSnapshot.journalEntries,
        localSnapshot.reflections
      );
      setLocalSnapshot(null);
      setCloudEmpty(false);
      showToast(`Uploaded ${uploadedCount} items to your account`);
    } catch {
      showToast('Failed to upload local items');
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

  const handleToggleNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('Browser notifications not supported');
      return;
    }

    if (notificationsEnabled && Notification.permission === 'granted') {
      setNotificationsEnabled(false);
      showToast('Task reminder notifications paused');
      return;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    setNotificationPermission(perm);

    if (perm === 'granted') {
      setNotificationsEnabled(true);
      showToast('Task reminder notifications enabled');
    } else {
      setNotificationsEnabled(false);
      showToast('Notification permission denied in browser');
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

  const handleToggleDone = (id: string) => {
    const existingTask = tasks.find((t) => t.id === id);
    if (!existingTask) return;
    const nextDone = !existingTask.done;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: nextDone } : t)));
    if (user) void patchCloudTask(user.uid, id, { done: nextDone });
  };

  const handlePostponeTask = (id: string) => {
    const existingTask = tasks.find((t) => t.id === id);
    if (!existingTask) return;
    const isNextDay = existingTask.dayOffset > selectedDayOffset;
    const nextOffset = isNextDay
      ? selectedDayOffset
      : Math.min(days.length - 1, existingTask.dayOffset + 1);
    const day = days[nextOffset];
    showToast(isNextDay ? 'Moved back to selected day' : `Moved to ${day.gregLabel}`);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, dayOffset: nextOffset } : t)));
    if (user) void patchCloudTask(user.uid, id, { dayOffset: nextOffset });
  };

  const handleDeleteTask = (id: string) => {
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    lastDeletedRef.current = { kind: 'task', item: tasks[idx], index: idx };
    setTasks((prev) => prev.filter((t) => t.id !== id));
    showToast('Task deleted', true);
    if (user) void deleteCloudTask(user.uid, id);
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
    if (editingId) {
      const existingTask = tasks.find((t) => t.id === editingId);
      const updatedTask: TaskItem = {
        ...payload,
        id: editingId,
        done: existingTask?.done ?? false,
      };
      setTasks((prev) => prev.map((t) => (t.id === editingId ? updatedTask : t)));
      if (user) void saveCloudTask(user.uid, updatedTask, false);
      showToast('Task updated');
    } else {
      const created: TaskItem = {
        ...payload,
        id: `t${Date.now()}`,
        done: false,
      };
      setTasks((prev) => [created, ...prev]);
      if (user) void saveCloudTask(user.uid, created, true);
      showToast(`Planned for ${days[payload.dayOffset]?.gregLabel ?? 'selected day'}`);
    }
    setEditingTaskId(null);
    setSelectedDayOffset(payload.dayOffset);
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

    const activeDay = days[selectedDayOffset] ?? days[0];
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

  const hasLocalSnapshotToUpload = Boolean(
    user &&
      cloudEmpty &&
      localSnapshot &&
      (localSnapshot.tasks.length > 0 ||
        localSnapshot.journalEntries.length > 0 ||
        localSnapshot.reflections.length > 0)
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
          selectedDayOffset={selectedDayOffset}
          searchQuery={searchQuery}
          tasks={tasks}
          onToggleLanguage={handleToggleLanguage}
          onSetCalendar={handleSetCalendar}
          onSelectDay={setSelectedDayOffset}
          onSearchChange={setSearchQuery}
          onQuickAdd={() => switchTab('add')}
          onToggleDone={handleToggleDone}
          onEditTask={handleEditTask}
          onPostponeTask={handlePostponeTask}
          onDeleteTask={handleDeleteTask}
        />
      )}
      {activeTab === 'add' && (
        <AddTaskView
          lang={lang}
          calendar={calendar}
          days={days}
          selectedDayOffset={selectedDayOffset}
          editingTask={editingTask}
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
          selectedDayOffset={selectedDayOffset}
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
          offlineBackup={offlineBackup}
          privacyEnabled={privacyEnabled}
          currentPinHash={pinHash}
          isDefaultPin={isDefaultPin}
          user={user}
          authReady={authReady}
          cloudBusy={cloudBusy}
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
