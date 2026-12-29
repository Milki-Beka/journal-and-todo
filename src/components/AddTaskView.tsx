import React, { useEffect, useRef, useState } from 'react';
import { Bell, Keyboard, Mic, Square } from 'lucide-react';
import { DEFAULT_PEOPLE, I18N } from '../data/plannerData';
import type { CalendarMode, Language, TaskItem } from '../types/planner';
import {
  addDaysIso,
  buildPlannerDayFromIso,
  diffDaysIso,
  isValidIsoDate,
} from '../utils/ethiopianCalendar';
import { ToggleSwitch } from './ToggleSwitch';

type TaskInputMode = 'type' | 'voice';

interface SpeechRecognitionResultLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface AddTaskViewProps {
  lang: Language;
  calendar: CalendarMode;
  todayIso: string;
  selectedDateIso: string;
  editingTask: TaskItem | null;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => void;
  onSave: (task: Omit<TaskItem, 'id' | 'done'>, editingId?: string) => void;
  onCancelEdit: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export const AddTaskView: React.FC<AddTaskViewProps> = ({
  lang,
  calendar,
  todayIso,
  selectedDateIso,
  editingTask,
  notificationPermission,
  onRequestNotificationPermission,
  onSave,
  onCancelEdit,
}) => {
  const dict = I18N[lang];
  const [inputMode, setInputMode] = useState<TaskInputMode>('type');
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState('');
  const [isoDate, setIsoDate] = useState(selectedDateIso);
  const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState('');
  const [peopleOptions, setPeopleOptions] = useState<string[]>(DEFAULT_PEOPLE);
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [customPerson, setCustomPerson] = useState('');
  const [reminder, setReminder] = useState(true);
  const [voiceStatus, setVoiceStatus] = useState('');
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const speechSupported = getSpeechRecognitionCtor() !== null;

  useEffect(() => {
    setVoiceStatus(
      speechSupported
        ? lang === 'am'
          ? 'ለመናገር ማይክሮፎኑን ይንኩ።'
          : 'Tap the microphone to dictate your task.'
        : lang === 'am'
          ? 'በዚህ አሳሽ ላይ የድምጽ ግብዓት አይደገፍም። እባክዎ በመጻፍ ያስገቡ።'
          : 'Voice dictation is not supported in this browser. Please use Type mode.'
    );
  }, [lang, speechSupported]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors on unmount
      }
    };
  }, []);

  // Sync form when editing an existing task or switching dates
  useEffect(() => {
    setTitleError('');
    if (editingTask) {
      setTitle(editingTask.title);
      const taskIso = isValidIsoDate(editingTask.isoDate)
        ? editingTask.isoDate
        : addDaysIso(todayIso, Math.round(editingTask.dayOffset || 0));
      setIsoDate(taskIso);
      setTime(editingTask.time);
      setRepeat(editingTask.repeat);
      setSelectedPeople(editingTask.people);
      setReminder(editingTask.reminder);
      setPeopleOptions((prev) => Array.from(new Set([...prev, ...editingTask.people])));
    } else {
      setTitle('');
      setIsoDate(selectedDateIso);
      setTime('');
      setRepeat('');
      setSelectedPeople([]);
      setReminder(true);
    }
  }, [editingTask, selectedDateIso, todayIso]);

  const togglePerson = (person: string) => {
    setSelectedPeople((prev) =>
      prev.includes(person) ? prev.filter((item) => item !== person) : [...prev, person]
    );
  };

  const handleAddCustomPerson = () => {
    const cleaned = customPerson.trim();
    if (!cleaned) return;
    setPeopleOptions((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setSelectedPeople((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setCustomPerson('');
  };

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceStatus(
        lang === 'am'
          ? 'በዚህ አሳሽ ላይ የድምጽ ግብዓት አይደገፍም።'
          : 'Voice dictation is not supported in this browser.'
      );
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = lang === 'am' ? 'am-ET' : 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setTitle((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          setTitleError('');
          setVoiceStatus(
            lang === 'am' ? `ተጽፏል: "${transcript}"` : `Transcribed: "${transcript}"`
          );
          // Auto-tag known people mentioned in speech
          for (const person of peopleOptions) {
            if (transcript.toLowerCase().includes(person.toLowerCase())) {
              setSelectedPeople((prev) => (prev.includes(person) ? prev : [...prev, person]));
            }
          }
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        setVoiceStatus(
          event.error === 'not-allowed'
            ? lang === 'am'
              ? 'የማይክሮፎን ፈቃድ አልተሰጠም።'
              : 'Microphone permission was denied.'
            : lang === 'am'
              ? 'ድምጽ መቅዳት አልተቻለም። እንደገና ይሞክሩ።'
              : 'Could not capture voice. Please try again or type.'
        );
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      setVoiceStatus(lang === 'am' ? 'እየሰማሁ ነው...' : 'Listening for your task...');
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceStatus(
        lang === 'am'
          ? 'ድምጽ ማስጀመር አልተቻለም።'
          : 'Could not start voice dictation in this browser.'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) {
      setTitleError(dict.titleRequiredError);
      titleInputRef.current?.focus();
      return;
    }
    setTitleError('');
    const safeIso = isValidIsoDate(isoDate) ? isoDate : todayIso;
    const relativeOffset = diffDaysIso(todayIso, safeIso);
    onSave(
      {
        title: cleaned,
        dayOffset: relativeOffset,
        isoDate: safeIso,
        time,
        repeat,
        people: selectedPeople,
        reminder,
        sketchDataUrl: editingTask?.sketchDataUrl,
      },
      editingTask?.id
    );
  };

  const selectedDayPreview = buildPlannerDayFromIso(
    isValidIsoDate(isoDate) ? isoDate : todayIso,
    todayIso
  );

  return (
    <form onSubmit={handleSubmit} aria-labelledby="add-heading" className="space-y-4" noValidate>
      {/* Header */}
      <div className="pb-1">
        <h1 id="add-heading" className="text-2xl font-bold tracking-tight">
          {editingTask ? dict.editTitle : dict.addTitle}
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--app-muted)' }}>
          {dict.addSubtitle}
        </p>
      </div>

      {/* Input Mode Tabs: Type & Voice */}
      <div
        role="tablist"
        aria-label={lang === 'am' ? 'የግብዓት ዘዴ' : 'Task input method'}
        className="grid grid-cols-2 gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: 'var(--app-surface-alt)',
          borderColor: 'var(--app-border)',
        }}
      >
        {(
          [
            { id: 'type', label: dict.typeMode, Icon: Keyboard },
            { id: 'voice', label: dict.voiceMode, Icon: Mic },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = inputMode === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setInputMode(id)}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors"
              style={
                active
                  ? { backgroundColor: 'var(--app-surface)', color: 'var(--app-text)' }
                  : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Voice Panel */}
      {inputMode === 'voice' && (
        <div
          className="space-y-2.5 rounded-2xl border p-5 text-center"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
          }}
        >
          <button
            type="button"
            disabled={!speechSupported}
            onClick={handleToggleVoice}
            aria-label={
              isListening
                ? lang === 'am'
                  ? 'ማዳመጥ አቁም'
                  : 'Stop listening'
                : lang === 'am'
                  ? 'በድምጽ መጻፍ ጀምር'
                  : 'Start voice dictation'
            }
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-45"
            style={{
              backgroundColor: isListening ? 'var(--app-danger)' : 'var(--app-accent)',
              color: 'var(--app-on-accent)',
            }}
          >
            {isListening ? (
              <Square className="h-5 w-5 fill-current" aria-hidden="true" />
            ) : (
              <Mic className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
          <p aria-live="polite" className="text-xs font-medium" style={{ color: 'var(--app-muted)' }}>
            {voiceStatus}
          </p>
        </div>
      )}

      {/* Task Title with Inline Validation */}
      <div
        className="space-y-1.5 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: titleError ? 'var(--app-danger)' : 'var(--app-border)',
        }}
      >
        <label
          htmlFor="task-title-input"
          className="block text-xs font-bold"
          style={{ color: 'var(--app-muted)' }}
        >
          {dict.whatPlanning}
        </label>
        <input
          ref={titleInputRef}
          id="task-title-input"
          type="text"
          required
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? 'task-title-error' : undefined}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (titleError && e.target.value.trim()) setTitleError('');
          }}
          placeholder={lang === 'am' ? 'ምሳሌ: ከሳራ ጋር የምሳ ቀጠሮ' : 'e.g., Lunch meeting with Sarah'}
          className="min-h-[44px] w-full rounded-lg border bg-transparent px-3 text-sm font-medium"
          style={{
            borderColor: titleError ? 'var(--app-danger)' : 'var(--app-control-border)',
            color: 'var(--app-text)',
          }}
        />
        {titleError && (
          <p
            id="task-title-error"
            role="alert"
            className="text-xs font-semibold"
            style={{ color: 'var(--app-danger)' }}
          >
            {titleError}
          </p>
        )}
      </div>

      {/* Schedule Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div
          className="space-y-1.5 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
          }}
        >
          <label
            htmlFor="task-date-input"
            className="block text-xs font-bold"
            style={{ color: 'var(--app-muted)' }}
          >
            {dict.dayLabel}
          </label>
          <input
            id="task-date-input"
            type="date"
            value={isoDate}
            onChange={(e) => {
              if (e.target.value) setIsoDate(e.target.value);
            }}
            className="min-h-[42px] w-full rounded-lg border px-2 text-xs font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          />
          <p className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--app-muted)' }}>
            {calendar === 'eth'
              ? `${selectedDayPreview.ethLabel} · ${selectedDayPreview.gregLabel}`
              : `${selectedDayPreview.gregLabel} · ${selectedDayPreview.ethLabel}`}
          </p>
        </div>

        <div
          className="space-y-1.5 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
          }}
        >
          <label
            htmlFor="task-time-input"
            className="block text-xs font-bold"
            style={{ color: 'var(--app-muted)' }}
          >
            {dict.timeLabel}
          </label>
          <input
            id="task-time-input"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="min-h-[42px] w-full rounded-lg border px-2 text-xs font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          />
        </div>

        <div
          className="space-y-1.5 rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--app-surface)',
            borderColor: 'var(--app-border)',
          }}
        >
          <label
            htmlFor="task-repeat-select"
            className="block text-xs font-bold"
            style={{ color: 'var(--app-muted)' }}
          >
            {dict.repeatLabel}
          </label>
          <select
            id="task-repeat-select"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            className="min-h-[42px] w-full rounded-lg border px-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          >
            <option value="">{dict.once}</option>
            <option value="Every day">{dict.everyDay}</option>
            <option value="Every week">{dict.everyWeek}</option>
            <option value="Weekdays">{dict.weekdays}</option>
          </select>
        </div>
      </div>

      {/* People */}
      <div
        className="space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="text-xs font-bold" style={{ color: 'var(--app-muted)' }}>
          {dict.withWho}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={dict.withWho}>
          {peopleOptions.map((person) => {
            const active = selectedPeople.includes(person);
            return (
              <button
                key={person}
                type="button"
                aria-pressed={active}
                onClick={() => togglePerson(person)}
                className="min-h-[40px] rounded-full border px-3.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--app-accent)' : 'var(--app-surface-alt)',
                  borderColor: active ? 'var(--app-accent)' : 'var(--app-control-border)',
                  color: active ? 'var(--app-on-accent)' : 'var(--app-text)',
                }}
              >
                {active ? `✓ ${person}` : `+ ${person}`}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <label htmlFor="custom-person-input" className="sr-only">
            {dict.addPersonPlaceholder}
          </label>
          <input
            id="custom-person-input"
            type="text"
            value={customPerson}
            onChange={(e) => setCustomPerson(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomPerson();
              }
            }}
            placeholder={dict.addPersonPlaceholder}
            className="min-h-[42px] flex-1 rounded-xl border bg-transparent px-3 text-xs font-medium"
            style={{
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          />
          <button
            type="button"
            onClick={handleAddCustomPerson}
            className="min-h-[42px] rounded-xl px-4 text-xs font-bold"
            style={{
              backgroundColor: 'var(--app-accent-soft)',
              color: 'var(--app-accent)',
            }}
          >
            {dict.addBtn}
          </button>
        </div>
      </div>

      {/* Reminder Switch */}
      <div
        className="space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--app-accent-soft)',
                color: 'var(--app-accent)',
              }}
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-sm font-semibold">{dict.reminderLabel}</div>
              <div id="reminder-toggle-desc" className="text-xs" style={{ color: 'var(--app-muted)' }}>
                {dict.reminderDesc}
              </div>
            </div>
          </div>
          <ToggleSwitch
            id="reminder-toggle"
            checked={reminder}
            onChange={() => setReminder((prev) => !prev)}
            label={dict.reminderLabel}
            description={dict.reminderDesc}
          />
        </div>

        {reminder && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs"
            style={{ borderColor: 'var(--app-border)' }}
          >
            <span
              style={{
                color:
                  notificationPermission === 'granted'
                    ? 'var(--app-success)'
                    : 'var(--app-muted)',
              }}
            >
              {notificationPermission === 'granted'
                ? dict.alertsActive
                : notificationPermission === 'denied'
                  ? dict.alertsBlocked
                  : notificationPermission === 'unsupported'
                    ? dict.alertsUnsupported
                    : dict.reminderDesc}
            </span>
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestNotificationPermission}
                className="min-h-[36px] rounded-lg px-3 text-xs font-bold whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--app-accent-soft)',
                  color: 'var(--app-accent)',
                }}
              >
                {dict.enableAlerts}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        {editingTask && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[46px] rounded-xl border px-5 text-sm font-semibold transition-colors sm:w-auto"
            style={{
              borderColor: 'var(--app-control-border)',
              backgroundColor: 'var(--app-surface)',
              color: 'var(--app-text)',
            }}
          >
            {dict.cancelEdit}
          </button>
        )}
        <button
          type="submit"
          className="min-h-[46px] w-full rounded-xl px-6 text-sm font-bold transition-opacity hover:opacity-90 sm:w-auto sm:min-w-[180px]"
          style={{
            backgroundColor: 'var(--app-accent)',
            color: 'var(--app-on-accent)',
          }}
        >
          {editingTask ? dict.saveChanges : dict.save}
        </button>
      </div>
    </form>
  );
};
