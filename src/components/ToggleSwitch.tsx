import React from 'react';

interface ToggleSwitchProps {
  id: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  description?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  checked,
  onChange,
  label,
  description,
}) => {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description ? `${id}-desc` : undefined}
      onClick={onChange}
      className="relative inline-flex min-h-[44px] min-w-[52px] shrink-0 items-center justify-center rounded-full px-1 transition-colors"
    >
      <span
        className="relative flex h-7 w-12 items-center rounded-full border-2 transition-colors"
        style={{
          backgroundColor: checked ? 'var(--app-accent)' : 'var(--app-surface-alt)',
          borderColor: checked ? 'var(--app-accent)' : 'var(--app-control-border)',
        }}
      >
        <span
          className="block h-4.5 w-4.5 rounded-full transition-transform"
          style={{
            backgroundColor: checked ? 'var(--app-on-accent)' : 'var(--app-text)',
            transform: checked ? 'translateX(20px)' : 'translateX(3px)',
          }}
        />
      </span>
      <span className="sr-only">{checked ? 'On' : 'Off'}</span>
    </button>
  );
};
