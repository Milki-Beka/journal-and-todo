export type ThemeId = 'warm' | 'light' | 'dark' | 'earth' | 'espresso';
export type DesignMode = 1 | 2;
export type Language = 'en' | 'am';
export type CalendarMode = 'eth' | 'greg';
export type TabId = 'planner' | 'add' | 'write' | 'reflection' | 'insights';
export type InputMode = 'draw' | 'type' | 'voice';
export type MoodName = 'Joyful' | 'Calm' | 'Productive' | 'Exhausted' | 'Challenging';
export type ViewportMode = 'responsive' | 'mobile';

export interface PlannerDay {
  offset: number;
  isoDate: string;
  enShort: string;
  amShort: string;
  gregLabel: string;
  ethLabel: string;
  gregNum: number;
  ethNum: number;
  gregFull: string;
  ethFull: string;
}

export interface TaskItem {
  id: string;
  title: string;
  time: string;
  dayOffset: number;
  isoDate?: string;
  repeat: string;
  people: string[];
  reminder: boolean;
  done: boolean;
  sketchDataUrl?: string;
  updatedAtMs?: number;
}

export interface ReflectionItem {
  id: string;
  dateLabel: string;
  isoDate?: string;
  mood: MoodName;
  score: number;
  text: string;
  sketchDataUrl?: string;
  updatedAtMs?: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  dateLabel: string;
  isoDate?: string;
  text: string;
  sketchDataUrl?: string;
  updatedAtMs?: number;
}

export interface ThemePaletteAudit {
  label: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  paperBg: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  controlBorder: string;
  danger: string;
  dangerBg: string;
  success: string;
}

export interface ContrastCheckRow {
  id: string;
  pair: string;
  context: string;
  minRequired: number;
  beforeFg: string;
  beforeBg: string;
  afterFg: string;
  afterBg: string;
}

export interface A11yFinding {
  id: string;
  category: string;
  severity: 'Critical' | 'Serious' | 'Moderate';
  issue: string;
  fix: string;
  wcag: string;
}
