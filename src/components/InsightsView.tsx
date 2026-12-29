import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  PauseCircle,
  Upload,
} from 'lucide-react';
import { I18N, MOOD_OPTIONS, THEME_OPTIONS } from '../data/plannerData';
import type { DesignMode, Language, ThemeId } from '../types/planner';
import { verifyPinAgainstHash } from '../utils/pinHash';
import { ToggleSwitch } from './ToggleSwitch';
import { PWAInstallButton } from './PWAInstallButton';

interface InsightsViewProps {
  lang: Language;
  theme: ThemeId;
  design: DesignMode;
  onSetDesign: (design: DesignMode) => void;
  weeklyScores: number[];
  reflectionTime: string;
  onChangeReflectionTime: (nextTime: string) => void;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onToggleNotifications: () => void;
  onTestReminder: () => void;
  offlineBackup: boolean;
  privacyEnabled: boolean;
  currentPinHash: string;
  isDefaultPin: boolean;
  user: User | null;
  authReady: boolean;
  cloudBusy: boolean;
  isOnline: boolean;
  hasPendingWrites: boolean;
  unsyncedLocalCount: number;
  hasLocalSnapshotToUpload: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onUploadLocal: () => void;
  onSetTheme: (theme: ThemeId) => void;
  onToggleOfflineBackup: () => void;
  onTogglePrivacyEnabled: () => void;
  onLockNow: () => void;
  onChangePin: (nextPin: string) => void;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_DAYS_AM = ['ሰኞ', 'ማክ', 'ረቡ', 'ሐሙ', 'አር', 'ቅዳ', 'እሁ'];

export const InsightsView: React.FC<InsightsViewProps> = ({
  lang,
  theme,
  design,
  onSetDesign,
  weeklyScores,
  reflectionTime,
  onChangeReflectionTime,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
  onTestReminder,
  offlineBackup,
  privacyEnabled,
  currentPinHash,
  isDefaultPin,
  user,
  authReady,
  cloudBusy,
  isOnline,
  hasPendingWrites,
  unsyncedLocalCount,
  hasLocalSnapshotToUpload,
  onSignIn,
  onSignOut,
  onUploadLocal,
  onSetTheme,
  onToggleOfflineBackup,
  onTogglePrivacyEnabled,
  onLockNow,
  onChangePin,
}) => {
  const dict = I18N[lang];
  const [showPinForm, setShowPinForm] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');

  const width = 340;
  const height = 104;
  const padX = 24;
  const padY = 14;
  const dayLabels = lang === 'am' ? WEEK_DAYS_AM : WEEK_DAYS;

  const points = weeklyScores.map((score, i) => {
    const x = padX + (i * (width - padX * 2)) / (weeklyScores.length - 1);
    const y = height - padY - ((score - 1) / 4) * (height - padY * 2);
    return { x, y, score, day: dayLabels[i] };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;
  const average = weeklyScores.reduce((sum, val) => sum + val, 0) / weeklyScores.length;

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    const matchesCurrent = await verifyPinAgainstHash(oldPin, currentPinHash, 'local');
    if (!matchesCurrent) {
      setPinError(
        lang === 'am' ? 'የአሁኑ ፒን አይዛመድም።' : 'Current PIN does not match.'
      );
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setPinError(
        lang === 'am' ? 'አዲሱ ፒን 4 አሃዞች መሆን አለበት።' : 'New PIN must be exactly 4 digits.'
      );
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(
        lang === 'am'
          ? 'አዲሱ ፒን እና ማረጋገጫው አይዛመዱም።'
          : 'New PIN and confirmation do not match.'
      );
      return;
    }

    onChangePin(newPin);
    setOldPin('');
    setNewPin('');
    setConfirmPin('');
    setShowPinForm(false);
  };

  return (
    <section aria-labelledby="insights-heading" className="space-y-4">
      <div>
        <h1 id="insights-heading" className="text-2xl font-bold tracking-tight">
          {dict.insightsTitle}
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: 'var(--app-muted)' }}>
          {dict.insightsSubtitle}
        </p>
      </div>

      {/* Mood Trend Chart Card */}
      <div
        className="space-y-3 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold">{dict.weeklyMoodTrend}</h2>
          <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--app-muted)' }}>
            {lang === 'am' ? 'አማካይ' : 'Avg'} {average.toFixed(1)} / 5
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width} ${height + 24}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-labelledby="mood-chart-title mood-chart-desc"
        >
          <title id="mood-chart-title">{dict.weeklyMoodTrend}</title>
          <desc id="mood-chart-desc">
            Scores out of 5: {points.map((p) => `${p.day} ${p.score.toFixed(1)}`).join(', ')}.
          </desc>
          <defs>
            <linearGradient id="moodAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--app-accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--app-accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={height}
            x2={width - padX}
            y2={height}
            stroke="var(--app-control-border)"
            strokeWidth="1"
          />
          <path d={areaPath} fill="url(#moodAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke="var(--app-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {points.map((point) => (
            <g key={point.day}>
              <circle
                cx={point.x}
                cy={point.y}
                r="4.5"
                fill="var(--app-surface)"
                stroke="var(--app-accent)"
                strokeWidth="2.2"
              />
              <text
                x={point.x}
                y={point.y - 10}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--app-text)"
              >
                {point.score.toFixed(1)}
              </text>
              <text
                x={point.x}
                y={height + 16}
                textAnchor="middle"
                fontSize="11"
                fill="var(--app-muted)"
              >
                {point.day}
              </text>
            </g>
          ))}
        </svg>

        {/* Mood Number Scale Key */}
        <div
          className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t pt-2.5 text-xs"
          style={{ borderColor: 'var(--app-border)', color: 'var(--app-muted)' }}
        >
          <span className="font-semibold" style={{ color: 'var(--app-text)' }}>
            {dict.scaleLabel}
          </span>
          {[...MOOD_OPTIONS].reverse().map((option, idx) => (
            <React.Fragment key={option.name}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span className="tabular-nums">
                {option.score} {lang === 'am' ? option.amLabel : option.label}
              </span>
            </React.Fragment>
          ))}
        </div>

        {/* Screen-reader data table alternative */}
        <table className="sr-only">
          <caption>Weekly mood scores out of 5</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.day}>
                <td>{point.day}</td>
                <td>{point.score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* App Settings */}
      <div
        className="divide-y rounded-2xl border"
        style={{
          backgroundColor: 'var(--app-surface)',
          borderColor: 'var(--app-border)',
        }}
      >
        {/* Cloud Account & Cross-Device Sync */}
        <div className="space-y-3 p-4" style={{ borderColor: 'var(--app-border)' }}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold">{dict.cloudSyncTitle}</div>
              {!authReady ? (
                <p className="mt-0.5 text-xs" style={{ color: 'var(--app-muted)' }}>
                  {lang === 'am' ? 'መለያ በመፈተሽ ላይ...' : 'Checking account session...'}
                </p>
              ) : user ? (
                <div className="mt-0.5 space-y-0.5">
                  <p
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{
                      color: !isOnline
                        ? 'var(--app-warning)'
                        : hasPendingWrites || unsyncedLocalCount > 0
                          ? 'var(--app-accent)'
                          : 'var(--app-success)',
                    }}
                  >
                    {!isOnline ? (
                      <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {!isOnline
                      ? dict.syncOffline
                      : hasPendingWrites
                        ? lang === 'am'
                          ? 'ለውጦችን በማመሳሰል ላይ...'
                          : 'Syncing pending changes...'
                        : unsyncedLocalCount > 0
                          ? `${unsyncedLocalCount} ${dict.syncLocalNotice}`
                          : lang === 'am'
                            ? 'በሁሉም መሳሪያዎች ተመሳስሏል'
                            : 'Synced live across devices'}
                  </p>
                  <p className="truncate text-xs" style={{ color: 'var(--app-muted)' }}>
                    {user.displayName ? `${user.displayName} · ` : ''}
                    {user.email}
                  </p>
                </div>
              ) : (
                <p
                  className="mt-0.5 flex items-center gap-1.5 text-xs font-medium"
                  style={{ color: 'var(--app-muted)' }}
                >
                  <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {lang === 'am'
                    ? 'በስልክ እና በኮምፒዩተር ለማመሳሰል ይግቡ'
                    : 'Sign in with Google to sync phone and desktop'}
                </p>
              )}
            </div>

            {authReady && !user && (
              <button
                type="button"
                disabled={cloudBusy}
                onClick={onSignIn}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-on-accent)',
                }}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {cloudBusy
                  ? lang === 'am'
                    ? 'በመግባት ላይ...'
                    : 'Signing in...'
                  : lang === 'am'
                    ? 'በGoogle ይግቡ'
                    : 'Sign in with Google'}
              </button>
            )}
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              {hasLocalSnapshotToUpload && (
                <button
                  type="button"
                  disabled={cloudBusy || !isOnline}
                  onClick={onUploadLocal}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--app-accent-soft)',
                    borderColor: 'var(--app-accent)',
                    color: 'var(--app-accent)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {cloudBusy
                    ? lang === 'am'
                      ? 'በመጫን ላይ...'
                      : 'Syncing...'
                    : unsyncedLocalCount > 0
                      ? `${dict.syncNow} (${unsyncedLocalCount})`
                      : dict.syncNow}
                </button>
              )}
              <button
                type="button"
                disabled={cloudBusy}
                onClick={onSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--app-surface-alt)',
                  borderColor: 'var(--app-control-border)',
                  color: 'var(--app-text)',
                }}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'am' ? 'ውጣ' : 'Sign out'}
              </button>
            </div>
          )}
        </div>

        {/* Scheduled Daily Reflection Time */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 p-4"
          style={{ borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--app-accent-soft)',
                color: 'var(--app-accent)',
              }}
            >
              <Clock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <label htmlFor="settings-reflection-time" className="block text-sm font-semibold">
                {dict.reflectAt}
              </label>
              <p className="text-xs" style={{ color: 'var(--app-muted)' }}>
                {lang === 'am'
                  ? 'የዕለት ስሜት ግምገማ የሚከፈትበት ሰዓት'
                  : 'Daily time when Reflect unlocks for check-in'}
              </p>
            </div>
          </div>
          <input
            id="settings-reflection-time"
            type="time"
            value={reflectionTime}
            onChange={(e) => {
              if (e.target.value) onChangeReflectionTime(e.target.value);
            }}
            className="min-h-[42px] rounded-xl border px-3 text-sm font-bold tabular-nums"
            style={{
              backgroundColor: 'var(--app-surface-alt)',
              borderColor: 'var(--app-control-border)',
              color: 'var(--app-text)',
            }}
          />
        </div>

        {/* Browser & In-App Task Reminder Notifications */}
        <div
          className="space-y-3 p-4"
          style={{ borderColor: 'var(--app-border)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--app-accent-soft)',
                  color: 'var(--app-accent)',
                }}
              >
                <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold">{dict.notificationsTitle}</div>
                <div id="notif-toggle-desc" className="text-xs" style={{ color: 'var(--app-muted)' }}>
                  {notificationPermission === 'unsupported'
                    ? dict.alertsUnsupported
                    : notificationPermission === 'denied'
                      ? dict.alertsBlocked
                      : notificationPermission === 'granted' && notificationsEnabled
                        ? dict.alertsActive
                        : dict.reminderDesc}
                </div>
              </div>
            </div>
            <ToggleSwitch
              id="notif-toggle"
              checked={notificationsEnabled && notificationPermission === 'granted'}
              onChange={onToggleNotifications}
              label={dict.notificationsTitle}
              description={dict.reminderDesc}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-[52px]">
            <button
              type="button"
              onClick={onTestReminder}
              className="min-h-[36px] rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--app-surface-alt)',
                borderColor: 'var(--app-control-border)',
                color: 'var(--app-text)',
              }}
            >
              {dict.testReminder}
            </button>
          </div>
        </div>

        {/* Privacy Lock + Change PIN */}
        <div className="space-y-3 p-4" style={{ borderColor: 'var(--app-border)' }}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">{dict.privacyLockTitle}</div>
              <div id="privacy-toggle-desc" className="text-xs" style={{ color: 'var(--app-muted)' }}>
                {isDefaultPin
                  ? lang === 'am'
                    ? 'ነባሪ ፒን 1234 ነው — ከታች ይቀይሩት'
                    : 'Default PIN is 1234 (stored hashed) — change it below'
                  : lang === 'am'
                    ? 'የግል ባለ 4 አሃዝ ፒን ነቅቷል'
                    : 'Custom 4-digit PIN is hashed and locks on reload'}
              </div>
            </div>
            <ToggleSwitch
              id="privacy-toggle"
              checked={privacyEnabled}
              onChange={onTogglePrivacyEnabled}
              label={dict.privacyLockTitle}
              description="Require 4-digit PIN to open journal"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {privacyEnabled && (
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--app-accent-soft)',
                  borderColor: 'var(--app-accent)',
                  color: 'var(--app-accent)',
                }}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === 'am' ? 'አሁን ቆልፍ' : 'Lock journal now'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowPinForm((prev) => !prev);
                setPinError('');
              }}
              aria-expanded={showPinForm}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--app-surface-alt)',
                borderColor: 'var(--app-control-border)',
                color: 'var(--app-text)',
              }}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {showPinForm
                ? dict.cancelEdit
                : lang === 'am'
                  ? 'ፒን ቀይር'
                  : 'Change PIN'}
            </button>
          </div>

          {showPinForm && (
            <form
              onSubmit={(e) => void handlePinSubmit(e)}
              className="space-y-3 rounded-xl border p-3.5"
              style={{
                backgroundColor: 'var(--app-bg)',
                borderColor: 'var(--app-border)',
              }}
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="old-pin-input" className="block text-xs font-semibold">
                    {lang === 'am' ? 'የአሁኑ ፒን' : 'Current PIN'}
                  </label>
                  <input
                    id="old-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={oldPin}
                    onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="4 digits"
                    className="min-h-[42px] w-full rounded-lg border bg-transparent px-3 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--app-surface)',
                      borderColor: 'var(--app-control-border)',
                      color: 'var(--app-text)',
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="new-pin-input" className="block text-xs font-semibold">
                    {lang === 'am' ? 'አዲስ ፒን' : 'New PIN'}
                  </label>
                  <input
                    id="new-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="4 digits"
                    className="min-h-[42px] w-full rounded-lg border bg-transparent px-3 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--app-surface)',
                      borderColor: 'var(--app-control-border)',
                      color: 'var(--app-text)',
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="confirm-pin-input" className="block text-xs font-semibold">
                    {lang === 'am' ? 'ፒን አረጋግጥ' : 'Confirm PIN'}
                  </label>
                  <input
                    id="confirm-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Repeat"
                    className="min-h-[42px] w-full rounded-lg border bg-transparent px-3 text-sm tabular-nums"
                    style={{
                      backgroundColor: 'var(--app-surface)',
                      borderColor: 'var(--app-control-border)',
                      color: 'var(--app-text)',
                    }}
                  />
                </div>
              </div>

              {pinError && (
                <p
                  role="alert"
                  className="text-xs font-semibold"
                  style={{ color: 'var(--app-danger)' }}
                >
                  {pinError}
                </p>
              )}

              <button
                type="submit"
                className="min-h-[42px] rounded-xl px-4 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-on-accent)',
                }}
              >
                {lang === 'am' ? 'አዲስ ፒን አስቀምጥ' : 'Save new PIN'}
              </button>
            </form>
          )}
        </div>

        {/* Offline Backup */}
        <div
          className="flex items-center justify-between gap-3 p-4"
          style={{ borderColor: 'var(--app-border)' }}
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold">{dict.offlineBackupTitle}</div>
            <div
              id="offline-toggle-desc"
              className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold"
              style={{
                color: offlineBackup ? 'var(--app-success)' : 'var(--app-warning)',
              }}
            >
              {offlineBackup ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {lang === 'am'
                    ? 'በአሳሽዎ ውስጥ እየተቀመጠ ነው'
                    : 'Caching locally in your browser'}
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {lang === 'am'
                    ? 'የአካባቢ መሸጎጫ ተቋርጧል እና ጸድቷል'
                    : 'Local cache paused and cleared'}
                </>
              )}
            </div>
          </div>
          <ToggleSwitch
            id="offline-toggle"
            checked={offlineBackup}
            onChange={onToggleOfflineBackup}
            label={dict.offlineBackupTitle}
            description="Cache tasks and reflections to local storage"
          />
        </div>

        {/* Theme Switcher */}
        <div className="space-y-4 p-4" style={{ borderColor: 'var(--app-border)' }}>
          <div className="space-y-2.5">
            <div className="text-sm font-semibold">{dict.colorThemeTitle}</div>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label={dict.colorThemeTitle}>
              {THEME_OPTIONS.map((option) => {
                const active = theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetTheme(option.id)}
                    className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--app-accent-soft)' : 'var(--app-surface)',
                      borderColor: active ? 'var(--app-accent)' : 'var(--app-control-border)',
                      color: active ? 'var(--app-accent)' : 'var(--app-text)',
                    }}
                  >
                    <span
                      className="h-5 w-5 rounded-full border-2"
                      style={{
                        backgroundColor: option.swatch,
                        borderColor: active ? option.ring : 'var(--app-control-border)',
                      }}
                      aria-hidden="true"
                    />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="space-y-2 border-t pt-3.5"
            style={{ borderColor: 'var(--app-border)' }}
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--app-muted)' }}>
              {lang === 'am' ? 'የእቅድ ዘይቤ' : 'Planner style'}
            </div>
            <div
              role="group"
              aria-label={lang === 'am' ? 'የእቅድ ዘይቤ' : 'Planner style'}
              className="grid grid-cols-2 gap-1 rounded-xl border p-1"
              style={{
                backgroundColor: 'var(--app-surface-alt)',
                borderColor: 'var(--app-border)',
              }}
            >
              <button
                type="button"
                aria-pressed={design === 1}
                onClick={() => onSetDesign(1)}
                className="min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors"
                style={
                  design === 1
                    ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-on-accent)' }
                    : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                }
              >
                {lang === 'am' ? 'ዘመናዊ (Modern)' : 'Modern'}
              </button>
              <button
                type="button"
                aria-pressed={design === 2}
                onClick={() => onSetDesign(2)}
                className="min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors"
                style={
                  design === 2
                    ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-on-accent)' }
                    : { backgroundColor: 'transparent', color: 'var(--app-muted)' }
                }
              >
                {lang === 'am' ? 'ባህላዊ ጆርናል' : 'Artisanal journal'}
              </button>
            </div>
          </div>
        </div>

        {/* Install App Shortcut (PWA) */}
        <PWAInstallButton lang={lang} />
      </div>
    </section>
  );
};
