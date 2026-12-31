import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { api } from '../services/api';
import { getRoutineTaskWindowStatus, normalizeRoutineTask } from '../hooks/useRoutineGuard';
import { formatTimeRange12h, PURE_WEEK_DAYS } from './banglaCalendar';
import type { Language, SkillAppId } from '../types';

export interface StudySkillDefinition {
  id: SkillAppId;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
}

export const STUDY_SKILLS_CATALOG: StudySkillDefinition[] = [
  {
    id: 'syllabus',
    labelBn: 'সিলেবাস ট্র্যাকার',
    labelEn: 'Syllabus Tracker',
    descBn: 'কোন অধ্যায় বাকি বা শেষ হয়েছে তা দেখে পড়ার প্ল্যান তৈরি করবে।',
    descEn: 'Reads your chapter progress and pending topics to tailor answers.',
  },
  {
    id: 'routine',
    labelBn: 'রুটিন ও আসন্ন পরীক্ষা',
    labelEn: 'Routine & Upcoming Dates',
    descBn: 'আজকের রুটিন ও পরীক্ষার কাউন্টডাউন দেখে পরামর্শ দেবে।',
    descEn: 'Uses your daily routine and special exam countdowns for smart pacing.',
  },
  {
    id: 'notes',
    labelBn: 'আমার স্টাডি নোটস',
    labelEn: 'My Study Notes',
    descBn: 'তোমার সেভ করা নোট থেকে প্রাসঙ্গিক তথ্য মিলিয়ে উত্তর দেবে।',
    descEn: 'Cross-references your personal saved study notes cleanly.',
  },
  {
    id: 'flashcards',
    labelBn: 'ফ্ল্যাশকার্ড ডেক',
    labelEn: 'Flashcards Deck',
    descBn: 'রিভিশন বাকি থাকা ফ্ল্যাশকার্ডের টপিক ধরে প্রশ্ন বানাবে।',
    descEn: 'Pulls topics due for review from your flashcard deck.',
  },
  {
    id: 'exams',
    labelBn: 'পরীক্ষার রেজাল্ট ও বিশ্লেষণ',
    labelEn: 'Exam Analytics',
    descBn: 'সাম্প্রতিক পরীক্ষার দুর্বল বিষয় চিহ্নিত করে ফোকাস করবে।',
    descEn: 'Checks your recent quiz accuracy to target weak areas.',
  },
  {
    id: 'notices',
    labelBn: 'অফিশিয়াল নোটিশ বোর্ড',
    labelEn: 'Official Notice Board',
    descBn: 'সাম্প্রতিক বোর্ড ও ভর্তি বিজ্ঞপ্তি থেকে সঠিক তথ্য আনবে।',
    descEn: 'Pulls recent board & admission circulars into your answer.',
  },
];

const CONNECTED_SKILLS_KEY = 'bp_connected_skills_v1';
const VALID_SKILLS = new Set<SkillAppId>(['notes', 'syllabus', 'flashcards', 'routine', 'exams', 'notices']);

export function loadConnectedSkills(): SkillAppId[] {
  try {
    const raw = localStorage.getItem(CONNECTED_SKILLS_KEY);
    if (!raw) return ['syllabus', 'routine'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is SkillAppId => VALID_SKILLS.has(id as SkillAppId));
    }
  } catch {
    // ignore storage errors
  }
  return ['syllabus', 'routine'];
}

export function saveConnectedSkills(skills: SkillAppId[]): void {
  try {
    const clean = Array.from(new Set(skills.filter((s) => VALID_SKILLS.has(s))));
    localStorage.setItem(CONNECTED_SKILLS_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota errors
  }
}

export interface SkillsSummaryInput {
  syllabusItems?: Array<{ subject?: string; chapter?: string; status?: string; priority?: string }>;
  routineTasks?: Array<{
    title?: string;
    time?: string;
    endTime?: string;
    durationMinutes?: number;
    daysOfWeek?: number[];
    dateKey?: string;
    completedDates?: string[];
    done?: boolean;
    mode?: string;
    repeat?: 'daily' | 'weekly' | 'today';
  }>;
  specialDays?: Array<{ title?: string; date?: string }>;
  notes?: Array<{ title?: string; subject?: string; content?: string }>;
  flashcards?: Array<{ subject?: string; front?: string }>;
  examAttempts?: Array<{ examTitle?: string; subject?: string; percentage?: number; status?: string }>;
  notices?: Array<{ title?: string; authority?: string; dateLabel?: string }>;
}

export function formatSkillsSummary(input: SkillsSummaryInput): string {
  const sections: string[] = [];
  const now = new Date();
  const todayDay = now.getDay();
  const dayMeta = PURE_WEEK_DAYS.find((d) => d.day === todayDay);
  sections.push(
    `Current Local Clock: ${dayMeta?.en || ''} (${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}, Date ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')})`
  );

  if (input.syllabusItems && input.syllabusItems.length > 0) {
    const pending = input.syllabusItems.filter((s) => s.status !== 'completed');
    const done = input.syllabusItems.filter((s) => s.status === 'completed').length;
    const samplePending = pending
      .slice(0, 6)
      .map((s) => `${s.subject || 'Subject'}: ${s.chapter || 'Chapter'} (${s.status || 'not_started'})`)
      .join('; ');
    sections.push(
      `Syllabus (${done}/${input.syllabusItems.length} done): ${samplePending || 'All tracked chapters completed!'}`
    );
  }

  if ((input.routineTasks && input.routineTasks.length > 0) || (input.specialDays && input.specialDays.length > 0)) {
    const tasksLine = (input.routineTasks || [])
      .slice(0, 14)
      .map((t) => {
        const norm = normalizeRoutineTask(t, now);
        const win = getRoutineTaskWindowStatus(norm, todayDay, now);
        const daysLabel = norm.daysOfWeek
          .map((d) => PURE_WEEK_DAYS.find((x) => x.day === d)?.enShort || '')
          .filter(Boolean)
          .join(',');
        const range = formatTimeRange12h(norm.time, norm.endTime, 'en');
        const statusStr = t.done ? 'done' : win.isScheduledOnDay ? win.status : `scheduled(${daysLabel})`;
        return `${range} ${norm.title} [days:${daysLabel}] [${statusStr}]`;
      })
      .join('; ');
    const daysLine = (input.specialDays || [])
      .slice(0, 4)
      .map((d) => `${d.title || ''} (${d.date || ''})`)
      .join('; ');
    const combined = [tasksLine ? `Weekday Routines: ${tasksLine}` : '', daysLine ? `Upcoming Dates: ${daysLine}` : '']
      .filter(Boolean)
      .join(' | ');
    if (combined) sections.push(combined);
  }

  if (input.notes && input.notes.length > 0) {
    const notesLine = input.notes
      .slice(0, 5)
      .map((n) => `[${n.subject || 'General'}] ${n.title || 'Note'}: ${(n.content || '').replace(/\s+/g, ' ').slice(0, 140)}`)
      .join(' | ');
    sections.push(`Saved Notes: ${notesLine}`);
  }

  if (input.flashcards && input.flashcards.length > 0) {
    const bySubj: Record<string, number> = {};
    for (const c of input.flashcards) {
      const k = c.subject || 'General';
      bySubj[k] = (bySubj[k] || 0) + 1;
    }
    const summaryCounts = Object.entries(bySubj)
      .slice(0, 5)
      .map(([k, v]) => `${k} (${v})`)
      .join(', ');
    const sampleFronts = input.flashcards
      .slice(0, 4)
      .map((c) => (c.front || '').slice(0, 80))
      .join(' / ');
    sections.push(`Flashcards (${input.flashcards.length} loaded — ${summaryCounts}): ${sampleFronts}`);
  }

  if (input.examAttempts && input.examAttempts.length > 0) {
    const attemptsLine = input.examAttempts
      .slice(0, 5)
      .map((e) => `${e.examTitle || e.subject || 'Exam'}: ${typeof e.percentage === 'number' ? `${e.percentage}%` : e.status || 'done'}`)
      .join('; ');
    sections.push(`Recent Exam Results: ${attemptsLine}`);
  }

  if (input.notices && input.notices.length > 0) {
    const noticesLine = input.notices
      .slice(0, 4)
      .map((n) => `${n.title || ''} (${n.authority || ''}${n.dateLabel ? ` · ${n.dateLabel}` : ''})`)
      .join(' | ');
    sections.push(`Official Notices: ${noticesLine}`);
  }

  return sections.join('\n').slice(0, 4200);
}

export async function collectConnectedSkillsContext(params: {
  uid?: string | null;
  connectedSkills: SkillAppId[];
  queryText: string;
  subject?: string;
  lang: Language;
}): Promise<{ connectedApps: SkillAppId[]; summary: string } | undefined> {
  const { uid, connectedSkills, queryText, lang } = params;
  if (!connectedSkills || connectedSkills.length === 0) return undefined;

  const input: SkillsSummaryInput = {};

  if (connectedSkills.includes('syllabus')) {
    try {
      const raw = localStorage.getItem('bp_syllabus_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) input.syllabusItems = parsed;
      }
    } catch {
      // ignore
    }
  }

  if (connectedSkills.includes('routine')) {
    try {
      const rawRoutines = localStorage.getItem('bp_routine_tasks_v1') || localStorage.getItem('bp_routines_v1');
      if (rawRoutines) {
        const parsed = JSON.parse(rawRoutines);
        if (Array.isArray(parsed)) input.routineTasks = parsed;
      }
      const rawDays = localStorage.getItem('bp_special_days_v1');
      if (rawDays) {
        const parsed = JSON.parse(rawDays);
        if (Array.isArray(parsed)) input.specialDays = parsed;
      }
    } catch {
      // ignore
    }
  }

  const firestoreTasks: Promise<void>[] = [];

  if (uid && connectedSkills.includes('notes')) {
    firestoreTasks.push(
      getDocs(query(collection(db, 'notes'), where('ownerId', '==', uid), limit(10)))
        .then((snap) => {
          input.notes = snap.docs.map((d) => d.data() as { title?: string; subject?: string; content?: string });
        })
        .catch(() => {})
    );
  }

  if (uid && connectedSkills.includes('flashcards')) {
    firestoreTasks.push(
      getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(12)))
        .then((snap) => {
          input.flashcards = snap.docs.map((d) => d.data() as { subject?: string; front?: string });
        })
        .catch(() => {})
    );
  }

  if (uid && connectedSkills.includes('exams')) {
    firestoreTasks.push(
      getDocs(query(collection(db, 'exam_attempts'), where('ownerId', '==', uid), limit(8)))
        .then((snap) => {
          input.examAttempts = snap.docs.map(
            (d) => d.data() as { examTitle?: string; subject?: string; percentage?: number; status?: string }
          );
        })
        .catch(() => {})
    );
  }

  const noticeIntent = /(নোটিশ|বিজ্ঞপ্তি|রুটিন কবে|পরীক্ষা কবে|তারিখ|ফলাফল|notice|exam date|circular|result|hsc|ssc|admission)/i.test(
    queryText
  );
  if (connectedSkills.includes('notices') && (noticeIntent || connectedSkills.length === 1)) {
    firestoreTasks.push(
      api
        .getOfficialNotices(lang)
        .then((res) => {
          input.notices = res.notices.slice(0, 4).map((n) => ({
            title: n.title,
            authority: n.authority,
            dateLabel: n.dateLabel,
          }));
        })
        .catch(() => {})
    );
  }

  if (firestoreTasks.length > 0) {
    await Promise.race([
      Promise.allSettled(firestoreTasks),
      new Promise<void>((resolve) => setTimeout(resolve, 1400)),
    ]);
  }

  const summary = formatSkillsSummary(input);
  if (!summary) return undefined;

  return {
    connectedApps: connectedSkills,
    summary,
  };
}
