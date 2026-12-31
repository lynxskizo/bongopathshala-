import { UserProfile } from '../types';

export interface StudentAIContext {
  classLevel: string;
  group?: string;
  board?: string;
  targetExam?: string;
  displayLabel: string;
}

const CLASS_LABEL_MAP: Record<string, string> = {
  'class-1': 'Class 1 (প্রথম শ্রেণি)',
  'class-2': 'Class 2 (দ্বিতীয় শ্রেণি)',
  'class-3': 'Class 3 (তৃতীয় শ্রেণি)',
  'class-4': 'Class 4 (চতুর্থ শ্রেণি)',
  'class-5': 'Class 5 (পঞ্চম শ্রেণি)',
  'class-6': 'Class 6 (ষষ্ঠ শ্রেণি)',
  'class-7': 'Class 7 (সপ্তম শ্রেণি)',
  'class-8': 'Class 8 (অষ্টম শ্রেণি)',
  'class-9': 'Class 9 (নবম শ্রেণি)',
  'class-10': 'Class 10 (দশম শ্রেণি)',
  ssc: 'SSC (এসএসসি)',
  'class-11': 'Class 11 (একাদশ শ্রেণি)',
  'class-12': 'Class 12 (দ্বাদশ শ্রেণি)',
  hsc: 'HSC (এইচএসসি)',
  admission: 'University / Medical / Engineering Admission',
  bcs: 'BCS / Job Preparation',
};

const GROUP_LABEL_MAP: Record<string, string> = {
  science: 'Science (বিজ্ঞান)',
  humanities: 'Humanities (মানবিক)',
  business: 'Business Studies (ব্যবসায় শিক্ষা)',
};

export function buildStudentContext(profile: Partial<UserProfile> | null | undefined): StudentAIContext {
  const rawClass = String(profile?.classId || profile?.educationLevel || 'SSC').trim();
  const classKey = rawClass.toLowerCase();
  const classLevel = CLASS_LABEL_MAP[classKey] || rawClass || 'SSC / HSC';

  const rawGroup = String(profile?.groupName || '').trim().toLowerCase();
  const group = rawGroup ? GROUP_LABEL_MAP[rawGroup] || rawGroup : undefined;

  const board = String(profile?.educationBoard || '').trim() || undefined;
  const targetExam = String(profile?.targetExam || '').trim() || undefined;

  const parts = [classLevel];
  if (group) parts.push(group);
  if (targetExam) parts.push(`Target: ${targetExam}`);

  return {
    classLevel,
    group,
    board,
    targetExam,
    displayLabel: parts.join(' · '),
  };
}
