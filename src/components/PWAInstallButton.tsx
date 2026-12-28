import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import type { Language } from '../types/planner';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div
        className="flex flex-wrap items-center justify-between gap-3 p-4"
        style={{ borderColor: 'var(--app-border)' }}
      >
        <div className="min-w-0">
          <div className="text-sm font-semibold">
            {lang === 'am' ? 'መተግበሪያውን በስልክ ይጫኑ' : 'Install app shortcut'}
          </div>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--app-muted)' }}>
            {lang === 'am'
              ? 'ከመነሻ ስክሪን በፍጥነት ለመክፈት አዶውን ያክሉ'
              : 'Add Handwritten Planner with its custom icon to your home screen'}
          </p>
        </div>

        {isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-on-accent)',
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {lang === 'am' ? 'መተግበሪያ ጫን' : 'Install app'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--app-surface-alt)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          >
            <Share className="h-4 w-4" aria-hidden="true" />
            {isIOS
              ? lang === 'am'
                ? 'በiPhone አክል'
                : 'Add on iPhone'
              : lang === 'am'
                ? 'መመሪያ እይ'
                : 'How to add'}
          </button>
        )}
      </div>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          style={{ backgroundColor: 'rgba(20, 16, 12, 0.55)' }}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border p-5 shadow-xl"
            style={{
              backgroundColor: 'var(--app-surface)',
              borderColor: 'var(--app-border)',
              color: 'var(--app-text)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id="install-guide-title" className="text-base font-bold">
                {lang === 'am' ? 'ወደ መነሻ ስክሪን ያክሉ' : 'Add to Home Screen'}
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={lang === 'am' ? 'ዝጋ' : 'Close'}
                className="flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ color: 'var(--app-muted)' }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-3 rounded-xl border p-3" style={{ borderColor: 'var(--app-border)', backgroundColor: 'var(--app-surface-alt)' }}>
              <img
                src="/pwa-192x192.png"
                alt="Handwritten Planner app icon"
                className="h-12 w-12 rounded-xl"
              />
              <div>
                <div className="text-sm font-bold">Planner</div>
                <div className="text-xs" style={{ color: 'var(--app-muted)' }}>
                  Handwritten Planner &amp; Mood Journal
                </div>
              </div>
            </div>

            <ol className="space-y-2 text-xs leading-relaxed" style={{ color: 'var(--app-text)' }}>
              <li>
                <strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> button, then tap{' '}
                <strong>Add to Home Screen</strong>.
              </li>
              <li>
                <strong>Android (Chrome):</strong> Tap the <strong>⋮</strong> menu, then tap{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="min-h-[44px] w-full rounded-xl text-xs font-bold"
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-on-accent)',
              }}
            >
              {lang === 'am' ? 'ገባኝ' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
