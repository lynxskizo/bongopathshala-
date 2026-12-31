export interface IcsEventInput {
  uid: string;
  title: string;
  description?: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM (24h). If omitted, creates an all-day event. */
  time?: string;
  durationMinutes?: number;
  repeatDaily?: boolean;
  /** 0=Sun..6=Sat for weekly recurring alarms */
  weeklyDays?: number[];
  /** Trigger minutes before start (e.g. 0 = exact time, 1440 = 1 day before) */
  alarmMinutesBefore?: number;
  /** Optional additional alarm triggers in minutes before start */
  extraAlarmsMinutesBefore?: number[];
}

const ICS_DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldLine(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    parts.push(i === 0 ? line.slice(i, i + 74) : ` ${line.slice(i, i + 73)}`);
    i += i === 0 ? 74 : 73;
  }
  return parts.join('\r\n');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateCompact(dateStr: string): string {
  return dateStr.replace(/-/g, '').slice(0, 8);
}

function formatLocalDateTime(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;
}

function formatUtcStamp(date = new Date()): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
}

function buildTrigger(minutesBefore: number): string {
  const m = Math.max(0, Math.round(minutesBefore));
  if (m === 0) return 'PT0M';
  if (m % 1440 === 0) return `-P${m / 1440}D`;
  if (m % 60 === 0) return `-PT${m / 60}H`;
  return `-PT${m}M`;
}

export function buildIcsCalendar(events: IcsEventInput[], calendarName = 'Bongo Pathshala'): string {
  const dtStamp = formatUtcStamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bongo Pathshala//Study Planner//BN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(ev.uid)}@bongopathshala.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    }

    if (ev.time && /^\d{1,2}:\d{2}$/.test(ev.time)) {
      const [y, mo, d] = ev.date.split('-').map(Number);
      const [hh, mm] = ev.time.split(':').map(Number);
      const start = new Date(y, (mo || 1) - 1, d || 1, hh || 0, mm || 0, 0);
      const end = new Date(start.getTime() + Math.max(5, ev.durationMinutes || 30) * 60_000);
      lines.push(`DTSTART:${formatLocalDateTime(start)}`);
      lines.push(`DTEND:${formatLocalDateTime(end)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${formatDateCompact(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${addDays(ev.date, 1)}`);
    }

    if (ev.weeklyDays && ev.weeklyDays.length > 0) {
      const byDay = Array.from(new Set(ev.weeklyDays.filter((d) => d >= 0 && d <= 6)))
        .sort((a, b) => a - b)
        .map((d) => ICS_DAY_CODES[d])
        .join(',');
      if (byDay) {
        lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
      }
    } else if (ev.repeatDaily) {
      lines.push('RRULE:FREQ=DAILY');
    }

    const triggers = [
      ...(typeof ev.alarmMinutesBefore === 'number' ? [ev.alarmMinutesBefore] : [0]),
      ...(ev.extraAlarmsMinutesBefore || []),
    ];
    const uniqueTriggers = Array.from(new Set(triggers.map((n) => Math.max(0, Math.round(n)))));
    for (const mins of uniqueTriggers) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(ev.title)}`);
      lines.push(`TRIGGER:${buildTrigger(mins)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const safeName = filename.toLowerCase().endsWith('.ics') ? filename : `${filename}.ics`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
