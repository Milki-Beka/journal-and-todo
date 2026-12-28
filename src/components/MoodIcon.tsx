import React from 'react';
import type { MoodName } from '../types/planner';

interface MoodIconProps {
  mood: MoodName;
  className?: string;
}

export const MoodIcon: React.FC<MoodIconProps> = ({ mood, className = 'w-7 h-7' }) => {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle
        cx="16"
        cy="16"
        r="13"
        fill="var(--app-accent-soft)"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      {mood === 'Joyful' && (
        <>
          <path
            d="M10.5 13.2c.6-1.2 2.4-1.2 3 0M18.5 13.2c.6-1.2 2.4-1.2 3 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M10.5 18.5c1.5 3.2 9.5 3.2 11 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
      {mood === 'Calm' && (
        <>
          <path
            d="M10.5 13.5c.8.8 2.2.8 3 0M18.5 13.5c.8.8 2.2.8 3 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M11.5 19.2c2.2 1.8 6.8 1.8 9 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
      {mood === 'Productive' && (
        <>
          <circle cx="11.8" cy="13.2" r="1.5" fill="currentColor" />
          <circle cx="20.2" cy="13.2" r="1.5" fill="currentColor" />
          <path
            d="M12 19.4c1.8 1.2 6.2 1.2 8 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
      {mood === 'Exhausted' && (
        <>
          <path
            d="M10.2 13.8h3.4M18.4 13.8h3.4"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M11.5 20.5c1.5-1.5 7.5-1.5 9 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
      {mood === 'Challenging' && (
        <>
          <path
            d="M10.5 12.2l2.8 1.5M21.5 12.2l-2.8 1.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M11.2 21c1.8-2.4 7.8-2.4 9.6 0"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
};
