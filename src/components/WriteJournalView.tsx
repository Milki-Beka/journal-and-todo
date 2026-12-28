import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, PenLine, RotateCcw, Trash2 } from 'lucide-react';
import { I18N } from '../data/plannerData';
import { exportSafeCanvasPng } from '../lib/cloudSync';
import type { CalendarMode, JournalEntry, Language, PlannerDay, ThemeId } from '../types/planner';

interface NormalizedPoint {
  x: number; // 0..1 relative to canvas width
  y: number; // 0..1 relative to canvas height
}

type WriteMode = 'type' | 'draw';

interface WriteJournalViewProps {
  lang: Language;
  calendar: CalendarMode;
  theme: ThemeId;
  days: PlannerDay[];
  selectedDayOffset: number;
  entries: JournalEntry[];
  onSaveEntry: (title: string, text: string, sketchDataUrl?: string, editingId?: string) => void;
  onDeleteEntry: (id: string) => void;
}

export const WriteJournalView: React.FC<WriteJournalViewProps> = ({
  lang,
  calendar,
  theme,
  days,
  selectedDayOffset,
  entries,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const dict = I18N[lang];
  const activeDay = days[selectedDayOffset] ?? days[0];
  const [writeMode, setWriteMode] = useState<WriteMode>('type');
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [strokes, setStrokes] = useState<NormalizedPoint[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<NormalizedPoint[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const drawingRef = useRef(false);

  // Redraw normalized ink strokes so drawings stay aligned across phone & desktop resizes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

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
  }, [strokes, currentStroke, theme, writeMode]);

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

  const switchWriteMode = (next: WriteMode) => {
    setWriteMode(next);
    if (next === 'type') {
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    }
  };

  const startEditing = (entry: JournalEntry) => {
    setEditingEntry(entry);
    setTitle(entry.title);
    setText(entry.text);
    setStrokes([]);
    setCurrentStroke([]);
    setWriteMode('type');
    window.setTimeout(() => textareaRef.current?.focus(), 30);
  };

  const cancelEditing = () => {
    setEditingEntry(null);
    setTitle('');
    setText('');
    setStrokes([]);
    setCurrentStroke([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let sketchDataUrl: string | undefined = editingEntry?.sketchDataUrl;
    if (strokes.length > 0 && canvasRef.current) {
      sketchDataUrl = exportSafeCanvasPng(canvasRef.current);
    }

    if (!title.trim() && !text.trim() && !sketchDataUrl) return;

    onSaveEntry(
      title.trim() || (lang === 'am' ? 'የቀን ማስታወሻ' : 'Journal note'),
      text.trim(),
      sketchDataUrl,
      editingEntry?.id
    );
    cancelEditing();
  };

  return (
    <section aria-labelledby="write-heading" className="space-y-4">
      {/* Header */}
      <div>
        <p className="text-xs font-bold tabular-nums" style={{ color: 'var(--app-accent)' }}>
          {calendar === 'eth'
            ? `${activeDay.ethFull} · ${activeDay.gregLabel}`
            : `${activeDay.gregFull} · ${activeDay.ethLabel}`}
        </p>
        <h1 id="write-heading" className="mt-0.5 text-2xl font-bold tracking-tight">
          {dict.journalTitle}
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--app-muted)' }}>
          {dict.journalSubtitle}
        </p>
      </div>

      {/* Unified Journal Editor */}
      <form
        onSubmit={handleSubmit}
        className="journal-card space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="journal-title-input" className="sr-only">
            {dict.journalTitlePlaceholder}
          </label>
          <input
            id="journal-title-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.journalTitlePlaceholder}
            className="min-h-[40px] flex-1 min-w-[160px] rounded-lg border bg-transparent px-3 text-sm font-semibold"
            style={{
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          />

          <div
            role="group"
            aria-label={lang === 'am' ? 'የመጻፊያ ዘዴ' : 'Journal input mode'}
            className="inline-flex items-center gap-1 rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--app-surface-alt)',
              borderColor: 'var(--app-border)',
            }}
          >
            <button
              type="button"
              aria-pressed={writeMode === 'type'}
              onClick={() => switchWriteMode('type')}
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
              onClick={() => switchWriteMode('draw')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors"
              style={
                writeMode === 'draw'
                  ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-on-accent)' }
                  : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
              }
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              {dict.draw}
            </button>
          </div>
        </div>

        {(writeMode === 'draw' || strokes.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--app-muted)' }}>
              {writeMode === 'draw'
                ? lang === 'am'
                  ? `ከታች ባሉት መስመሮች ላይ ይሳሉ (${strokes.length})`
                  : `Draw on the lines below (${strokes.length} stroke${strokes.length === 1 ? '' : 's'})`
                : lang === 'am'
                  ? `${strokes.length} የእጅ ጽሁፍ መስመሮች`
                  : `${strokes.length} handwritten stroke${strokes.length === 1 ? '' : 's'} on this page`}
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

        {/* Shared Lined Paper Page */}
        <div
          className="lined-paper relative h-[288px] w-full overflow-hidden rounded-xl border border-dashed"
          style={{ borderColor: 'var(--app-control-border)' }}
        >
          <textarea
            id="journal-page-textarea"
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={writeMode === 'draw'}
            placeholder={
              writeMode === 'draw'
                ? lang === 'am'
                  ? 'በጣትዎ ወይም በመዳፊትዎ ይሳሉ...'
                  : 'Draw with your finger or mouse, or switch to Keyboard to type...'
                : dict.journalBodyPlaceholder
            }
            aria-label={dict.journalSubtitle}
            className={`font-hand relative z-10 h-full w-full resize-none bg-transparent px-3.5 py-0.5 text-2xl leading-[32px] focus:outline-none ${
              writeMode === 'draw' ? 'pointer-events-none select-none' : ''
            }`}
            style={{ color: 'var(--app-text)' }}
          />
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            role="img"
            aria-label="Freehand journal drawing layer"
            className={`absolute inset-0 h-full w-full touch-none ${
              writeMode === 'draw' ? 'z-20 cursor-crosshair' : 'z-0 pointer-events-none opacity-80'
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
            className="min-h-[46px] w-full rounded-xl px-5 text-sm font-bold transition-opacity hover:opacity-90 sm:w-auto sm:min-w-[180px]"
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-on-accent)',
            }}
          >
            {editingEntry ? dict.updateJournalPage : dict.saveJournalPage}
          </button>
        </div>
      </form>

      {/* Saved Pages */}
      <div className="space-y-2.5 pt-1">
        <h2 className="px-0.5 text-xs font-bold" style={{ color: 'var(--app-muted)' }}>
          {dict.savedPages} ({entries.length})
        </h2>

        {entries.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm"
            style={{ borderColor: 'var(--app-control-border)', color: 'var(--app-muted)' }}
          >
            {dict.noPages}
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--app-surface)',
                  borderColor: 'var(--app-border)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold" style={{ color: 'var(--app-text)' }}>
                      {entry.title}
                    </h3>
                    <p
                      className="text-xs font-medium tabular-nums"
                      style={{ color: 'var(--app-muted)' }}
                    >
                      {entry.dateLabel}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditing(entry)}
                      aria-label={`${dict.edit} ${entry.title}`}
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
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`${dict.delete} ${entry.title}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: 'var(--app-danger-bg)',
                        color: 'var(--app-danger)',
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {entry.text && (
                  <p
                    className="font-hand mt-2 whitespace-pre-wrap text-2xl leading-snug"
                    style={{ color: 'var(--app-text)' }}
                  >
                    {entry.text}
                  </p>
                )}

                {entry.sketchDataUrl && (
                  <div
                    className="lined-paper mt-2.5 overflow-hidden rounded-xl border border-dashed p-2"
                    style={{ borderColor: 'var(--app-control-border)' }}
                  >
                    <img
                      src={entry.sketchDataUrl}
                      alt={`Handwritten page for ${entry.title}`}
                      className="max-h-44 w-auto object-contain"
                    />
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
