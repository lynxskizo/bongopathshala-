import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Play, Pause, Plus, RotateCcw, Trash2, Sparkles } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, formatFirebaseError, OperationType, reportFirestoreError } from '../../services/firebase';
import { api } from '../../services/api';
import { TaskItem } from '../../types';
import { formatNum } from '../../localization/translations';

export const PlannerView: React.FC = () => {
  const { lang, t, user, showToast } = useApp();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Physics');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [aiBusy, setAiBusy] = useState(false);

  // Focus timer (25 min default)
  const [timerSec, setTimerSec] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'tasks'), where('ownerId', '==', uid), limit(100)));
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) }))
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setTasks(list);
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'tasks', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [uid, lang, showToast]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          showToast(lang === 'bn' ? 'ফোকাস সেশন সম্পন্ন!' : 'Focus session complete!', 'success');
          return 25 * 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, lang, showToast]);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const payload = {
      ownerId: uid,
      title: title.trim().slice(0, 200),
      subject: subject.trim().slice(0, 100),
      dueDate,
      priority,
      completed: false,
      durationMinutes: 45,
      createdAt: now,
      updatedAt: now,
    };
    try {
      const ref = await addDoc(collection(db, 'tasks'), payload);
      setTasks((prev) => [...prev, { id: ref.id, ...payload }]);
      setTitle('');
      showToast(lang === 'bn' ? 'কাজ যুক্ত হয়েছে।' : 'Task added.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'tasks', lang), 'error');
    }
  };

  const toggleTask = async (task: TaskItem) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      const next = !task.completed;
      await updateDoc(doc(db, 'tasks', task.id), { completed: next, updatedAt: new Date().toISOString() });
      setTasks((prev) => prev.map((tk) => (tk.id === task.id ? { ...tk, completed: next } : tk)));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `tasks/${task.id}`, lang), 'error');
    }
  };

  const removeTask = async (taskId: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
      setTasks((prev) => prev.filter((tk) => tk.id !== taskId));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`, lang), 'error');
    }
  };

  const generateAIPlan = async () => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    setAiBusy(true);
    try {
      const res = await api.generateStudyPlan({
        subjects: ['Physics', 'Mathematics', 'Chemistry', 'ICT', 'Bangla'],
        dailyHours: 3,
        days: 5,
        examGoal: 'Consistent weekly revision',
        language: lang,
      });
      const now = new Date().toISOString();
      const created: TaskItem[] = [];
      for (const item of res.tasks.slice(0, 6)) {
        const due = new Date(Date.now() + (item.dayOffset || 0) * 86400000).toISOString().slice(0, 10);
        const payload = {
          ownerId: uid,
          title: item.title.slice(0, 200),
          subject: item.subject.slice(0, 100),
          dueDate: due,
          priority: item.priority,
          completed: false,
          durationMinutes: Math.min(300, Math.max(15, item.durationMinutes || 45)),
          createdAt: now,
          updatedAt: now,
        };
        const ref = await addDoc(collection(db, 'tasks'), payload);
        created.push({ id: ref.id, ...payload });
      }
      setTasks((prev) => [...prev, ...created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
      showToast(lang === 'bn' ? 'এআই স্টাডি প্ল্যান যোগ হয়েছে।' : 'AI study plan tasks added.', 'success');
    } catch (err) {
      showToast(formatFirebaseError(err, lang), 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const mm = String(Math.floor(timerSec / 60)).padStart(2, '0');
  const ss = String(timerSec % 60).padStart(2, '0');
  const completedCount = tasks.filter((tItem) => tItem.completed).length;

  return (
    <div className="space-y-6 animate-page-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">
            {lang === 'bn' ? 'স্টাডি প্ল্যানার ও ফোকাস টাইমার' : 'Study Planner & Focus Timer'}
          </h1>
          <p className="text-xs text-muted mt-1 tabular-nums">
            {formatNum(completedCount, lang)} / {formatNum(tasks.length, lang)}{' '}
            {lang === 'bn' ? 'টি কাজ সম্পন্ন' : 'tasks completed'}
          </p>
        </div>
        <button
          disabled={aiBusy}
          onClick={() => void generateAIPlan()}
          className="btn-secondary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          <span>{aiBusy ? '...' : lang === 'bn' ? 'এআই পড়ার পরিকল্পনা তৈরি করুন' : 'Generate AI Study Plan'}</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Tasks list & add form */}
        <div className="lg:col-span-8 space-y-5">
          <form onSubmit={(e) => void addTask(e)} className="app-surface rounded-2xl p-5 grid sm:grid-cols-12 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'নতুন পড়ার কাজ লিখুন...' : 'New study task...'}
              className="app-input sm:col-span-5 px-3.5 py-2.5 rounded-lg text-sm"
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={lang === 'bn' ? 'বিষয়' : 'Subject'}
              className="app-input sm:col-span-2 px-3 py-2.5 rounded-lg text-sm"
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="app-input sm:col-span-3 px-3 py-2.5 rounded-lg text-xs"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="app-input sm:col-span-2 px-2.5 py-2.5 rounded-lg text-xs"
            >
              <option value="low">{lang === 'bn' ? 'সাধারণ' : 'Low'}</option>
              <option value="medium">{lang === 'bn' ? 'মাঝারি' : 'Medium'}</option>
              <option value="high">{lang === 'bn' ? 'জরুরি' : 'High'}</option>
            </select>
            <button
              type="submit"
              className="btn-primary sm:col-span-12 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'কাজ যোগ করুন' : 'Add Task'}</span>
            </button>
          </form>

          <div className="app-surface rounded-2xl divide-y app-border">
            {loading ? (
              <div className="p-6 space-y-3">
                <div className="h-10 rounded-lg skeleton" />
                <div className="h-10 rounded-lg skeleton" />
              </div>
            ) : tasks.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">{t.dashboard.emptyTasks}</p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="p-4 flex items-center justify-between gap-4">
                  <button
                    onClick={() => void toggleTask(task)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--status-ok)' }} />
                    ) : (
                      <Circle className="w-5 h-5 text-muted shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${task.completed ? 'line-through text-muted' : 'text-primary'}`}>
                        {task.title}
                      </p>
                      <p className="text-xs text-muted">
                        {task.subject} · {task.dueDate} · {task.priority}
                      </p>
                    </div>
                  </button>
                  <button
                    onClick={() => void removeTask(task.id)}
                    className="text-muted hover:text-red-500 p-2 cursor-pointer shrink-0"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Focus Timer */}
        <aside className="lg:col-span-4 app-surface rounded-2xl p-6 space-y-5 h-fit text-center">
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'ফোকাস সেশন টাইমার' : 'Focus Session Timer'}
          </h2>
          <div className="text-5xl font-bold font-mono-num text-primary py-4">
            {mm}:{ss}
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <button
              onClick={() => setTimerRunning((r) => !r)}
              className="btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{timerRunning ? (lang === 'bn' ? 'বিরতি' : 'Pause') : lang === 'bn' ? 'শুরু' : 'Start'}</span>
            </button>
            <button
              onClick={() => { setTimerRunning(false); setTimerSec(25 * 60); }}
              className="btn-secondary p-2.5 rounded-xl cursor-pointer"
              aria-label="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-muted">
            {lang === 'bn'
              ? '২৫ মিনিট মনোযোগ দিয়ে পড়াশোনা করুন, তারপর ৫ মিনিট বিরতি নিন।'
              : 'Study focused for 25 minutes, then take a short 5-minute break.'}
          </p>
        </aside>
      </div>
    </div>
  );
};
