import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { addDoc, collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { ACADEMIC_LEVELS, SUBJECT_CATALOG } from '../../data/curriculumCatalog';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { TeacherVerificationItem } from '../../types';

export const TeacherPortalView: React.FC = () => {
  const { lang, t, user, profile, isTeacher, showToast } = useApp();
  const [applications, setApplications] = useState<TeacherVerificationItem[]>([]);
  const [institution, setInstitution] = useState(profile?.institution || '');
  const [subjects, setSubjects] = useState('Physics, Mathematics');
  const [credentialsNote, setCredentialsNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Lesson contribution form (available only to verified teachers/admins)
  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [levelId, setLevelId] = useState('secondary');
  const [classId, setClassId] = useState('class-9');
  const [subjectId, setSubjectId] = useState('physics');
  const [chapterId, setChapterId] = useState('');
  const [contentBn, setContentBn] = useState('');
  const [contentEn, setContentEn] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'teacher_verifications'), where('applicantId', '==', uid), limit(10))
        );
        setApplications(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherVerificationItem, 'id'>) })));
      } catch {
        // Non-blocking
      }
    };
    void load();
  }, [uid]);

  const applyForVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    setSubmitting(true);
    const now = new Date().toISOString();
    const payload = {
      applicantId: uid,
      fullName: (profile?.fullName || user.displayName || 'Applicant').slice(0, 120),
      institution: institution.trim().slice(0, 160),
      subjects: subjects.trim().slice(0, 300),
      credentialsNote: credentialsNote.trim().slice(0, 1000),
      status: 'pending' as const,
      createdAt: now,
      updatedAt: now,
    };
    try {
      const ref = await addDoc(collection(db, 'teacher_verifications'), payload);
      setApplications((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setCredentialsNote('');
      showToast(
        lang === 'bn' ? 'শিক্ষক যাচাইয়ের আবেদন জমা হয়েছে।' : 'Verification request submitted for admin review.',
        'success'
      );
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'teacher_verifications', lang), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const publishLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !isTeacher) return;
    setSavingLesson(true);
    const now = new Date().toISOString();
    try {
      await addDoc(collection(db, 'lessons'), {
        educationLevel: levelId,
        classId,
        groupName: 'general',
        subjectId,
        chapterId: chapterId.trim() || 'General',
        titleBn: titleBn.trim().slice(0, 200),
        titleEn: titleEn.trim().slice(0, 200),
        summaryBn: contentBn.trim().slice(0, 240),
        summaryEn: contentEn.trim().slice(0, 240),
        contentBn: contentBn.trim().slice(0, 20000),
        contentEn: contentEn.trim().slice(0, 20000),
        durationMinutes: 15,
        sourceRef: `Contributed by ${profile?.fullName || 'Verified Teacher'}`,
        verificationStatus: 'pending_review',
        published: true,
        authorId: uid,
        createdAt: now,
        updatedAt: now,
      });
      setTitleBn('');
      setTitleEn('');
      setChapterId('');
      setContentBn('');
      setContentEn('');
      showToast(lang === 'bn' ? 'পাঠটি প্রকাশ করা হয়েছে।' : 'Lesson submitted and published.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'lessons', lang), 'error');
    } finally {
      setSavingLesson(false);
    }
  };

  return (
    <div className="space-y-6 animate-page-in max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-primary">
          {lang === 'bn' ? 'শিক্ষক পোর্টাল' : 'Verified Teacher Portal'}
        </h1>
        <p className="text-xs text-muted mt-1">
          {lang === 'bn'
            ? 'শিক্ষক যাচাই কেবল অনুমোদিত অ্যাডমিন দ্বারা সম্পন্ন হয়।'
            : 'Teacher verification is granted exclusively by authorized administrators.'}
        </p>
      </div>

      {isTeacher ? (
        <div className="space-y-6">
          <div className="app-surface rounded-2xl p-5 flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--status-ok)' }} />
            <div className="text-sm">
              <p className="font-bold text-primary">
                {lang === 'bn' ? 'অনুমোদিত শিক্ষক / অ্যাডমিন অ্যাক্সেস সক্রিয়' : 'Authorized Educator Access Active'}
              </p>
              <p className="text-xs text-muted">
                {lang === 'bn' ? 'আপনি নিচের ফর্ম থেকে নতুন পাঠ যুক্ত করতে পারবেন।' : 'You can contribute new bilingual curriculum lessons below.'}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void publishLesson(e)} className="app-surface rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'নতুন পাঠ যুক্ত করুন' : 'Create Curriculum Lesson'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                required
                type="text"
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                placeholder="পাঠের শিরোনাম (বাংলা)"
                className="app-input px-3.5 py-2.5 rounded-lg text-sm"
              />
              <input
                required
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Lesson Title (English)"
                className="app-input px-3.5 py-2.5 rounded-lg text-sm"
              />
              <select value={levelId} onChange={(e) => setLevelId(e.target.value)} className="app-input px-3 py-2.5 rounded-lg text-sm">
                {ACADEMIC_LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>{lang === 'bn' ? l.nameBn : l.nameEn}</option>
                ))}
              </select>
              <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="app-input px-3 py-2.5 rounded-lg text-sm">
                {SUBJECT_CATALOG.map((s) => (
                  <option key={s.id} value={s.id}>{lang === 'bn' ? s.nameBn : s.nameEn}</option>
                ))}
              </select>
              <input
                type="text"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                placeholder="class-9"
                className="app-input px-3.5 py-2.5 rounded-lg text-sm"
              />
              <input
                type="text"
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                placeholder={lang === 'bn' ? 'অধ্যায়ের নাম' : 'Chapter Name'}
                className="app-input px-3.5 py-2.5 rounded-lg text-sm"
              />
            </div>
            <textarea
              required
              rows={5}
              value={contentBn}
              onChange={(e) => setContentBn(e.target.value)}
              placeholder="মূল পাঠ্যবস্তু (বাংলা)..."
              className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
            <textarea
              rows={4}
              value={contentEn}
              onChange={(e) => setContentEn(e.target.value)}
              placeholder="Lesson Content (English, optional)..."
              className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={savingLesson}
              className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{savingLesson ? '...' : lang === 'bn' ? 'পাঠ প্রকাশ করুন' : 'Publish Lesson'}</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <form onSubmit={(e) => void applyForVerification(e)} className="app-surface rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'ভেরিফায়েড শিক্ষক হওয়ার আবেদন' : 'Apply for Teacher Verification'}
            </h2>
            <input
              required
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder={lang === 'bn' ? 'প্রতিষ্ঠানের নাম' : 'School / College / University Name'}
              className="app-input w-full px-3.5 py-2.5 rounded-lg text-sm"
            />
            <input
              required
              type="text"
              value={subjects}
              onChange={(e) => setSubjects(e.target.value)}
              placeholder={lang === 'bn' ? 'যে বিষয়গুলো পড়ান' : 'Subjects taught'}
              className="app-input w-full px-3.5 py-2.5 rounded-lg text-sm"
            />
            <textarea
              rows={3}
              value={credentialsNote}
              onChange={(e) => setCredentialsNote(e.target.value)}
              placeholder={lang === 'bn' ? 'সংক্ষিপ্ত অভিজ্ঞতা ও যোগ্যতা' : 'Brief teaching experience & qualifications'}
              className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting ? '...' : lang === 'bn' ? 'আবেদন জমা দিন' : 'Submit Application'}
            </button>
          </form>

          {applications.length > 0 && (
            <div className="app-surface rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-primary">
                {lang === 'bn' ? 'আপনার পূর্ববর্তী আবেদন' : 'Your Verification Requests'}
              </h3>
              {applications.map((a) => (
                <div key={a.id} className="app-surface-alt rounded-xl p-4 text-xs flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-primary">{a.institution}</p>
                    <p className="text-muted">{a.subjects}</p>
                  </div>
                  <span className="font-semibold uppercase">{a.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
