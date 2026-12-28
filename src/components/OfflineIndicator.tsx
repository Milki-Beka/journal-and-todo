import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '../types/planner';

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 z-40 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg lg:bottom-4"
      style={{
        backgroundColor: 'var(--app-warning-bg)',
        borderColor: 'var(--app-warning)',
        color: 'var(--app-warning)',
      }}
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {lang === 'am' ? 'ከመስመር ውጭ · የተቀመጠው ውሂብ ይታያል' : 'Offline — using saved local data'}
      </span>
    </div>
  );
};
