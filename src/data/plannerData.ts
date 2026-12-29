import { buildPlannerDays, formatDualDateLabel, getIsoDateKey } from '../utils/ethiopianCalendar';
import type {
  A11yFinding,
  ContrastCheckRow,
  JournalEntry,
  Language,
  MoodName,
  PlannerDay,
  ReflectionItem,
  TaskItem,
  ThemeId,
  ThemePaletteAudit,
} from '../types/planner';

export const PLANNER_DAYS: PlannerDay[] = buildPlannerDays();

function getInitialYesterday(): PlannerDay {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return buildPlannerDays(yesterday)[0];
}

const todayDay = PLANNER_DAYS[0];
const tomorrowDay = PLANNER_DAYS[1];
const yesterdayDay = getInitialYesterday();

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 't1',
    title: 'Morning Coffee & Review',
    time: '09:00',
    dayOffset: 0,
    isoDate: todayDay.isoDate,
    repeat: '',
    people: [],
    reminder: true,
    done: true,
  },
  {
    id: 't2',
    title: 'Weekly Project Sync',
    time: '11:00',
    dayOffset: 0,
    isoDate: todayDay.isoDate,
    repeat: 'Every week',
    people: ['Sarah', 'Dawit'],
    reminder: true,
    done: false,
  },
  {
    id: 't3',
    title: 'Buy coffee beans (Mercato)',
    time: '',
    dayOffset: 0,
    isoDate: todayDay.isoDate,
    repeat: '',
    people: [],
    reminder: false,
    done: false,
  },
  {
    id: 't4',
    title: 'Family dinner & catch-up',
    time: '19:30',
    dayOffset: 0,
    isoDate: todayDay.isoDate,
    repeat: '',
    people: ['Family'],
    reminder: true,
    done: false,
  },
  {
    id: 't5',
    title: 'Draft next week goals',
    time: '10:00',
    dayOffset: 1,
    isoDate: tomorrowDay.isoDate,
    repeat: '',
    people: [],
    reminder: true,
    done: false,
  },
];

export const INITIAL_REFLECTIONS: ReflectionItem[] = [
  {
    id: 'r1',
    dateLabel: formatDualDateLabel(yesterdayDay, 'eth'),
    isoDate: getIsoDateKey(new Date(Date.now() - 86400000)),
    mood: 'Joyful',
    score: 5,
    text: 'Wrapped up the planner ideas with Sarah. Evening was quiet and peaceful.',
  },
];

export const INITIAL_JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: 'j1',
    title: 'Morning notes',
    dateLabel: formatDualDateLabel(todayDay, 'eth'),
    isoDate: todayDay.isoDate,
    text: 'Sketched ideas for the week over coffee. Focus on finishing the prototype calmly.',
  },
];

export const INITIAL_WEEKLY_SCORES = [3.2, 3.8, 4.4, 3.5, 4.7, 4.1, 4.0];

export const DEFAULT_PEOPLE = ['Sarah', 'Dawit', 'Family'];

export const MOOD_OPTIONS: Array<{
  name: MoodName;
  label: string;
  amLabel: string;
  score: number;
}> = [
  { name: 'Joyful', label: 'Joyful', amLabel: 'ደስተኛ', score: 5 },
  { name: 'Calm', label: 'Calm', amLabel: 'ሰላማዊ', score: 4 },
  { name: 'Productive', label: 'Focused', amLabel: 'ትኩረት', score: 3 },
  { name: 'Exhausted', label: 'Tired', amLabel: 'ድካም', score: 2 },
  { name: 'Challenging', label: 'Heavy', amLabel: 'ከባድ', score: 1 },
];

export const I18N: Record<
  Language,
  {
    plannerTitle: string;
    quickAdd: string;
    nextDayLabel: string;
    addTitle: string;
    editTitle: string;
    addSubtitle: string;
    save: string;
    saveChanges: string;
    cancelEdit: string;
    whatPlanning: string;
    withWho: string;
    typeMode: string;
    voiceMode: string;
    dayLabel: string;
    timeLabel: string;
    repeatLabel: string;
    once: string;
    everyDay: string;
    everyWeek: string;
    weekdays: string;
    addPersonPlaceholder: string;
    addBtn: string;
    reminderLabel: string;
    reminderDesc: string;
    titleRequiredError: string;
    todayLabel: string;
    tomorrowLabel: string;
    edit: string;
    delete: string;
    moveToToday: string;
    moveToNextDay: string;
    undo: string;
    clearInk: string;
    keyboard: string;
    draw: string;
    writeMode: string;
    savedPages: string;
    noPages: string;
    saveJournalPage: string;
    updateJournalPage: string;
    journalTitle: string;
    journalSubtitle: string;
    journalTitlePlaceholder: string;
    journalBodyPlaceholder: string;
    reflectTitle: string;
    reflectKicker: string;
    reflectSubtitle: string;
    reflectAt: string;
    whyLabel: string;
    whyPlaceholder: string;
    saveReflect: string;
    updateReflect: string;
    recentEntries: string;
    noReflections: string;
    reflectedTodayTitle: string;
    reflectedTodayBody: string;
    editTodayReflection: string;
    insightsTitle: string;
    insightsSubtitle: string;
    weeklyMoodTrend: string;
    scaleLabel: string;
    cloudSyncTitle: string;
    privacyLockTitle: string;
    offlineBackupTitle: string;
    colorThemeTitle: string;
    notificationsTitle: string;
    lockTitle: string;
    lockDesc: string;
    navPlanner: string;
    navAdd: string;
    navWrite: string;
    navReflect: string;
    navInsights: string;
    searchPlaceholder: string;
    searchLabel: string;
    emptyDay: string;
    emptySearch: string;
    anytime: string;
    reminderOn: string;
    alert15m: string;
    taskWord: string;
    tasksWord: string;
    remainingWord: string;
    prevWeek: string;
    nextWeek: string;
    jumpToDate: string;
    overdueTitle: string;
    overdueHint: string;
    moveToSelected: string;
    dismiss: string;
    markDone: string;
    enableAlerts: string;
    alertsActive: string;
    alertsBlocked: string;
    alertsUnsupported: string;
    testReminder: string;
    syncOffline: string;
    syncLocalNotice: string;
    syncNow: string;
  }
> = {
  en: {
    plannerTitle: 'Daily Planner',
    quickAdd: 'Add task',
    nextDayLabel: 'Next day preview',
    addTitle: 'New Event or Task',
    editTitle: 'Edit Event or Task',
    addSubtitle: 'Type or dictate your event — handwriting stays in your journal',
    save: 'Save',
    saveChanges: 'Save changes',
    cancelEdit: 'Cancel',
    whatPlanning: 'What are you planning?',
    withWho: 'With who?',
    typeMode: 'Type',
    voiceMode: 'Voice',
    dayLabel: 'Date',
    timeLabel: 'Time',
    repeatLabel: 'Repeat',
    once: 'One time',
    everyDay: 'Every day',
    everyWeek: 'Every week',
    weekdays: 'Weekdays',
    addPersonPlaceholder: 'Add another person...',
    addBtn: 'Add',
    reminderLabel: 'Reminder',
    reminderDesc: 'In-app and phone/browser alert 15 min before and at start time',
    titleRequiredError: 'Please enter a task title before saving.',
    todayLabel: 'Today',
    tomorrowLabel: 'Tomorrow',
    edit: 'Edit',
    delete: 'Delete',
    moveToToday: 'Move to today',
    moveToNextDay: 'Move to next day',
    undo: 'Undo',
    clearInk: 'Clear ink',
    keyboard: 'Keyboard',
    draw: 'Draw',
    writeMode: 'Write',
    savedPages: 'Saved pages',
    noPages: 'No journal pages saved yet.',
    saveJournalPage: 'Save journal page',
    updateJournalPage: 'Save changes',
    journalTitle: 'Write Journal',
    journalSubtitle: 'Write anything you want using the keyboard or by drawing on the same page',
    journalTitlePlaceholder: 'Entry title (optional)...',
    journalBodyPlaceholder: 'Write freely about anything on your mind...',
    reflectTitle: 'How did your day feel?',
    reflectKicker: 'Reflection time',
    reflectSubtitle: 'Capture your overall feeling at the end of the day',
    reflectAt: 'Reflect at',
    whyLabel: "Why? What's on your mind?",
    whyPlaceholder: 'Write freely about your day...',
    saveReflect: 'Save reflection to journal',
    updateReflect: 'Save reflection changes',
    recentEntries: 'Recent entries',
    noReflections: 'No journal reflections saved yet.',
    reflectedTodayTitle: "You've already reflected today",
    reflectedTodayBody: 'Great job checking in. You can update today’s note or review past entries below.',
    editTodayReflection: "Edit today's reflection",
    insightsTitle: 'Weekly Insights & Settings',
    insightsSubtitle: 'Your weekly mood curve and accessibility preferences',
    weeklyMoodTrend: 'Weekly mood trend',
    scaleLabel: 'Scale:',
    cloudSyncTitle: 'Cloud sync & account',
    privacyLockTitle: 'Privacy lock',
    offlineBackupTitle: 'Offline browser backup',
    colorThemeTitle: 'Color theme',
    notificationsTitle: 'Task reminder notifications',
    lockTitle: 'Journal locked',
    lockDesc: 'Enter your 4-digit PIN using the keypad or keyboard.',
    navPlanner: 'Planner',
    navAdd: 'Add',
    navWrite: 'Write',
    navReflect: 'Reflect',
    navInsights: 'Insights',
    searchPlaceholder: 'Search tasks, repeats, people...',
    searchLabel: 'Search tasks, repeats, or people',
    emptyDay: 'No tasks planned for this day yet.',
    emptySearch: 'No tasks match your search.',
    anytime: 'Anytime',
    reminderOn: 'Reminder 15 min before and at start time',
    alert15m: 'Alert on',
    taskWord: 'task',
    tasksWord: 'tasks',
    remainingWord: 'remaining',
    prevWeek: 'Prev week',
    nextWeek: 'Next week',
    jumpToDate: 'Jump to date',
    overdueTitle: 'Unfinished from earlier',
    overdueHint: 'Kept on their original date — nothing is moved automatically.',
    moveToSelected: 'Move back',
    dismiss: 'Dismiss',
    markDone: 'Done',
    enableAlerts: 'Enable phone/browser alerts',
    alertsActive: 'In-app & phone/browser alerts are active',
    alertsBlocked: 'Browser notifications blocked — in-app alert & sound will still show',
    alertsUnsupported: 'In-app alert & sound active (this browser blocks system notifications)',
    testReminder: 'Test alert',
    syncOffline: 'Offline — saved on this device and queued to sync',
    syncLocalNotice: 'items are only on this device',
    syncNow: 'Sync local items',
  },
  am: {
    plannerTitle: 'የቀን እቅድ',
    quickAdd: 'ተግባር ጨምር',
    nextDayLabel: 'የነገ እይታ',
    addTitle: 'አዲስ ተግባር / ቀጠሮ',
    editTitle: 'ተግባር አስተካክል',
    addSubtitle: 'ተግባርዎን ይጻፉ ወይም በድምጽ ያስገቡ — የእጅ ጽሁፍ በጆርናል ውስጥ ይቀመጣል',
    save: 'አስቀምጥ',
    saveChanges: 'ለውጡን አስቀምጥ',
    cancelEdit: 'ሰርዝ',
    whatPlanning: 'ምን ለማቀድ አስበዋል?',
    withWho: 'ከማን ጋር?',
    typeMode: 'መጻፍ',
    voiceMode: 'ድምጽ',
    dayLabel: 'ቀን',
    timeLabel: 'ሰዓት',
    repeatLabel: 'ድግግሞሽ',
    once: 'አንድ ጊዜ',
    everyDay: 'በየቀኑ',
    everyWeek: 'በየሳምንቱ',
    weekdays: 'የሥራ ቀናት',
    addPersonPlaceholder: 'ሌላ ሰው ጨምር...',
    addBtn: 'ጨምር',
    reminderLabel: 'ማስታወሻ',
    reminderDesc: 'ከ15 ደቂቃ በፊት እና በሰዓቱ በመተግበሪያው እና በስልክ ያሳውቃል',
    titleRequiredError: 'እባክዎ ከማስቀመጥዎ በፊት የተግባሩን ርዕስ ያስገቡ።',
    todayLabel: 'ዛሬ',
    tomorrowLabel: 'ነገ',
    edit: 'አስተካክል',
    delete: 'ሰርዝ',
    moveToToday: 'ወደ ዛሬ አምጣ',
    moveToNextDay: 'ወደ ነገ አዛውር',
    undo: 'መልስ',
    clearInk: 'ቀለም አጥፋ',
    keyboard: 'ቁልፍ ሰሌዳ',
    draw: 'መሳል',
    writeMode: 'በእጅ ጻፍ',
    savedPages: 'የተቀመጡ ገጾች',
    noPages: 'እስካሁን የተቀመጠ ገጽ የለም።',
    saveJournalPage: 'ገጹን አስቀምጥ',
    updateJournalPage: 'ለውጡን አስቀምጥ',
    journalTitle: 'ነጻ ማስታወሻ / ጆርናል',
    journalSubtitle: 'የሚፈልጉትን ሁሉ በቁልፍ ሰሌዳ ወይም በእጅ ይጻፉ',
    journalTitlePlaceholder: 'ርዕስ (አማራጭ)...',
    journalBodyPlaceholder: 'ሀሳብዎን እዚህ በነጻነት ይጻፉ...',
    reflectTitle: 'ዛሬ ምን ተሰማዎት?',
    reflectKicker: 'የግምገማ ሰዓት',
    reflectSubtitle: 'የቀንዎን አጠቃላይ ስሜት ይመዝግቡ',
    reflectAt: 'የግምገማ ሰዓት',
    whyLabel: 'ለምን? በሀሳብዎ ያለውን ይጻፉ',
    whyPlaceholder: 'ስለ ቀንዎ በነጻነት ይጻፉ...',
    saveReflect: 'ሀሳቡን አስቀምጥ',
    updateReflect: 'ግምገማውን አዘምን',
    recentEntries: 'የቅርብ ማስታወሻዎች',
    noReflections: 'እስካሁን የተቀመጠ ግምገማ የለም።',
    reflectedTodayTitle: 'የዛሬን ግምገማ ጨርሰዋል',
    reflectedTodayBody: 'በጣም ጥሩ! የዛሬን ማስታወሻ ማስተካከል ወይም የቀድሞዎቹን ማየት ይችላሉ።',
    editTodayReflection: 'የዛሬን ግምገማ አስተካክል',
    insightsTitle: 'ሳምንታዊ ግምገማ እና ቅንብር',
    insightsSubtitle: 'የሳምንቱ የስሜት ኩርባ እና የመተግበሪያ ቅንብሮች',
    weeklyMoodTrend: 'ሳምንታዊ የስሜት አዝማሚያ',
    scaleLabel: 'መለኪያ:',
    cloudSyncTitle: 'የደመና ማመሳሰል እና መለያ',
    privacyLockTitle: 'የግላዊነት መቆለፊያ',
    offlineBackupTitle: 'ከመስመር ውጭ ማስቀመጫ',
    colorThemeTitle: 'የቀለም ገጽታ',
    notificationsTitle: 'የማስታወሻ ማሳወቂያዎች',
    lockTitle: 'ጆርናሉ ተቆልፏል',
    lockDesc: 'ባለ 4 አሃዝ ፒንዎን ያስገቡ።',
    navPlanner: 'እቅድ',
    navAdd: 'ጨምር',
    navWrite: 'ጻፍ',
    navReflect: 'ስሜት',
    navInsights: 'ግምገማ',
    searchPlaceholder: 'ተግባሮችን፣ ማስታወሻዎችን ይፈልጉ...',
    searchLabel: 'ተግባሮችን ወይም ሰዎችን ይፈልጉ',
    emptyDay: 'ለዚህ ቀን የተቀመጠ ተግባር የለም።',
    emptySearch: 'ከፍለጋዎ ጋር የሚዛመድ ተግባር አልተገኘም።',
    anytime: 'በማንኛውም ሰዓት',
    reminderOn: '15 ደቂቃ ቀደም ብሎ እና በሰዓቱ ማስታወሻ',
    alert15m: 'ማስታወሻ',
    taskWord: 'ተግባር',
    tasksWord: 'ተግባሮች',
    remainingWord: 'ቀርተዋል',
    prevWeek: 'ያለፈው ሳምንት',
    nextWeek: 'ቀጣዩ ሳምንት',
    jumpToDate: 'ወደ ቀን ሂድ',
    overdueTitle: 'ካለፉ ቀናት ያልተጠናቀቁ',
    overdueHint: 'በተያዙበት ቀን ተቀምጠዋል — ያለ ፈቃድ አይዛወሩም።',
    moveToSelected: 'ወደ ኋላ መልስ',
    dismiss: 'ዝጋ',
    markDone: 'ተጠናቋል',
    enableAlerts: 'የስልክ/አሳሽ ማሳወቂያ አብራ',
    alertsActive: 'የመተግበሪያ እና የስልክ ማሳወቂያ ነቅቷል',
    alertsBlocked: 'የአሳሽ ማሳወቂያ ተከልክሏል — የመተግበሪያ ማሳወቂያ ግን ይታያል',
    alertsUnsupported: 'የመተግበሪያ ማሳወቂያ ነቅቷል',
    testReminder: 'ማሳወቂያ ሞክር',
    syncOffline: 'ከመስመር ውጭ — በዚህ መሳሪያ ተቀምጧል፣ ሲገናኝ ይመሳሰላል',
    syncLocalNotice: 'ንጥሎች በዚህ መሳሪያ ብቻ ናቸው',
    syncNow: 'አካባቢያዊ ውሂብ አመሳስል',
  },
};

export const THEME_OPTIONS: Array<{
  id: ThemeId;
  label: string;
  swatch: string;
  ring: string;
}> = [
  { id: 'warm', label: 'Warm', swatch: '#f6f2ea', ring: '#624732' },
  { id: 'light', label: 'Light', swatch: '#f4f5f7', ring: '#2f4e6d' },
  { id: 'dark', label: 'Dark', swatch: '#161412', ring: '#d9b18a' },
  { id: 'earth', label: 'Earth', swatch: '#3d5436', ring: '#3d5436' },
  { id: 'espresso', label: 'Espresso', swatch: '#2c211a', ring: '#e0b080' },
];

export const BEFORE_THEMES: Record<ThemeId, ThemePaletteAudit> = {
  warm: {
    label: 'Warm',
    bg: '#f6f2ea',
    surface: '#ffffff',
    surfaceAlt: '#f0e9dd',
    paperBg: '#fcf9f3',
    text: '#2c241d',
    muted: '#786a5c',
    accent: '#6b5340',
    onAccent: '#ffffff',
    accentSoft: '#e9dfd1',
    controlBorder: '#e3d9cb',
    danger: '#c04a3e',
    dangerBg: '#f8e9e7',
    success: '#059669',
  },
  light: {
    label: 'Light',
    bg: '#f4f5f7',
    surface: '#ffffff',
    surfaceAlt: '#eceff3',
    paperBg: '#ffffff',
    text: '#1c2229',
    muted: '#64707d',
    accent: '#3b5b7a',
    onAccent: '#ffffff',
    accentSoft: '#e3ecf4',
    controlBorder: '#dfe4ea',
    danger: '#c04a3e',
    dangerBg: '#f8e9e7',
    success: '#059669',
  },
  dark: {
    label: 'Dark',
    bg: '#181614',
    surface: '#23201d',
    surfaceAlt: '#2e2a25',
    paperBg: '#201d1a',
    text: '#f0e9df',
    muted: '#a69a8d',
    accent: '#c9a27e',
    onAccent: '#ffffff',
    accentSoft: '#3a3128',
    controlBorder: '#3a342e',
    danger: '#c04a3e',
    dangerBg: '#372421',
    success: '#059669',
  },
  earth: {
    label: 'Earth',
    bg: '#eef1ea',
    surface: '#f9faf6',
    surfaceAlt: '#e1e6da',
    paperBg: '#f6f7f1',
    text: '#2a241c',
    muted: '#626856',
    accent: '#4c6244',
    onAccent: '#ffffff',
    accentSoft: '#dbe3d5',
    controlBorder: '#d2d9c9',
    danger: '#c04a3e',
    dangerBg: '#f5eae6',
    success: '#059669',
  },
  espresso: {
    label: 'Espresso',
    bg: '#231b16',
    surface: '#2f241d',
    surfaceAlt: '#3c2e25',
    paperBg: '#2a201a',
    text: '#f3eae0',
    muted: '#b5a394',
    accent: '#d4a373',
    onAccent: '#ffffff',
    accentSoft: '#4a372a',
    controlBorder: '#4b3a2f',
    danger: '#c04a3e',
    dangerBg: '#412821',
    success: '#059669',
  },
};

export const AFTER_THEMES: Record<ThemeId, ThemePaletteAudit> = {
  warm: {
    label: 'Warm',
    bg: '#f6f2ea',
    surface: '#ffffff',
    surfaceAlt: '#ede6d9',
    paperBg: '#fcf9f3',
    text: '#261e18',
    muted: '#5e5043',
    accent: '#624732',
    onAccent: '#ffffff',
    accentSoft: '#e8ddd0',
    controlBorder: '#8c7a69',
    danger: '#a33329',
    dangerBg: '#fbeae8',
    success: '#266540',
  },
  light: {
    label: 'Light',
    bg: '#f4f5f7',
    surface: '#ffffff',
    surfaceAlt: '#e9edf2',
    paperBg: '#fbfcfd',
    text: '#161b22',
    muted: '#505b68',
    accent: '#2f4e6d',
    onAccent: '#ffffff',
    accentSoft: '#e1ebf4',
    controlBorder: '#728091',
    danger: '#b42318',
    dangerBg: '#fef3f2',
    success: '#066041',
  },
  dark: {
    label: 'Dark',
    bg: '#161412',
    surface: '#221f1c',
    surfaceAlt: '#2e2924',
    paperBg: '#1d1a17',
    text: '#f5efe7',
    muted: '#b8ab9e',
    accent: '#d9b18a',
    onAccent: '#161412',
    accentSoft: '#3a3026',
    controlBorder: '#8a7c6e',
    danger: '#f79b93',
    dangerBg: '#3e2220',
    success: '#80dba3',
  },
  earth: {
    label: 'Earth',
    bg: '#edf0e9',
    surface: '#fafbf8',
    surfaceAlt: '#dfe5d8',
    paperBg: '#f5f7f0',
    text: '#222119',
    muted: '#4e5544',
    accent: '#3d5436',
    onAccent: '#ffffff',
    accentSoft: '#d8e2d2',
    controlBorder: '#6e7762',
    danger: '#a1342a',
    dangerBg: '#f9eae8',
    success: '#2c603e',
  },
  espresso: {
    label: 'Espresso',
    bg: '#1f1712',
    surface: '#2c211a',
    surfaceAlt: '#3a2b22',
    paperBg: '#251c16',
    text: '#f7efe6',
    muted: '#c7b5a6',
    accent: '#e0b080',
    onAccent: '#1f1712',
    accentSoft: '#493528',
    controlBorder: '#97806e',
    danger: '#fba39a',
    dangerBg: '#462420',
    success: '#87dfa7',
  },
};

export function buildContrastChecks(themeId: ThemeId): ContrastCheckRow[] {
  const b = BEFORE_THEMES[themeId];
  const a = AFTER_THEMES[themeId];

  return [
    {
      id: 'cta',
      pair: 'Button text / Accent',
      context: 'Save, Voice mic, Active day, Skip',
      minRequired: 4.5,
      beforeFg: b.onAccent,
      beforeBg: b.accent,
      afterFg: a.onAccent,
      afterBg: a.accent,
    },
    {
      id: 'muted-alt',
      pair: 'Muted text / Surface Alt',
      context: 'Inactive tabs & secondary controls',
      minRequired: 4.5,
      beforeFg: b.muted,
      beforeBg: b.surfaceAlt,
      afterFg: a.muted,
      afterBg: a.surfaceAlt,
    },
    {
      id: 'danger-surface',
      pair: 'Danger text / Surface',
      context: 'Delete task & Clear canvas buttons',
      minRequired: 4.5,
      beforeFg: b.danger,
      beforeBg: b.dangerBg,
      afterFg: a.danger,
      afterBg: a.dangerBg,
    },
    {
      id: 'success-surface',
      pair: 'Success status / Surface',
      context: 'Offline backup synced status',
      minRequired: 4.5,
      beforeFg: b.success,
      beforeBg: b.surface,
      afterFg: a.success,
      afterBg: a.surface,
    },
    {
      id: 'control-border',
      pair: 'Control border / Surface',
      context: 'Inputs, switches, canvas boundary',
      minRequired: 3.0,
      beforeFg: b.controlBorder,
      beforeBg: b.surface,
      afterFg: a.controlBorder,
      afterBg: a.surface,
    },
    {
      id: 'accent-soft',
      pair: 'Accent text / Soft tint',
      context: 'Selected mood & person chips',
      minRequired: 4.5,
      beforeFg: b.accent,
      beforeBg: b.accentSoft,
      afterFg: a.accent,
      afterBg: a.accentSoft,
    },
    {
      id: 'body-bg',
      pair: 'Primary text / Background',
      context: 'Headings & body copy',
      minRequired: 4.5,
      beforeFg: b.text,
      beforeBg: b.bg,
      afterFg: a.text,
      afterBg: a.bg,
    },
  ];
}

export const A11Y_FINDINGS: A11yFinding[] = [
  {
    id: 'a1',
    category: 'Color contrast',
    severity: 'Critical',
    issue: 'White text on Dark (#c9a27e) and Espresso (#d4a373) accent buttons measured 2.35:1 and 2.26:1.',
    fix: 'Added theme-aware --app-on-accent dark ink token (#161412 / #1f1712) achieving >8.4:1 contrast.',
    wcag: '1.4.3',
  },
  {
    id: 'a2',
    category: 'Color contrast',
    severity: 'Critical',
    issue: 'Hardcoded red-500 Clear, emerald-600 Offline text, and non-adaptive --app-danger failed 4.5:1 across themes.',
    fix: 'Introduced theme-specific --app-danger, --app-danger-bg, and --app-success tokens passing >=5.8:1.',
    wcag: '1.4.3',
  },
  {
    id: 'a3',
    category: 'Color contrast',
    severity: 'Serious',
    issue: 'Muted text on Surface Alt failed in Warm (4.34:1) and Light (4.38:1); control borders fell under 3:1.',
    fix: 'Darkened muted text and added dedicated --app-control-border tokens (>=3.69:1 non-text contrast).',
    wcag: '1.4.3 / 1.4.11',
  },
  {
    id: 'a4',
    category: 'Keyboard & semantics',
    severity: 'Critical',
    issue: 'Toggle switches used clickable <div> elements with no role="switch", aria-checked, or keyboard access.',
    fix: 'Replaced with semantic <button role="switch" aria-checked> controls with visible focus rings.',
    wcag: '4.1.2 / 2.1.1',
  },
  {
    id: 'a5',
    category: 'Focus visibility',
    severity: 'Serious',
    issue: 'Inputs, selects, and textarea removed outlines via focus:outline-none with no replacement indicator.',
    fix: 'Added a high-contrast global :focus-visible outline ring matching each theme plus a skip-to-content link.',
    wcag: '2.4.7',
  },
  {
    id: 'a6',
    category: 'Touch targets & type',
    severity: 'Serious',
    issue: 'Checkboxes (20px), Edit/Delete actions, clear button, and 9px–10px labels missed 44px touch guidance.',
    fix: 'Expanded interactive hitboxes to >=44px on key controls and lifted readable micro-type to 12px+.',
    wcag: '2.5.8',
  },
  {
    id: 'a7',
    category: 'Screen readers & ARIA',
    severity: 'Serious',
    issue: 'No tablist/tab semantics, missing dialog focus trap on Privacy Lock, no aria-live for toast/voice, and static lang.',
    fix: 'Added ARIA tabs, pressed states, dialog/Escape/keyboard PIN, live regions, chart table summary, and dynamic lang="am".',
    wcag: '4.1.2 / 3.1.1',
  },
  {
    id: 'a8',
    category: 'Functional bug fix',
    severity: 'Moderate',
    issue: 'Original script defined renderTasks() twice, breaking 7-day filtering; Offline Backup lacked real storage.',
    fix: 'Unified dayOffset filtering, next-day preview, and real localStorage persistence when Offline Backup is enabled.',
    wcag: '3.2 / 4.1',
  },
];
