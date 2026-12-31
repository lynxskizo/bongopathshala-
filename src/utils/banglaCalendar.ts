/**
 * Official Revised Bangla Academy (Bangladesh 2019) Calendar converter + 12-hour AM/PM time utilities.
 * বৈশাখ–আশ্বিন = 31 days each (6 months)
 * কার্তিক–মাঘ + চৈত্র = 30 days each
 * ফাল্গুন = 29 days (30 days in Gregorian leap years)
 * Pohela Boishakh = April 14 every year.
 */

export const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function toBnDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export const BANGLA_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
] as const;

export const BANGLA_SEASONS = ['গ্রীষ্ম', 'বর্ষা', 'শরৎ', 'হেমন্ত', 'শীত', 'বসন্ত'] as const;

export const BANGLA_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

export const PURE_WEEK_DAYS: { day: number; bn: string; bnShort: string; en: string; enShort: string; isWeekend?: boolean }[] = [
  { day: 0, bn: 'রবিবার', bnShort: 'রবি', en: 'Sunday', enShort: 'Sun' },
  { day: 1, bn: 'সোমবার', bnShort: 'সোম', en: 'Monday', enShort: 'Mon' },
  { day: 2, bn: 'মঙ্গলবার', bnShort: 'মঙ্গল', en: 'Tuesday', enShort: 'Tue' },
  { day: 3, bn: 'বুধবার', bnShort: 'বুধ', en: 'Wednesday', enShort: 'Wed' },
  { day: 4, bn: 'বৃহস্পতিবার', bnShort: 'বৃহঃ', en: 'Thursday', enShort: 'Thu' },
  { day: 5, bn: 'শুক্রবার', bnShort: 'শুক্র', en: 'Friday', enShort: 'Fri', isWeekend: true },
  { day: 6, bn: 'শনিবার', bnShort: 'শনি', en: 'Saturday', enShort: 'Sat', isWeekend: true },
];

export function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export interface BanglaDateInfo {
  day: number;
  monthIndex: number; // 0 = বৈশাখ .. 11 = চৈত্র
  monthName: string;
  year: number;
  season: string;
  weekday: string;
  formattedBn: string; // e.g., "১৫ পৌষ ১৪৩৩"
  fullBn: string; // e.g., "মঙ্গলবার, ১৫ পৌষ ১৪৩৩ বঙ্গাব্দ"
}

export function getBanglaDate(date: Date = new Date()): BanglaDateInfo {
  const gYear = date.getFullYear();
  const gMonth = date.getMonth(); // 0..11
  const gDay = date.getDate();

  // Local midnight to avoid DST skew
  const currentUtc = Date.UTC(gYear, gMonth, gDay);
  const pohelaThisYearUtc = Date.UTC(gYear, 3, 14); // April 14

  const isBeforePohela = currentUtc < pohelaThisYearUtc;
  const bYear = isBeforePohela ? gYear - 594 : gYear - 593;
  const startUtc = isBeforePohela ? Date.UTC(gYear - 1, 3, 14) : pohelaThisYearUtc;

  // Falgun falls in Feb/Mar of the Gregorian year containing the end of the Bangla year (gYear if before Pohela, else gYear + 1)
  const falgunGregYear = isBeforePohela ? gYear : gYear + 1;
  const monthLengths = [
    31, // বৈশাখ
    31, // জ্যৈষ্ঠ
    31, // আষাঢ়
    31, // শ্রাবণ
    31, // ভাদ্র
    31, // আশ্বিন
    30, // কার্তিক
    30, // অগ্রহায়ণ
    30, // পৌষ
    30, // মাঘ
    isGregorianLeapYear(falgunGregYear) ? 30 : 29, // ফাল্গুন
    30, // চৈত্র
  ];

  let daysElapsed = Math.floor((currentUtc - startUtc) / 86_400_000);
  let monthIndex = 0;
  while (monthIndex < 11 && daysElapsed >= monthLengths[monthIndex]) {
    daysElapsed -= monthLengths[monthIndex];
    monthIndex += 1;
  }
  const day = daysElapsed + 1;
  const monthName = BANGLA_MONTHS[monthIndex];
  const season = BANGLA_SEASONS[Math.floor(monthIndex / 2)];
  const weekday = BANGLA_WEEKDAYS[date.getDay()];

  return {
    day,
    monthIndex,
    monthName,
    year: bYear,
    season,
    weekday,
    formattedBn: `${toBnDigits(day)} ${monthName} ${toBnDigits(bYear)}`,
    fullBn: `${weekday}, ${toBnDigits(day)} ${monthName} ${toBnDigits(bYear)} বঙ্গাব্দ`,
  };
}

export interface Time12hParts {
  hour12: number; // 1..12
  minute: number; // 0..59
  period: 'AM' | 'PM';
}

export function from24hTo12h(hhmm: string): Time12hParts {
  const [rawH, rawM] = (hhmm || '07:00').split(':');
  const h24 = Math.max(0, Math.min(23, Number(rawH) || 0));
  const minute = Math.max(0, Math.min(59, Number(rawM) || 0));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

export function to24hFrom12h(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  const hClean = Math.max(1, Math.min(12, Math.floor(hour12) || 12));
  const mClean = Math.max(0, Math.min(59, Math.floor(minute) || 0));
  let h24 = hClean % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(mClean).padStart(2, '0')}`;
}

export function getBanglaPeriodLabel(hhmm: string): string {
  const h24 = Number((hhmm || '07:00').split(':')[0]) || 0;
  if (h24 >= 4 && h24 < 6) return 'ভোর';
  if (h24 >= 6 && h24 < 12) return 'সকাল';
  if (h24 >= 12 && h24 < 15) return 'দুপুর';
  if (h24 >= 15 && h24 < 18) return 'বিকেল';
  if (h24 >= 18 && h24 < 20) return 'সন্ধ্যা';
  return 'রাত';
}

export function formatTime12h(hhmm: string, lang: 'bn' | 'en' = 'en', showBnDayPart = false): string {
  const { hour12, minute, period } = from24hTo12h(hhmm);
  const mm = String(minute).padStart(2, '0');
  if (lang === 'bn') {
    const part = showBnDayPart ? `${getBanglaPeriodLabel(hhmm)} ` : '';
    return `${part}${toBnDigits(hour12)}:${toBnDigits(mm)} ${period}`;
  }
  return `${hour12}:${mm} ${period}`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec((hhmm || '').trim());
  if (!match) return 0;
  const h = Math.max(0, Math.min(23, Number(match[1]) || 0));
  const m = Math.max(0, Math.min(59, Number(match[2]) || 0));
  return h * 60 + m;
}

export function normalizeHHMM(hhmm: string, fallback = '07:00'): string {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec((hhmm || '').trim());
  if (!match) return fallback;
  const h = Math.max(0, Math.min(23, Number(match[1]) || 0));
  const m = Math.max(0, Math.min(59, Number(match[2]) || 0));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeDurationFromRange(startHHMM: string, endHHMM: string): number {
  const s = parseTimeToMinutes(startHHMM);
  const e = parseTimeToMinutes(endHHMM);
  if (s === e) return 60;
  const diff = e > s ? e - s : 1440 - s + e;
  return Math.max(5, Math.min(1439, diff));
}

export function computeEndTimeFromStartDuration(startHHMM: string, durationMinutes: number): string {
  const s = parseTimeToMinutes(startHHMM);
  const dur = Math.max(5, Math.min(1439, Math.round(durationMinutes || 45)));
  const total = (s + dur) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeRange12h(
  startHHMM: string,
  endHHMM: string,
  lang: 'bn' | 'en' = 'en',
  showBnDayPart = false
): string {
  return `${formatTime12h(startHHMM, lang, showBnDayPart)} – ${formatTime12h(endHHMM, lang, false)}`;
}

export function formatDurationMinutesHuman(minutes: number, lang: 'bn' | 'en' = 'bn'): string {
  const mins = Math.max(1, Math.round(minutes || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (lang === 'bn') {
    if (h > 0 && m > 0) return `${toBnDigits(h)} ঘ. ${toBnDigits(m)} মি.`;
    if (h > 0) return `${toBnDigits(h)} ঘণ্টা`;
    return `${toBnDigits(m)} মি.`;
  }
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function getDateForWeekdayInCurrentWeek(weekday: number, now: Date = new Date()): Date {
  const clampedDay = Math.max(0, Math.min(6, Math.floor(weekday)));
  const diff = clampedDay - now.getDay();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff, 0, 0, 0, 0);
}

export function formatClock12hWithSeconds(date: Date, lang: 'bn' | 'en' = 'en'): { time: string; period: 'AM' | 'PM'; seconds: string } {
  const h24 = date.getHours();
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  if (lang === 'bn') {
    return { time: `${toBnDigits(h12)}:${toBnDigits(mm)}`, period, seconds: toBnDigits(ss) };
  }
  return { time: `${h12}:${mm}`, period, seconds: ss };
}

export function formatCountdownToAlarm(
  tasks: Array<{ time: string; alarmEnabled: boolean; repeat?: 'daily' | 'weekly' | 'today'; dateKey: string; daysOfWeek?: number[]; completedDates: string[] }>,
  now: Date = new Date()
): { diffMinutes: number; time: string } | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let best: { diffMinutes: number; time: string } | null = null;

  for (const t of tasks) {
    if (!t.alarmEnabled) continue;
    const [h, m] = t.time.split(':').map((x) => Number(x) || 0);
    const taskMin = h * 60 + m;

    for (let offset = 0; offset <= 7; offset++) {
      const target = new Date(now);
      target.setDate(now.getDate() + offset);
      const tKey = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
      if (t.completedDates.includes(tKey)) continue;
      if (t.repeat === 'today' && t.dateKey !== tKey) continue;
      if (t.daysOfWeek && t.daysOfWeek.length > 0 && !t.daysOfWeek.includes(target.getDay())) continue;

      const diff = offset * 1440 + (taskMin - nowMin);
      if (diff <= 0) continue;
      if (!best || diff < best.diffMinutes) {
        best = { diffMinutes: diff, time: t.time };
      }
      break;
    }
  }
  return best;
}
