import React from 'react';
import { from24hTo12h, to24hFrom12h, toBnDigits } from '../utils/banglaCalendar';

interface Time12hPickerProps {
  value: string; // HH:MM (24h internal format)
  onChange: (hhmm24: string) => void;
  lang?: 'bn' | 'en';
  compact?: boolean;
  className?: string;
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i);

export const Time12hPicker: React.FC<Time12hPickerProps> = ({
  value,
  onChange,
  lang = 'bn',
  compact = false,
  className = '',
}) => {
  const { hour12, minute, period } = from24hTo12h(value);

  const emit = (h: number, m: number, p: 'AM' | 'PM') => {
    onChange(to24hFrom12h(h, m, p));
  };

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <select
        aria-label="Hour"
        value={hour12}
        onChange={(e) => emit(Number(e.target.value), minute, period)}
        className={`app-input font-mono-num font-bold rounded-xl ${compact ? 'px-2 py-1.5 text-xs' : 'px-2.5 py-2.5 text-sm'} flex-1 min-w-[3.2rem]`}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {lang === 'bn' ? toBnDigits(h) : h}
          </option>
        ))}
      </select>
      <span className="font-bold text-muted select-none">:</span>
      <select
        aria-label="Minute"
        value={minute}
        onChange={(e) => emit(hour12, Number(e.target.value), period)}
        className={`app-input font-mono-num font-bold rounded-xl ${compact ? 'px-2 py-1.5 text-xs' : 'px-2.5 py-2.5 text-sm'} flex-1 min-w-[3.2rem]`}
      >
        {MINUTES_60.map((m) => {
          const pad = String(m).padStart(2, '0');
          return (
            <option key={m} value={m}>
              {lang === 'bn' ? toBnDigits(pad) : pad}
            </option>
          );
        })}
      </select>
      <div className="flex rounded-xl overflow-hidden border app-border shrink-0">
        {(['AM', 'PM'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => emit(hour12, minute, p)}
            className={`font-bold cursor-pointer transition-colors ${
              compact ? 'px-2 py-1.5 text-[10px]' : 'px-2.5 py-2.5 text-xs'
            } ${period === p ? 'btn-primary' : 'app-surface-alt text-secondary hover:text-primary'}`}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
};
