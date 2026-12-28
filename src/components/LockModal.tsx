import React, { useEffect, useRef, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { I18N } from '../data/plannerData';
import type { Language } from '../types/planner';
import { verifyPinAgainstHash } from '../utils/pinHash';

interface LockModalProps {
  open: boolean;
  lang: Language;
  expectedPinHash: string;
  isDefaultPin: boolean;
  onUnlock: () => void;
}

export const LockModal: React.FC<LockModalProps> = ({
  open,
  lang,
  expectedPinHash,
  isDefaultPin,
  onUnlock,
}) => {
  const dict = I18N[lang];
  const [pin, setPin] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [verifying, setVerifying] = useState(false);
  const firstKeyRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setPin('');
    setStatusMessage('');
    setVerifying(false);
    window.setTimeout(() => firstKeyRef.current?.focus(), 30);
  }, [open]);

  const checkPin = async (candidate: string) => {
    setVerifying(true);
    try {
      const ok = await verifyPinAgainstHash(candidate, expectedPinHash, 'local');
      if (ok) {
        setPin('');
        onUnlock();
      } else {
        setPin('');
        setStatusMessage(
          isDefaultPin
            ? lang === 'am'
              ? 'ፒኑ ትክክል አይደለም። ነባሪ ፒን 1234 ይሞክሩ።'
              : 'Incorrect PIN. Default PIN is 1234 until changed in Insights.'
            : lang === 'am'
              ? 'ፒኑ ትክክል አይደለም። እንደገና ይሞክሩ።'
              : 'Incorrect PIN. Please try again.'
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (verifying) return;
    setStatusMessage('');
    setPin((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + digit;
      if (next.length === 4) {
        void checkPin(next);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Tab' && dialogRef.current) {
        // Basic focus trap inside the lock dialog
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-dialog-title"
      aria-describedby="lock-dialog-desc"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md"
      style={{ backgroundColor: 'var(--app-bg)' }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-xs rounded-3xl border p-6 text-center shadow-lg"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
          color: 'var(--app-text)',
        }}
      >
        <div
          className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: 'var(--app-accent-soft)',
            color: 'var(--app-accent)',
          }}
        >
          <Lock className="h-7 w-7" aria-hidden="true" />
        </div>
        <h2 id="lock-dialog-title" className="text-xl font-bold">
          {dict.lockTitle}
        </h2>
        <p id="lock-dialog-desc" className="mt-1 text-xs" style={{ color: 'var(--app-muted)' }}>
          {isDefaultPin ? (
            lang === 'am' ? (
              <>
                ነባሪ ፒን <strong>1234</strong> ያስገቡ።
              </>
            ) : (
              <>
                Enter default PIN <strong>1234</strong> using the keypad or keyboard.
              </>
            )
          ) : (
            dict.lockDesc
          )}
        </p>

        {/* PIN entry indicator */}
        <div
          className="my-4 flex items-center justify-center gap-3"
          aria-label={`${pin.length} of 4 digits entered`}
        >
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className="h-4 w-4 rounded-full border-2 transition-colors"
              style={{
                borderColor: 'var(--app-accent)',
                backgroundColor: idx < pin.length ? 'var(--app-accent)' : 'transparent',
              }}
            />
          ))}
        </div>

        <p
          aria-live="assertive"
          className="mb-3 min-h-[18px] text-xs font-semibold"
          style={{ color: 'var(--app-danger)' }}
        >
          {statusMessage}
        </p>

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              ref={digit === '1' ? firstKeyRef : undefined}
              type="button"
              disabled={verifying}
              onClick={() => appendDigit(digit)}
              className="min-h-[48px] rounded-xl border text-base font-bold tabular-nums transition-opacity hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: 'var(--app-surface-alt)',
                borderColor: 'var(--app-control-border)',
                color: 'var(--app-text)',
              }}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={verifying}
            onClick={() => setPin('')}
            aria-label={lang === 'am' ? 'ሁሉንም አጥፋ' : 'Clear PIN'}
            className="min-h-[48px] rounded-xl border text-xs font-semibold disabled:opacity-50"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-muted)',
            }}
          >
            {lang === 'am' ? 'አጥፋ' : 'Clear'}
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => appendDigit('0')}
            className="min-h-[48px] rounded-xl border text-base font-bold tabular-nums disabled:opacity-50"
            style={{
              backgroundColor: 'var(--app-surface-alt)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          >
            0
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => setPin((prev) => prev.slice(0, -1))}
            aria-label={lang === 'am' ? 'የመጨረሻውን አሃዝ ሰርዝ' : 'Delete last digit'}
            className="flex min-h-[48px] items-center justify-center rounded-xl border text-xs font-semibold disabled:opacity-50"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          >
            <Delete className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
