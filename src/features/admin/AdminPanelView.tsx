import React, { useEffect, useState } from 'react';
import { ShieldAlert, Check, X, Trash2 } from 'lucide-react';
import { addDoc, collection, doc, getDocs, limit, query, updateDoc, deleteDoc } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { api } from '../../services/api';
import { ReportItem, TeacherVerificationItem, UserProfile, UserRole } from '../../types';
import { formatNum } from '../../localization/translations';

export const AdminPanelView: React.FC = () => {
  const { lang, user, isAdmin, showToast } = useApp();
  const [tab, setTab] = useState<'overview' | 'users' | 'verifications' | 'reports'>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [verifications, setVerifications] = useState<TeacherVerificationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [lessonsCount, setLessonsCount] = useState(0);
  const [aiStats, setAiStats] = useState({ activeUsersToday: 0, totalRequestsToday: 0, totalEstimatedTokensToday: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdmin) return;
    const load = async () => {
      setLoading(true);
      try {
        const [uSnap, vSnap, rSnap, lSnap, stats] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(100))),
          getDocs(query(collection(db, 'teacher_verifications'), limit(50))),
          getDocs(query(collection(db, 'reports'), limit(50))),
          getDocs(query(collection(db, 'lessons'), limit(100))),
          api.getAIStats().catch(() => ({ activeUsersToday: 0, totalRequestsToday: 0, totalEstimatedTokensToday: 0 })),
        ]);
        setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
        setVerifications(vSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherVerificationItem, 'id'>) })));
        setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) })));
        setLessonsCount(lSnap.size);
        setAiStats(stats);
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'admin_panel', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [isAdmin, lang, showToast]);

  const logAudit = async (action: string, targetCollection: string, targetId: string, details: string) => {
    if (!user?.uid) return;
    await addDoc(collection(db, 'audit_logs'), {
      actorId: user.uid,
      action,
      targetCollection,
      targetId,
      details: details.slice(0, 500),
      createdAt: new Date().toISOString(),
    }).catch(() => {});
  };

  const updateUserRole = async (targetUid: string, nextRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', targetUid), { role: nextRole, updatedAt: new Date().toISOString() });
      setUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, role: nextRole } : u)));
      await logAudit('update_role', 'users', targetUid, `Role changed to ${nextRole}`);
      showToast(lang === 'bn' ? 'ভূমিকা আপডেট হয়েছে।' : 'Role updated.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`, lang), 'error');
    }
  };

  const handleVerification = async (item: TeacherVerificationItem, status: 'approved' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'teacher_verifications', item.id), { status, updatedAt: new Date().toISOString() });
      if (status === 'approved') {
        await updateDoc(doc(db, 'users', item.applicantId), { role: 'teacher', updatedAt: new Date().toISOString() });
      }
      setVerifications((prev) => prev.map((v) => (v.id === item.id ? { ...v, status } : v)));
      await logAudit(`teacher_${status}`, 'teacher_verifications', item.id, `Applicant ${item.applicantId}`);
      showToast(status === 'approved' ? 'Teacher approved.' : 'Request rejected.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `teacher_verifications/${item.id}`, lang), 'error');
    }
  };

  const resolveReport = async (rep: ReportItem, status: 'resolved' | 'dismissed') => {
    try {
      await updateDoc(doc(db, 'reports', rep.id), { status, updatedAt: new Date().toISOString() });
      setReports((prev) => prev.map((r) => (r.id === rep.id ? { ...r, status } : r)));
      await logAudit(`report_${status}`, 'reports', rep.id, `${rep.targetType}:${rep.targetId}`);
      showToast('Report updated.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.UPDATE, `reports/${rep.id}`, lang), 'error');
    }
  };

  const removeReportedPost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'community_posts', postId));
      await logAudit('delete_post', 'community_posts', postId, 'Removed from moderation');
      showToast('Post removed.', 'info');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `community_posts/${postId}`, lang), 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="app-surface rounded-2xl p-10 text-center max-w-lg mx-auto space-y-3">
        <ShieldAlert className="w-8 h-8 mx-auto" style={{ color: 'var(--status-err)' }} />
        <h1 className="text-xl font-bold text-primary">
          {lang === 'bn' ? 'অ্যাডমিন প্রবেশাধিকার সংরক্ষিত' : 'Administrator Access Restricted'}
        </h1>
        <p className="text-sm text-secondary">
          {lang === 'bn'
            ? 'এই প্যানেলটি কেবল যাচাইকৃত অ্যাডমিনদের জন্য। নিরাপত্তার স্বার্থে সাধারণ ব্যবহারকারীরা এখানে প্রবেশ করতে পারবেন না।'
            : 'This console is restricted to verified administrators by Firestore security rules.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-page-in">
      <div>
        <h1 className="text-2xl font-bold text-primary">
          {lang === 'bn' ? 'অ্যাডমিন নিয়ন্ত্রণ প্যানেল' : 'Admin Control Panel'}
        </h1>
        <p className="text-xs text-muted mt-1">
          {lang === 'bn' ? 'সকল পরিসংখ্যান প্রকৃত Firestore রেকর্ড থেকে নেওয়া।' : 'Real-time operational overview backed directly by Firestore.'}
        </p>
      </div>

      <div className="flex gap-1 p-1 rounded-xl app-surface-alt w-fit overflow-x-auto">
        {(['overview', 'users', 'verifications', 'reports'] as const).map((tKey) => (
          <button
            key={tKey}
            onClick={() => setTab(tKey)}
            className={`px-4 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
              tab === tKey ? 'app-surface text-primary font-semibold' : 'text-muted hover:text-primary'
            }`}
          >
            {tKey}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-24 rounded-xl skeleton" />
          <div className="h-24 rounded-xl skeleton" />
          <div className="h-24 rounded-xl skeleton" />
          <div className="h-24 rounded-xl skeleton" />
        </div>
      ) : tab === 'overview' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: lang === 'bn' ? 'মোট ব্যবহারকারী' : 'Registered Users', val: users.length },
            { label: lang === 'bn' ? 'অপেক্ষমাণ শিক্ষক' : 'Pending Teachers', val: verifications.filter((v) => v.status === 'pending').length },
            { label: lang === 'bn' ? 'খোলা রিপোর্ট' : 'Open Reports', val: reports.filter((r) => r.status === 'open').length },
            { label: lang === 'bn' ? 'কাস্টম পাঠ' : 'Firestore Lessons', val: lessonsCount },
            { label: lang === 'bn' ? 'আজকের এআই অনুরোধ' : 'AI Requests Today', val: aiStats.totalRequestsToday },
            { label: lang === 'bn' ? 'আজকের সক্রিয় AI ইউজার' : 'Active AI Users', val: aiStats.activeUsersToday },
            { label: lang === 'bn' ? 'যাচাইকৃত শিক্ষক' : 'Verified Teachers', val: users.filter((u) => u.role === 'teacher').length },
            { label: lang === 'bn' ? 'আনুমানিক টোকেন' : 'Est. Tokens Today', val: aiStats.totalEstimatedTokensToday },
          ].map((k) => (
            <div key={k.label} className="app-surface rounded-xl p-5">
              <p className="text-xs text-muted">{k.label}</p>
              <p className="text-2xl font-bold text-primary tabular-nums mt-1">{formatNum(k.val, lang)}</p>
            </div>
          ))}
        </div>
      ) : tab === 'users' ? (
        <div className="app-surface rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b app-border text-xs text-muted">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Class</th>
                <th className="p-4">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y app-border">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="p-4 font-medium text-primary">{u.fullName}</td>
                  <td className="p-4 text-secondary text-xs">{u.email}</td>
                  <td className="p-4 text-muted text-xs">{u.classId || '-'}</td>
                  <td className="p-4">
                    <select
                      value={u.role}
                      onChange={(e) => void updateUserRole(u.uid, e.target.value as UserRole)}
                      className="app-input px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      <option value="student">student</option>
                      <option value="teacher">teacher</option>
                      <option value="moderator">moderator</option>
                      <option value="admin">admin</option>
                      <option value="super_admin">super_admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'verifications' ? (
        <div className="space-y-3">
          {verifications.length === 0 ? (
            <p className="app-surface rounded-2xl p-8 text-center text-sm text-muted">No teacher verification applications.</p>
          ) : (
            verifications.map((v) => (
              <div key={v.id} className="app-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-primary text-sm">{v.fullName} · {v.institution}</p>
                  <p className="text-xs text-muted">{v.subjects} · Status: {v.status}</p>
                  {v.credentialsNote && <p className="text-xs text-secondary mt-1">{v.credentialsNote}</p>}
                </div>
                {v.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => void handleVerification(v, 'approved')}
                      className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      onClick={() => void handleVerification(v, 'rejected')}
                      className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="app-surface rounded-2xl p-8 text-center text-sm text-muted">No moderation reports submitted.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="app-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <p className="text-xs text-muted">{r.targetType} · {r.targetId} · {r.status}</p>
                  <p className="text-sm text-primary">{r.reason}</p>
                </div>
                <div className="flex gap-2">
                  {r.targetType === 'post' && (
                    <button
                      onClick={() => void removeReportedPost(r.targetId)}
                      className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      style={{ color: 'var(--status-err)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove Post
                    </button>
                  )}
                  <button
                    onClick={() => void resolveReport(r, 'resolved')}
                    className="btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Resolve
                  </button>
                  <button
                    onClick={() => void resolveReport(r, 'dismissed')}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
