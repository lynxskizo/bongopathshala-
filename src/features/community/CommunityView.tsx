import React, { useEffect, useState } from 'react';
import { Flag, MessageSquare, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, where } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { db, OperationType, reportFirestoreError } from '../../services/firebase';
import { CommunityCommentItem, CommunityPostItem } from '../../types';
import { MathText } from '../../components/MathText';

export const CommunityView: React.FC = () => {
  const { lang, t, user, profile, isModerator, showToast } = useApp();
  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [subject, setSubject] = useState('Physics');
  const [posting, setPosting] = useState(false);

  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, CommunityCommentItem[]>>({});
  const [commentDraft, setCommentDraft] = useState('');

  const uid = user?.uid;

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'community_posts'), where('status', '==', 'published'), limit(40))
        );
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPostItem, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setPosts(list);
      } catch (error) {
        showToast(reportFirestoreError(error, OperationType.LIST, 'community_posts', lang), 'error');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [lang, showToast]);

  const createPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (title.trim().length < 3 || body.trim().length < 5) return;
    setPosting(true);
    const now = new Date().toISOString();
    const payload = {
      authorId: uid,
      authorName: (profile?.fullName || user.displayName || 'Student').slice(0, 120),
      authorRole: profile?.role || 'student',
      title: title.trim().slice(0, 200),
      body: body.trim().slice(0, 5000),
      subject: subject.trim().slice(0, 100),
      classLabel: profile?.classId || '',
      status: 'published' as const,
      createdAt: now,
      updatedAt: now,
    };
    try {
      const ref = await addDoc(collection(db, 'community_posts'), payload);
      setPosts((prev) => [{ id: ref.id, ...payload }, ...prev]);
      setTitle('');
      setBody('');
      showToast(lang === 'bn' ? 'পোস্ট প্রকাশিত হয়েছে।' : 'Discussion posted.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'community_posts', lang), 'error');
    } finally {
      setPosting(false);
    }
  };

  const deletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'community_posts', postId));
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast(lang === 'bn' ? 'পোস্ট মুছে ফেলা হয়েছে।' : 'Post deleted.', 'info');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.DELETE, `community_posts/${postId}`, lang), 'error');
    }
  };

  const toggleComments = async (postId: string) => {
    if (openPostId === postId) {
      setOpenPostId(null);
      return;
    }
    setOpenPostId(postId);
    try {
      const snap = await getDocs(query(collection(db, 'community_posts', postId, 'comments'), limit(50)));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityCommentItem, 'id'>) }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      setComments((prev) => ({ ...prev, [postId]: list }));
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.LIST, `community_posts/${postId}/comments`, lang), 'error');
    }
  };

  const addComment = async (postId: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    if (!commentDraft.trim()) return;
    const now = new Date().toISOString();
    const payload = {
      postId,
      authorId: uid,
      authorName: (profile?.fullName || user.displayName || 'Student').slice(0, 120),
      authorRole: profile?.role || 'student',
      body: commentDraft.trim().slice(0, 2000),
      createdAt: now,
    };
    try {
      const ref = await addDoc(collection(db, 'community_posts', postId, 'comments'), payload);
      setComments((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), { id: ref.id, ...payload }],
      }));
      setCommentDraft('');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, `community_posts/${postId}/comments`, lang), 'error');
    }
  };

  const reportPost = async (postId: string) => {
    if (!uid || !user?.emailVerified) {
      showToast(t.emailVerifyBanner, 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'reports'), {
        reporterId: uid,
        targetType: 'post',
        targetId: postId,
        reason: 'Reported by user for moderation review',
        status: 'open',
        createdAt: now,
        updatedAt: now,
      });
      showToast(lang === 'bn' ? 'রিপোর্ট মডারেশনের জন্য পাঠানো হয়েছে।' : 'Post reported for moderation.', 'success');
    } catch (error) {
      showToast(reportFirestoreError(error, OperationType.CREATE, 'reports', lang), 'error');
    }
  };

  return (
    <div className="space-y-6 animate-page-in max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-primary">
          {lang === 'bn' ? 'মডারেটেড শিক্ষা কমিউনিটি' : 'Moderated Learning Community'}
        </h1>
        <p className="text-xs text-muted mt-1">
          {lang === 'bn'
            ? 'নিরাপদ শিক্ষামূলক আলোচনা। অপ্রাপ্তবয়স্কদের সুরক্ষার জন্য অপরিচিত ব্যক্তিগত মেসেজিং বন্ধ রাখা হয়েছে।'
            : 'Safe academic discussions with reporting & moderation. Unrestricted private DMs are disabled.'}
        </p>
      </div>

      {/* Create Post */}
      <form onSubmit={(e) => void createPost(e)} className="app-surface rounded-2xl p-5 space-y-3">
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === 'bn' ? 'প্রশ্ন বা আলোচনার শিরোনাম' : 'Discussion title or question'}
            className="app-input sm:col-span-2 px-3.5 py-2.5 rounded-lg text-sm"
          />
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className="app-input px-3 py-2.5 rounded-lg text-sm">
            {['Physics', 'Mathematics', 'Chemistry', 'Biology', 'ICT', 'Bangla', 'English', 'General'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <textarea
          required
          minLength={5}
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={lang === 'bn' ? 'বিস্তারিত প্রশ্ন বা শিক্ষামূলক আলোচনা লিখুন...' : 'Share your question or explanation...'}
          className="app-input w-full px-3.5 py-2.5 rounded-xl text-sm"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={posting}
            className="btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{posting ? '...' : lang === 'bn' ? 'পোস্ট করুন' : 'Publish Post'}</span>
          </button>
        </div>
      </form>

      {/* Feed */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-32 rounded-2xl skeleton" />
          <div className="h-32 rounded-2xl skeleton" />
        </div>
      ) : posts.length === 0 ? (
        <div className="app-surface rounded-2xl p-10 text-center text-sm text-muted">
          {lang === 'bn' ? 'এখনো কোনো আলোচনা শুরু হয়নি। প্রথম প্রশ্নটি আপনিই করুন।' : 'No community posts yet. Start the first discussion!'}
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const canDelete = post.authorId === uid || isModerator;
            const postComments = comments[post.id] || [];
            const isVerifiedAuthor = post.authorRole === 'teacher' || post.authorRole === 'admin' || post.authorRole === 'super_admin';
            return (
              <article key={post.id} className="app-surface rounded-2xl p-5 md:p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-muted flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-secondary">{post.authorName}</span>
                      {isVerifiedAuthor && (
                        <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--status-ok)' }}>
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{post.authorRole}</span>
                        </span>
                      )}
                      <span>·</span>
                      <span>{post.subject}</span>
                      <span>·</span>
                      <span>{post.createdAt.slice(0, 10)}</span>
                    </p>
                    <h2 className="text-base font-bold text-primary">{post.title}</h2>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => void reportPost(post.id)}
                      className="p-2 text-muted hover:text-amber-600 cursor-pointer"
                      aria-label="Report post"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                    {canDelete && (
                      <button
                        onClick={() => void deletePost(post.id)}
                        className="p-2 text-muted hover:text-red-500 cursor-pointer"
                        aria-label="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-sm text-secondary">
                  <MathText text={post.body} compact />
                </div>
                <div className="pt-2 border-t app-border">
                  <button
                    onClick={() => void toggleComments(post.id)}
                    className="text-xs font-medium text-muted hover:text-primary inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'মন্তব্য দেখুন / লিখুন' : 'View / add comments'}</span>
                  </button>
                </div>

                {openPostId === post.id && (
                  <div className="pt-3 space-y-3">
                    {postComments.length === 0 ? (
                      <p className="text-xs text-muted">{lang === 'bn' ? 'এখনো কোনো মন্তব্য নেই।' : 'No comments yet.'}</p>
                    ) : (
                      <div className="space-y-2">
                        {postComments.map((c) => (
                          <div key={c.id} className="app-surface-alt rounded-xl px-3.5 py-2.5 text-xs">
                            <p className="font-semibold text-primary">{c.authorName}</p>
                            <div className="text-secondary mt-0.5">
                              <MathText text={c.body} compact />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder={lang === 'bn' ? 'মন্তব্য লিখুন...' : 'Write a reply...'}
                        className="app-input flex-1 px-3 py-2 rounded-lg text-xs"
                      />
                      <button
                        onClick={() => void addComment(post.id)}
                        className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        {lang === 'bn' ? 'পাঠান' : 'Reply'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
