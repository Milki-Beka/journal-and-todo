import React from 'react';
import { Bell, Check, Plus, Repeat, Search, Users, X } from 'lucide-react';
import { I18N } from '../data/plannerData';
import type { CalendarMode, DesignMode, Language, PlannerDay, TaskItem } from '../types/planner';
import { formatTimeDisplay } from '../utils/contrast';

interface PlannerViewProps {
  lang: Language;
  calendar: CalendarMode;
  design: DesignMode;
  days: PlannerDay[];
  selectedDayOffset: number;
  searchQuery: string;
  tasks: TaskItem[];
  onToggleLanguage: () => void;
  onSetCalendar: (cal: CalendarMode) => void;
  onSelectDay: (offset: number) => void;
  onSearchChange: (q: string) => void;
  onQuickAdd: () => void;
  onToggleDone: (id: string) => void;
  onEditTask: (id: string) => void;
  onPostponeTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  lang,
  calendar,
  design,
  days,
  selectedDayOffset,
  searchQuery,
  tasks,
  onToggleLanguage,
  onSetCalendar,
  onSelectDay,
  onSearchChange,
  onQuickAdd,
  onToggleDone,
  onEditTask,
  onPostponeTask,
  onDeleteTask,
}) => {
  const dict = I18N[lang];
  const activeDay = days[selectedDayOffset] ?? days[0];
  const nextDay = selectedDayOffset < days.length - 1 ? days[selectedDayOffset + 1] : null;
  const q = searchQuery.trim().toLowerCase();

  const matchesSearch = (task: TaskItem) => {
    if (!q) return true;
    return (
      task.title.toLowerCase().includes(q) ||
      task.repeat.toLowerCase().includes(q) ||
      task.people.some((person) => person.toLowerCase().includes(q))
    );
  };

  const dayTasks = tasks.filter((task) => task.dayOffset === selectedDayOffset && matchesSearch(task));
  const nextDayTasks = nextDay
    ? tasks.filter((task) => task.dayOffset === nextDay.offset && matchesSearch(task))
    : [];

  const remainingCount = dayTasks.filter((task) => !task.done).length;
  const daySummaryLabel =
    selectedDayOffset === 0
      ? lang === 'am'
        ? 'ዛሬ'
        : 'today'
      : selectedDayOffset === 1
        ? lang === 'am'
          ? 'ነገ'
          : 'tomorrow'
        : calendar === 'eth'
          ? activeDay.ethLabel
          : activeDay.gregLabel;

  const renderTaskCard = (task: TaskItem, isNextDay = false) => {
    const metaParts: React.ReactNode[] = [];
    if (task.time) {
      metaParts.push(
        <span key="time" className="tabular-nums font-semibold" style={{ color: 'var(--app-accent)' }}>
          {formatTimeDisplay(task.time)}
        </span>
      );
    } else {
      metaParts.push(
        <span key="anytime" className="italic" style={{ color: 'var(--app-muted)' }}>
          {dict.anytime}
        </span>
      );
    }

    if (task.reminder) {
      metaParts.push(
        <span
          key="reminder"
          className="inline-flex items-center gap-1"
          style={{ color: 'var(--app-muted)' }}
          aria-label={dict.reminderOn}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">{dict.reminderOn}</span>
          <span>{dict.alert15m}</span>
        </span>
      );
    }

    if (task.repeat) {
      metaParts.push(
        <span key="repeat" className="inline-flex items-center gap-1" style={{ color: 'var(--app-muted)' }}>
          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
          {task.repeat}
        </span>
      );
    }

    if (task.people.length > 0) {
      metaParts.push(
        <span key="people" className="inline-flex items-center gap-1" style={{ color: 'var(--app-muted)' }}>
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          {task.people.join(', ')}
        </span>
      );
    }

    return (
      <article
        key={task.id}
        className="task-card rounded-2xl border p-4 transition-colors"
        style={{
          backgroundColor: design === 2 ? 'var(--app-paper-bg)' : 'var(--app-surface)',
          borderColor: design === 2 ? 'var(--app-control-border)' : 'var(--app-border)',
        }}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => onToggleDone(task.id)}
            aria-pressed={task.done}
            aria-label={
              task.done
                ? `Mark "${task.title}" as not completed`
                : `Mark "${task.title}" as completed`
            }
            className="flex h-11 w-11 shrink-0 -m-2 items-center justify-center rounded-xl transition-colors"
          >
            <span
              className="flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors"
              style={{
                borderColor: task.done ? 'var(--app-accent)' : 'var(--app-control-border)',
                backgroundColor: task.done ? 'var(--app-accent)' : 'transparent',
                color: 'var(--app-on-accent)',
              }}
            >
              {task.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <h3
              className={`task-title-text text-[15px] font-semibold leading-snug ${
                task.done ? 'line-through opacity-75' : ''
              }`}
              style={{ color: task.done ? 'var(--app-muted)' : 'var(--app-text)' }}
            >
              {task.title}
            </h3>

            {/* Unboxed typographic metadata (no pill clutter) */}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              {metaParts.map((part, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
                      ·
                    </span>
                  )}
                  {part}
                </React.Fragment>
              ))}
            </div>

            {task.sketchDataUrl && (
              <div
                className="mt-2.5 overflow-hidden rounded-xl border border-dashed p-1.5"
                style={{
                  backgroundColor: 'var(--app-paper-bg)',
                  borderColor: 'var(--app-control-border)',
                }}
              >
                <img
                  src={task.sketchDataUrl}
                  alt={`Hand-drawn note for ${task.title}`}
                  className="max-h-20 w-auto object-contain"
                />
              </div>
            )}
          </div>
        </div>

        <div
          className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t pt-2.5"
          style={{ borderColor: 'var(--app-border)' }}
        >
          <button
            type="button"
            onClick={() => onEditTask(task.id)}
            className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--app-surface-alt)',
              color: 'var(--app-text)',
            }}
          >
            {dict.edit}
          </button>
          <button
            type="button"
            onClick={() => onPostponeTask(task.id)}
            className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--app-accent-soft)',
              color: 'var(--app-accent)',
            }}
          >
            {isNextDay ? dict.moveToToday : dict.moveToNextDay}
          </button>
          <button
            type="button"
            onClick={() => onDeleteTask(task.id)}
            aria-label={`${dict.delete} ${task.title}`}
            className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--app-danger-bg)',
              color: 'var(--app-danger)',
            }}
          >
            {dict.delete}
          </button>
        </div>
      </article>
    );
  };

  return (
    <section aria-labelledby="planner-heading" className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div>
          <h1
            id="planner-heading"
            className="text-2xl font-bold tracking-tight"
            style={{ color: 'var(--app-text)' }}
          >
            {dict.plannerTitle}
          </h1>
          <p className="mt-0.5 text-sm font-medium tabular-nums" style={{ color: 'var(--app-muted)' }}>
            {calendar === 'eth'
              ? `${activeDay.ethFull} · ${activeDay.enShort}, ${activeDay.gregLabel}`
              : `${activeDay.gregFull} · ${activeDay.ethLabel}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleLanguage}
          aria-label={`Switch language. Currently ${lang === 'en' ? 'English' : 'Amharic'}`}
          className="min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-control-border)',
            color: 'var(--app-accent)',
          }}
        >
          {lang === 'en' ? 'EN / አማ' : 'አማ / EN'}
        </button>
      </div>

      {/* Dual Calendar Segmented Toggle */}
      <div
        role="tablist"
        aria-label="Calendar system"
        className="grid grid-cols-2 gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: 'var(--app-surface-alt)',
          borderColor: 'var(--app-border)',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={calendar === 'eth'}
          onClick={() => onSetCalendar('eth')}
          className="min-h-[40px] rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap"
          style={
            calendar === 'eth'
              ? {
                  backgroundColor: 'var(--app-surface)',
                  color: 'var(--app-text)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--app-muted)',
                }
          }
        >
          {activeDay.ethFull}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={calendar === 'greg'}
          onClick={() => onSetCalendar('greg')}
          className="min-h-[40px] rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap"
          style={
            calendar === 'greg'
              ? {
                  backgroundColor: 'var(--app-surface)',
                  color: 'var(--app-text)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--app-muted)',
                }
          }
        >
          {activeDay.gregFull.replace(/^[A-Za-z]+,\s*/, '')}
        </button>
      </div>

      {/* 7-Day Planner Strip */}
      <div
        role="group"
        aria-label="Select day of week"
        className="grid grid-cols-7 gap-1.5"
      >
        {days.map((day) => {
          const isActive = day.offset === selectedDayOffset;
          const label = calendar === 'eth' ? day.amShort : day.enShort;
          const dayNum = calendar === 'eth' ? day.ethNum : day.gregNum;
          const openCount = tasks.filter((task) => task.dayOffset === day.offset && !task.done).length;

          return (
            <button
              key={day.offset}
              type="button"
              aria-pressed={isActive}
              aria-label={`${day.gregFull} (${day.ethFull}), ${openCount} remaining task${openCount === 1 ? '' : 's'}`}
              onClick={() => onSelectDay(day.offset)}
              className="flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--app-accent)' : 'var(--app-surface)',
                borderColor: isActive ? 'var(--app-accent)' : 'var(--app-border)',
                color: isActive ? 'var(--app-on-accent)' : 'var(--app-text)',
              }}
            >
              <span className="text-xs font-medium">{label}</span>
              <span className="text-sm font-bold leading-none tabular-nums">{dayNum}</span>
              <span className="text-[11px] font-semibold leading-none tabular-nums" aria-hidden="true">
                {openCount > 0 ? openCount : '—'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar with explicit label */}
      <div className="relative">
        <label htmlFor="planner-search" className="sr-only">
          {dict.searchLabel}
        </label>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--app-muted)' }}
          aria-hidden="true"
        />
        <input
          id="planner-search"
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={dict.searchPlaceholder}
          className="min-h-[44px] w-full rounded-xl border py-2.5 pl-10 pr-12 text-sm transition-colors"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-control-border)',
            color: 'var(--app-text)',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg"
            style={{ color: 'var(--app-muted)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Summary Bar */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <p
          aria-live="polite"
          className="text-xs font-medium tabular-nums"
          style={{ color: 'var(--app-muted)' }}
        >
          {dayTasks.length} {dayTasks.length === 1 ? dict.taskWord : dict.tasksWord} {daySummaryLabel} · {remainingCount} {dict.remainingWord}
        </p>
        <button
          type="button"
          onClick={onQuickAdd}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold hover:underline whitespace-nowrap"
          style={{ color: 'var(--app-accent)' }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {dict.quickAdd}
        </button>
      </div>

      {/* Task List */}
      {dayTasks.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm"
          style={{
            borderColor: 'var(--app-control-border)',
            color: 'var(--app-muted)',
          }}
        >
          {q ? dict.emptySearch : dict.emptyDay}
        </div>
      ) : (
        <div className="space-y-3">{dayTasks.map((task) => renderTaskCard(task, false))}</div>
      )}

      {/* Next Day Preview */}
      {nextDay && nextDayTasks.length > 0 && (
        <div className="pt-3">
          <h2
            className="mb-2 px-0.5 text-xs font-bold"
            style={{ color: 'var(--app-muted)' }}
          >
            {dict.nextDayLabel} · {calendar === 'eth' ? nextDay.ethLabel : nextDay.gregLabel}
          </h2>
          <div className="space-y-3">{nextDayTasks.map((task) => renderTaskCard(task, true))}</div>
        </div>
      )}
    </section>
  );
};
