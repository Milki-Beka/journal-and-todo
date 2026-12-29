import type { PlannerDay } from '../types/planner';

const ETHIOPIAN_MONTHS_AM = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታህሳስ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን',
] as const;

const EN_SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_FULL_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const AM_SHORT_DAYS = ['እሁ', 'ሰኞ', 'ማክ', 'ረቡ', 'ሐሙ', 'አር', 'ቅዳ'] as const;
const EN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface EthiopianDateParts {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..6 for Pagume)
  monthNameAm: string;
}

/**
 * Converts a local Gregorian Date to the Ethiopian calendar using
 * the standard Julian Day Number (epoch JD 1723856).
 */
export function toEthiopianDate(date: Date): EthiopianDateParts {
  const gy = date.getFullYear();
  const gm = date.getMonth() + 1;
  const gd = date.getDate();

  const a = Math.floor((14 - gm) / 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  const jdn =
    gd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear =
    4 * Math.floor((jdn - 1723856) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const ethMonth = Math.floor(n / 30) + 1;
  const ethDay = (n % 30) + 1;

  return {
    year: ethYear,
    month: ethMonth,
    day: ethDay,
    monthNameAm: ETHIOPIAN_MONTHS_AM[ethMonth - 1] ?? ETHIOPIAN_MONTHS_AM[0],
  };
}

export function getIsoDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns 0 for Monday through 6 for Sunday so mood scores map to the chart order.
 */
export function getMondayWeekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function isValidIsoDate(iso?: string): iso is string {
  return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso);
}

export function parseIsoDate(iso: string): Date {
  if (!isValidIsoDate(iso)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const [yStr, mStr, dStr] = iso.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return date;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + deltaDays);
  return getIsoDateKey(date);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function buildPlannerDayFromIso(iso: string, todayIso?: string): PlannerDay {
  const d = parseIsoDate(iso);
  const baseIso = todayIso && isValidIsoDate(todayIso) ? todayIso : getIsoDateKey(new Date());
  const eth = toEthiopianDate(d);
  const gregMonth = EN_SHORT_MONTHS[d.getMonth()];
  const dow = d.getDay();

  return {
    offset: diffDaysIso(baseIso, getIsoDateKey(d)),
    isoDate: getIsoDateKey(d),
    enShort: EN_SHORT_DAYS[dow],
    amShort: AM_SHORT_DAYS[dow],
    gregLabel: `${gregMonth} ${d.getDate()}`,
    ethLabel: `${eth.monthNameAm} ${eth.day}`,
    gregNum: d.getDate(),
    ethNum: eth.day,
    gregFull: `${EN_FULL_DAYS[dow]}, ${gregMonth} ${d.getDate()}, ${d.getFullYear()}`,
    ethFull: `${eth.monthNameAm} ${eth.day}, ${eth.year}`,
  };
}

export function buildWeekDays(anchorIso: string, todayIso?: string): PlannerDay[] {
  const baseIso = todayIso && isValidIsoDate(todayIso) ? todayIso : getIsoDateKey(new Date());
  return Array.from({ length: 7 }, (_, i) =>
    buildPlannerDayFromIso(addDaysIso(anchorIso, i), baseIso)
  );
}

export function buildPlannerDays(baseDate: Date = new Date()): PlannerDay[] {
  const startIso = getIsoDateKey(baseDate);
  return buildWeekDays(startIso, startIso);
}

export function formatDualDateLabel(
  day: PlannerDay,
  calendar: 'eth' | 'greg'
): string {
  return calendar === 'eth'
    ? `${day.ethLabel} / ${day.gregLabel}`
    : `${day.gregLabel} / ${day.ethLabel}`;
}

export function getTaskStartIso(
  task: { isoDate?: string; dayOffset: number },
  todayIso: string
): string {
  if (isValidIsoDate(task.isoDate)) return task.isoDate;
  return addDaysIso(todayIso, Math.round(task.dayOffset || 0));
}

export function isRepeatingTask(repeat: string): boolean {
  const normalized = repeat.trim().toLowerCase();
  return Boolean(normalized && normalized !== 'one time' && normalized !== 'once');
}

/**
 * Determines whether a task should appear on targetIso based on its start date
 * and repeat schedule ('Every day', 'Every week', 'Weekdays', or legacy weekday names).
 */
export function taskOccursOnDate(
  task: { isoDate?: string; dayOffset: number; repeat: string },
  targetIso: string,
  todayIso: string
): boolean {
  const startIso = getTaskStartIso(task, todayIso);
  if (targetIso === startIso) return true;
  if (targetIso < startIso) return false;

  const repeat = task.repeat.trim().toLowerCase();
  if (!repeat || repeat === 'one time' || repeat === 'once') {
    return false;
  }

  if (repeat === 'every day' || repeat === 'daily') {
    return true;
  }

  if (repeat === 'every week' || repeat === 'weekly') {
    return diffDaysIso(startIso, targetIso) % 7 === 0;
  }

  if (repeat === 'weekdays') {
    const dow = parseIsoDate(targetIso).getDay();
    return dow >= 1 && dow <= 5;
  }

  // Backward compatibility for legacy repeat strings such as "Every Monday"
  if (repeat.startsWith('every ')) {
    const weekdayName = repeat.slice(6).trim();
    const targetDow = parseIsoDate(targetIso).getDay();
    if (EN_FULL_DAYS[targetDow].toLowerCase() === weekdayName) {
      return true;
    }
  }

  return false;
}
