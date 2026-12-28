import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Keyboard, PenLine, RotateCcw, Settings, Trash2 } from 'lucide-react';
import { I18N, MOOD_OPTIONS } from '../data/plannerData';
import { exportSafeCanvasPng } from '../lib/cloudSync';
import type { Language, MoodName, ReflectionItem, ThemeId } from '../types/planner';
import { formatTimeDisplay } from '../utils/contrast';
import { getIsoDateKey } from '../utils/ethiopianCalendar';
import { MoodIcon } from './MoodIcon';

interface NormalizedPoint {
  x: number; // 0..1 relative to canvas width
  y: number; // 0..1 relative to canvas height
}

type JournalWriteMode = 'type' | 'draw';

interface ReflectionViewProps {
  lang: Language;
  theme: ThemeId;
  reflectionTime: string;
  onOpenSettings: () => void;
  reflections: ReflectionItem[];
  onSaveReflection: (
    mood: MoodName,
    score: number,
    text: string,
    sketchDataUrl?: string,
    editingId?: string
  ) => void;
  onDeleteReflection: (id: string) => void;
}

function toMinutes(timeStr: string): number {
  const [hRaw, mRaw] = timeStr.split(':');
  const h = parseInt(hRaw ?? '21', 10);
  const m = parseInt(mRaw ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 21 * 60;
  return h * 60 + m;
}

function getCurrentMinutes(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

function formatCountdown(remainingMinutes: number): string {
  const hours = Math.floor(remainingMinutes / 60);
  const mins = remainingMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(1, mins)}m`;
}

export const ReflectionView: React.FC<ReflectionViewProps> = ({
  lang,
  theme,
  reflectionTime,
  onOpenSettings,
  reflections,
  onSaveReflection,
  onDeleteReflection,
}) => {
  const dict = I18N[lang];
  const [selectedMood, setSelectedMood] = useState<{ name: MoodName; score: number }>({
    name: 'Calm',
    score: 4,
  });
  const [writeMode, setWriteMode] = useState<JournalWriteMode>('type');
  const [text, setText] = useState('');
  const [editingEntry, setEditingEntry] = useState<ReflectionItem | null>(null);
  const [strokes, setStrokes] = useState<NormalizedPoint[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<NormalizedPoint[]>([]);
  const [now, setNow] = useState<Date>(() => new Date());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const drawingRef = useRef(false);

  // Refresh clock every 30s so reflection unlocks automatically at the scheduled time
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const scheduledMinutes = toMinutes(reflectionTime);
  const currentMinutes = getCurrentMinutes(now);
  const isReflectionOpen = currentMinutes >= scheduledMinutes;
  const minutesUntilOpen = Math.max(0, scheduledMinutes - currentMinutes);
  const currentTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const todayIso = getIsoDateKey(now);
  const todayReflection = reflections.find((entry) => entry.isoDate === todayIso) ?? null;

  const showEditor = (isReflectionOpen && !todayReflection) || editingEntry !== null;

  // Redraw normalized strokes so handwriting stays aligned across phone & desktop resizes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !showEditor) return;

    const resizeAndDraw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.strokeStyle = theme === 'dark' || theme === 'espresso' ? '#f5efe7' : '#261e18';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const all = currentStroke.length ? [...strokes, currentStroke] : strokes;
      for (const stroke of all) {
        if (stroke.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x * rect.width, stroke[0].y * rect.height);
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x * rect.width, stroke[i].y * rect.height);
        }
        ctx.stroke();
      }
    };

    resizeAndDraw();
    window.addEventListener('resize', resizeAndDraw);
    return () => window.removeEventListener('resize', resizeAndDraw);
  }, [strokes, currentStroke, theme, writeMode, showEditor]);

  const getNormalizedPointerPos = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / w)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / h)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (writeMode !== 'draw') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    setCurrentStroke([getNormalizedPointerPos(e)]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || writeMode !== 'draw') return;
    const pt = getNormalizedPointerPos(e);
    setCurrentStroke((prev) => [...prev, pt]);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setCurrentStroke((prev) => {
      if (prev.length > 0) {
        setStrokes((existing) => [...existing, prev]);
      }
      return [];
    });
  };

  const handleToggleWriteMode = (nextMode: JournalWriteMode) => {
    setWriteMode(nextMode);
    if (nextMode === 'type') {
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    }
  };

  const startEditing = (entry: ReflectionItem) => {
    setEditingEntry(entry);
    setSelectedMood({ name: entry.mood, score: entry.score });
    setText(entry.text);
    setStrokes([]);
    setCurrentStroke([]);
    setWriteMode('type');
    window.setTimeout(() => textareaRef.current?.focus(), 30);
  };

  const cancelEditing = () => {
    setEditingEntry(null);
    setText('');
    setStrokes([]);
    setCurrentStroke([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditor) return;

    let sketchDataUrl: string | undefined = editingEntry?.sketchDataUrl;
    if (strokes.length > 0 && canvasRef.current) {
      sketchDataUrl = exportSafeCanvasPng(canvasRef.current);
    }

    const cleaned =
      text.trim() ||
      (sketchDataUrl
        ? `Handwritten reflection (${selectedMood.name})`
        : `Felt ${selectedMood.name.toLowerCase()} today.`);

    onSaveReflection(selectedMood.name, selectedMood.score, cleaned, sketchDataUrl, editingEntry?.id);
    cancelEditing();
  };

  return (
    <section aria-labelledby="reflect-heading" className="space-y-4">
      <div>
        <p className="text-xs font-bold tabular-nums" style={{ color: 'var(--app-accent)' }}>
          {dict.reflectKicker} · {formatTimeDisplay(reflectionTime)}
        </p>
        <h1 id="reflect-heading" className="mt-0.5 text-2xl font-bold tracking-tight">
          {dict.reflectTitle}
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--app-muted)' }}>
          {dict.reflectSubtitle} · {lang === 'am' ? 'መለኪያ 1 (ከባድ) እስከ 5 (ደስተኛ)' : 'Scale 1 (Heavy) to 5 (Joyful)'}
        </p>
      </div>

      {/* Scheduled Time Gate or Already Reflected Today */}
      {!showEditor ? (
        !isReflectionOpen ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-3 rounded-2xl border border-dashed p-6 text-center"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
            }}
          >
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--app-accent-soft)',
                color: 'var(--app-accent)',
              }}
            >
              <Clock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">
                {lang === 'am'
                  ? `ግምገማ በ${formatTimeDisplay(reflectionTime)} ይከፈታል`
                  : `Reflection opens at ${formatTimeDisplay(reflectionTime)}`}
              </h2>
              <p className="text-sm tabular-nums" style={{ color: 'var(--app-muted)' }}>
                {lang === 'am'
                  ? `አሁን ሰዓቱ ${formatTimeDisplay(currentTimeStr)} ነው · በ${formatCountdown(minutesUntilOpen)} ይከፈታል`
                  : `It's currently ${formatTimeDisplay(currentTimeStr)} · Unlocks in ${formatCountdown(minutesUntilOpen)}`}
              </p>
            </div>
            <p className="mx-auto max-w-md text-xs" style={{ color: 'var(--app-muted)' }}>
              {lang === 'am'
                ? 'የዕለት ስሜት ግምገማ የተቀናበረው ሰዓት ሲደርስ ብቻ ይከፈታል። የቀድሞ ማስታወሻዎችዎን ከታች ማየት ይችላሉ።'
                : 'Daily mood reflections unlock once your scheduled time arrives. You can browse past entries below anytime.'}
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
              style={{
                borderColor: 'var(--app-control-border)',
                color: 'var(--app-text)',
                backgroundColor: 'var(--app-surface-alt)',
              }}
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              {lang === 'am' ? 'ሰዓቱን በቅንብር ይቀይሩ' : 'Adjust time in Settings'}
            </button>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="space-y-3 rounded-2xl border p-5 text-center"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
            }}
          >
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--app-success-bg)',
                color: 'var(--app-success)',
              }}
            >
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">{dict.reflectedTodayTitle}</h2>
              <p className="mx-auto max-w-md text-xs" style={{ color: 'var(--app-muted)' }}>
                {dict.reflectedTodayBody}
              </p>
            </div>
            {todayReflection && (
              <button
                type="button"
                onClick={() => startEditing(todayReflection)}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl px-4 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-on-accent)',
                }}
              >
                {dict.editTodayReflection}
              </button>
            )}
          </div>
        )
      ) : (
        <>
          {/* Mood Selector with transparent 1-5 numeric score */}
          <div
            role="group"
            aria-label={lang === 'am' ? 'ስሜትዎን ከ1 እስከ 5 ይምረጡ' : "Select today's mood on a scale of 1 to 5"}
            className="grid grid-cols-5 gap-2"
          >
            {MOOD_OPTIONS.map((option) => {
              const active = selectedMood.name === option.name;
              return (
                <button
                  key={option.name}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${lang === 'am' ? option.amLabel : option.label}, ${option.score} out of 5`}
                  onClick={() => setSelectedMood({ name: option.name, score: option.score })}
                  className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2.5 transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--app-accent-soft)' : 'var(--app-surface)',
                    borderColor: active ? 'var(--app-accent)' : 'var(--app-border)',
                    color: active ? 'var(--app-accent)' : 'var(--app-text)',
                  }}
                >
                  <MoodIcon mood={option.name} className="h-7 w-7" />
                  <span className="text-xs font-semibold leading-tight">
                    {lang === 'am' ? option.amLabel : option.label}
                  </span>
                  <span
                    className="text-[11px] font-bold leading-none tabular-nums"
                    style={{ color: active ? 'var(--app-accent)' : 'var(--app-muted)' }}
                  >
                    {option.score}/5
                  </span>
                </button>
              );
            })}
          </div>

          {/* Shared Writing Space: Draw or Type on the exact same lined paper */}
          <form
            onSubmit={handleSubmit}
            className="journal-card space-y-3 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="reflection-textarea"
                className="text-sm font-bold"
                style={{ color: 'var(--app-accent)' }}
              >
                {dict.whyLabel}
              </label>

              <div
                role="group"
                aria-label={lang === 'am' ? 'የመጻፊያ ዘዴ' : 'Journal writing mode'}
                className="inline-flex items-center gap-1 rounded-xl border p-0.5"
                style={{
                  backgroundColor: 'var(--app-surface-alt)',
                  borderColor: 'var(--app-border)',
                }}
              >
                <button
                  type="button"
                  aria-pressed={writeMode === 'type'}
                  onClick={() => handleToggleWriteMode('type')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors"
                  style={
                    writeMode === 'type'
                      ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-on-accent)' }
                      : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                  }
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                  {dict.keyboard}
                </button>
                <button
                  type="button"
                  aria-pressed={writeMode === 'draw'}
                  onClick={() => handleToggleWriteMode('draw')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors"
                  style={
                    writeMode === 'draw'
                      ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-on-accent)' }
                      : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                  }
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  {dict.writeMode}
                </button>
              </div>
            </div>

            {(writeMode === 'draw' || strokes.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span style={{ color: 'var(--app-muted)' }}>
                  {writeMode === 'draw'
                    ? lang === 'am'
                      ? `ከታች ባሉት መስመሮች ላይ ይሳሉ (${strokes.length})`
                      : `Draw directly on the lines below (${strokes.length} stroke${strokes.length === 1 ? '' : 's'})`
                    : lang === 'am'
                      ? `${strokes.length} የእጅ ጽሁፍ መስመሮች`
                      : `${strokes.length} handwritten stroke${strokes.length === 1 ? '' : 's'} layered behind your text`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                    disabled={strokes.length === 0}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--app-surface-alt)',
                      color: 'var(--app-text)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {dict.undo}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStrokes([]);
                      setCurrentStroke([]);
                    }}
                    disabled={strokes.length === 0}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--app-danger-bg)',
                      color: 'var(--app-danger)',
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {dict.clearInk}
                  </button>
                </div>
              </div>
            )}

            <div
              className="lined-paper relative h-[196px] w-full overflow-hidden rounded-xl border border-dashed"
              style={{ borderColor: 'var(--app-control-border)' }}
            >
              <textarea
                id="reflection-textarea"
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                readOnly={writeMode === 'draw'}
                placeholder={
                  writeMode === 'draw'
                    ? lang === 'am'
                      ? 'በጣትዎ ወይም በመዳፊትዎ ይሳሉ...'
                      : 'Switch to Keyboard to type, or draw with your finger/mouse here...'
                    : dict.whyPlaceholder
                }
                aria-label={dict.whyLabel}
                className={`font-hand relative z-10 h-full w-full resize-none bg-transparent px-3 py-1 text-2xl leading-[32px] focus:outline-none ${
                  writeMode === 'draw' ? 'pointer-events-none select-none' : ''
                }`}
                style={{
                  color: 'var(--app-text)',
                }}
              />

              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                role="img"
                aria-label="Freehand journal handwriting canvas"
                className={`absolute inset-0 h-full w-full touch-none ${
                  writeMode === 'draw' ? 'z-20 cursor-crosshair' : 'z-0 pointer-events-none opacity-75'
                }`}
              />
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {editingEntry && (
                <button
                  type="button"
                  onClick={cancelEditing}
                  className="min-h-[46px] rounded-xl border px-5 text-sm font-semibold"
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
                className="min-h-[46px] w-full rounded-xl px-5 text-sm font-bold transition-opacity hover:opacity-90 sm:w-auto sm:min-w-[200px]"
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-on-accent)',
                }}
              >
                {editingEntry ? dict.updateReflect : dict.saveReflect}
              </button>
            </div>
          </form>
        </>
      )}

      {/* Saved Entries */}
      <div className="space-y-2.5 pt-1">
        <h2 className="px-0.5 text-xs font-bold" style={{ color: 'var(--app-muted)' }}>
          {dict.recentEntries} ({reflections.length})
        </h2>
        {reflections.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm"
            style={{ borderColor: 'var(--app-control-border)', color: 'var(--app-muted)' }}
          >
            {dict.noReflections}
          </div>
        ) : (
          <div className="space-y-2.5">
            {reflections.map((entry) => {
              const moodMeta = MOOD_OPTIONS.find((m) => m.name === entry.mood);
              const moodText = lang === 'am' ? moodMeta?.amLabel ?? entry.mood : moodMeta?.label ?? entry.mood;
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border p-4"
                  style={{
                    backgroundColor: 'var(--app-surface)',
                    borderColor: 'var(--app-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold">
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--app-accent)' }}>
                        <MoodIcon mood={entry.mood} className="h-5 w-5" />
                        {moodText}
                      </span>
                      <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
                        ·
                      </span>
                      <span className="tabular-nums" style={{ color: 'var(--app-text)' }}>
                        {entry.score}/5
                      </span>
                      <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
                        ·
                      </span>
                      <span className="tabular-nums font-medium" style={{ color: 'var(--app-muted)' }}>
                        {entry.dateLabel}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditing(entry)}
                        aria-label={`${dict.edit} ${entry.dateLabel}`}
                        className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--app-surface-alt)',
                          color: 'var(--app-text)',
                        }}
                      >
                        {dict.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteReflection(entry.id)}
                        aria-label={`${dict.delete} ${entry.dateLabel}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: 'var(--app-danger-bg)',
                          color: 'var(--app-danger)',
                        }}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="font-hand mt-2 text-2xl leading-snug" style={{ color: 'var(--app-text)' }}>
                    {entry.text}
                  </p>
                  {entry.sketchDataUrl && (
                    <div
                      className="lined-paper mt-2.5 overflow-hidden rounded-xl border border-dashed p-2"
                      style={{ borderColor: 'var(--app-control-border)' }}
                    >
                      <img
                        src={entry.sketchDataUrl}
                        alt={`Handwritten journal note from ${entry.dateLabel}`}
                        className="max-h-36 w-auto object-contain"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
