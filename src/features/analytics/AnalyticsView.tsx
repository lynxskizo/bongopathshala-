import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { ExamAttemptItem } from '../../types';
import { formatNum } from '../../localization/translations';

export const AnalyticsView: React.FC<{ showAchievementsOnly?: boolean }> = ({ showAchievementsOnly = false }) => {
  const { lang, user, showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState<ExamAttemptItem[]>([]);
  const [lessonsDone, setLessonsDone] = useState(0);
  const [tasksDone, setTasksDone] = useState(0);
  const [flashcardsCount, setFlashcardsCount] = useState(0);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      setLoading(true);
      try {
        const [exSnap, lpSnap, tkSnap, fcSnap] = await Promise.all([
          getDocs(query(collection(db, 'exam_attempts'), where('ownerId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'lesson_progress'), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, 'tasks'), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, 'flashcards'), where('ownerId', '==', uid), limit(100))),
        ]);
        setExams(exSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExamAttemptItem, 'id'>) })));
        setLessonsDone(lpSnap.docs.filter((d) => d.data().completed === true).length);
        setTasksDone(tkSnap.docs.filter((d) => d.data().completed === true).length);
        setFlashcardsCount(fcSnap.size);
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'analytics_queries', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [uid, lang, showToast]);

  const avgScore =
    exams.length > 0
      ? Math.round(exams.reduce((sum, e) => sum + (e.percentage || 0), 0) / exams.length)
      : 0;

  const chartData = exams.slice(-8).map((e, i) => ({
    name: `${lang === 'bn' ? 'পরীক্ষা' : 'Exam'} ${i + 1}`,
    score: e.percentage || 0,
  }));

  const milestones = [
    {
      titleBn: 'প্রথম পাঠ সম্পন্ন',
      titleEn: 'First Lesson Completed',
      descBn: 'অন্তত ১টি পাঠ সম্পন্ন হিসেবে চিহ্নিত করুন।',
      descEn: 'Mark at least 1 lesson as completed.',
      unlocked: lessonsDone >= 1,
    },
    {
      titleBn: 'প্রথম পরীক্ষায় অংশগ্রহণ',
      titleEn: 'First Exam Completed',
      descBn: 'যেকোনো একটি মডেল টেস্ট বা কুইজ জমা দিন।',
      descEn: 'Submit your first model test or quiz.',
      unlocked: exams.length >= 1,
    },
    {
      titleBn: 'নিয়মিত রিভিশন সেট',
      titleEn: 'Flashcard Starter',
      descBn: 'কমপক্ষে ৩টি ফ্ল্যাশকার্ড তৈরি করুন।',
      descEn: 'Create at least 3 spaced-repetition flashcards.',
      unlocked: flashcardsCount >= 3,
    },
    {
      titleBn: 'পরিকল্পিত অধ্যয়ন',
      titleEn: 'Planned Study Milestone',
      descBn: 'স্টাডি প্ল্যানার থেকে ৩টি কাজ সম্পন্ন করুন।',
      descEn: 'Complete 3 tasks from your study planner.',
      unlocked: tasksDone >= 3,
    },
  ];

  return (
    <div className="space-y-6 animate-page-in">
      <div>
        <h1 className="text-2xl font-bold text-primary">
          {showAchievementsOnly
            ? lang === 'bn' ? 'শিক্ষা অর্জন ও মাইলফলক' : 'Learning Achievements'
            : lang === 'bn' ? 'পড়াশোনার অগ্রগতি বিশ্লেষণ' : 'Learning Performance Analytics'}
        </h1>
        <p className="text-xs text-muted mt-1">
          {lang === 'bn'
            ? 'সকল পরিসংখ্যান আপনার প্রকৃত কার্যক্রম থেকে হিসাব করা হয়েছে।'
            : 'All figures are calculated directly from your real Firestore learning records.'}
        </p>
      </div>

      {!showAchievementsOnly && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: lang === 'bn' ? 'সম্পন্ন পাঠ' : 'Lessons Completed', val: lessonsDone },
              { label: lang === 'bn' ? 'মোট পরীক্ষা' : 'Exams Taken', val: exams.length },
              { label: lang === 'bn' ? 'গড় স্কোর' : 'Average Score', val: `${formatNum(avgScore, lang)}%` },
              { label: lang === 'bn' ? 'সম্পন্ন কাজ' : 'Tasks Completed', val: tasksDone },
            ].map((s) => (
              <div key={s.label} className="app-surface rounded-xl p-5">
                <p className="text-xs text-muted">{s.label}</p>
                {loading ? (
                  <div className="h-8 w-16 rounded skeleton mt-2" />
                ) : (
                  <p className="text-2xl font-bold text-primary tabular-nums mt-1">
                    {typeof s.val === 'number' ? formatNum(s.val, lang) : s.val}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="app-surface rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-primary">
              {lang === 'bn' ? 'পরীক্ষার ফলাফল চার্ট' : 'Recent Exam Scores (%)'}
            </h2>
            {chartData.length === 0 ? (
              <p className="text-sm text-muted py-8 text-center">
                {lang === 'bn'
                  ? 'চার্ট দেখতে কমপক্ষে একটি পরীক্ষায় অংশ নিন।'
                  : 'Complete an exam to visualize your score trend.'}
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                        borderRadius: 10,
                      }}
                    />
                    <Bar dataKey="score" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-primary">
          {lang === 'bn' ? 'মাইলফলকসমূহ' : 'Milestones'}
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {milestones.map((m) => (
            <div key={m.titleEn} className="app-surface rounded-2xl p-5 flex items-start gap-4">
              {m.unlocked ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--status-ok)' }} />
              ) : (
                <Award className="w-5 h-5 text-muted shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="text-sm font-bold text-primary">
                  {lang === 'bn' ? m.titleBn : m.titleEn}
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  {lang === 'bn' ? m.descBn : m.descEn}
                </p>
                <p className="text-[11px] font-medium mt-1.5" style={{ color: m.unlocked ? 'var(--status-ok)' : 'var(--text-muted)' }}>
                  {m.unlocked ? (lang === 'bn' ? 'অর্জিত' : 'Unlocked') : lang === 'bn' ? 'চলমান' : 'In progress'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
