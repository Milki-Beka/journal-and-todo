import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import {
  A11Y_FINDINGS,
  AFTER_THEMES,
  BEFORE_THEMES,
  THEME_OPTIONS,
  buildContrastChecks,
} from '../data/plannerData';
import type { ThemeId } from '../types/planner';
import { formatRatio, getContrastRatio } from '../utils/contrast';

interface AuditPanelProps {
  theme: ThemeId;
  onSetTheme: (theme: ThemeId) => void;
  onClose?: () => void;
}

export const AuditPanel: React.FC<AuditPanelProps> = ({ theme, onSetTheme, onClose }) => {
  const checks = buildContrastChecks(theme);
  const beforePalette = BEFORE_THEMES[theme];
  const afterPalette = AFTER_THEMES[theme];
  const beforeFailures = checks.filter(
    (c) => getContrastRatio(c.beforeFg, c.beforeBg) < c.minRequired
  ).length;
  const afterPasses = checks.filter(
    (c) => getContrastRatio(c.afterFg, c.afterBg) >= c.minRequired
  ).length;

  return (
    <aside
      aria-label="Accessibility and color contrast audit"
      className="flex h-full flex-col gap-4 overflow-y-auto app-scroll rounded-2xl border p-5"
      style={{
        backgroundColor: 'var(--app-surface)',
        borderColor: 'var(--app-border)',
        color: 'var(--app-text)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Accessibility &amp; contrast audit</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--app-muted)' }}>
            Live WCAG 2.1 comparison for the{' '}
            <strong style={{ color: 'var(--app-text)' }}>{afterPalette.label}</strong> theme
            ({beforePalette.label} original vs. updated tokens)
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit panel"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Quick Theme Switcher to inspect all 5 themes */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Inspect contrast for theme"
      >
        {THEME_OPTIONS.map((option) => {
          const active = theme === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSetTheme(option.id)}
              className="min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--app-accent)' : 'var(--app-surface-alt)',
                borderColor: active ? 'var(--app-accent)' : 'var(--app-border)',
                color: active ? 'var(--app-on-accent)' : 'var(--app-text)',
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Clean summary line */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y py-2.5 text-xs font-semibold tabular-nums"
        style={{ borderColor: 'var(--app-border)' }}
      >
        <span
          className="inline-flex items-center gap-1.5"
          style={{ color: beforeFailures > 0 ? 'var(--app-danger)' : 'var(--app-success)' }}
        >
          {beforeFailures > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Original: {beforeFailures} fail{beforeFailures === 1 ? '' : 's'} of {checks.length}
        </span>
        <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
          ·
        </span>
        <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--app-success)' }}>
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Updated: {afterPasses}/{checks.length} passing AA
        </span>
      </div>

      {/* Contrast Comparison Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr
              className="border-b text-[11px] font-bold"
              style={{ borderColor: 'var(--app-border)', color: 'var(--app-muted)' }}
            >
              <th className="py-2 pr-2">Element pair</th>
              <th className="px-2 py-2 text-right tabular-nums">Before</th>
              <th className="py-2 pl-2 text-right tabular-nums">After</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--app-border)' }}>
            {checks.map((row) => {
              const beforeRatio = getContrastRatio(row.beforeFg, row.beforeBg);
              const afterRatio = getContrastRatio(row.afterFg, row.afterBg);
              const beforePass = beforeRatio >= row.minRequired;
              const afterPass = afterRatio >= row.minRequired;

              return (
                <tr key={row.id} style={{ borderColor: 'var(--app-border)' }}>
                  <td className="py-2.5 pr-2 align-top">
                    <div className="font-semibold" style={{ color: 'var(--app-text)' }}>
                      {row.pair}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--app-muted)' }}>
                      {row.context} · min {row.minRequired.toFixed(1)}:1
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right align-top tabular-nums">
                    <div className="inline-flex flex-col items-end gap-0.5">
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: row.beforeBg,
                          color: row.beforeFg,
                          border: '1px solid var(--app-border)',
                        }}
                      >
                        Aa
                      </span>
                      <span
                        className="font-semibold"
                        style={{ color: beforePass ? 'var(--app-success)' : 'var(--app-danger)' }}
                      >
                        {formatRatio(beforeRatio)} {beforePass ? 'Pass' : 'Fail'}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 pl-2 text-right align-top tabular-nums">
                    <div className="inline-flex flex-col items-end gap-0.5">
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: row.afterBg,
                          color: row.afterFg,
                          border: '1px solid var(--app-border)',
                        }}
                      >
                        Aa
                      </span>
                      <span
                        className="font-semibold"
                        style={{ color: afterPass ? 'var(--app-success)' : 'var(--app-danger)' }}
                      >
                        {formatRatio(afterRatio)} {afterPass ? 'Pass' : 'Fail'}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Findings List */}
      <div className="space-y-2.5 pt-2">
        <h3 className="text-xs font-bold" style={{ color: 'var(--app-muted)' }}>
          Key changes implemented ({A11Y_FINDINGS.length})
        </h3>
        <ul className="divide-y" style={{ borderColor: 'var(--app-border)' }}>
          {A11Y_FINDINGS.map((item) => (
            <li key={item.id} className="space-y-1 py-2.5 text-xs" style={{ borderColor: 'var(--app-border)' }}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
                <span
                  style={{
                    color:
                      item.severity === 'Critical'
                        ? 'var(--app-danger)'
                        : item.severity === 'Serious'
                          ? 'var(--app-warning)'
                          : 'var(--app-accent)',
                  }}
                >
                  {item.severity}
                </span>
                <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
                  ·
                </span>
                <span>{item.category}</span>
                <span aria-hidden="true" style={{ color: 'var(--app-muted)' }}>
                  ·
                </span>
                <span className="tabular-nums font-medium" style={{ color: 'var(--app-muted)' }}>
                  WCAG {item.wcag}
                </span>
              </div>
              <p style={{ color: 'var(--app-muted)' }}>{item.issue}</p>
              <p className="font-medium" style={{ color: 'var(--app-text)' }}>
                Fix: {item.fix}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
};
