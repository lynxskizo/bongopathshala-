import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Bot,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Headphones,
  History,
  Link2,
  ListPlus,
  ListVideo,
  Loader2,
  Maximize2,
  Minimize2,
  NotebookPen,
  Play,
  Plus,
  Repeat,
  RotateCw,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  TvMinimalPlay,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { useApp } from '../../contexts/AppContext';
import { BD_YOUTUBE_PRESETS } from '../../data/curriculumCatalog';
import { api, EduVideoItem } from '../../services/api';
import { db } from '../../services/firebase';
import { buildStudentContext } from '../../utils/studentContext';
import { exportStudyPdf } from '../../utils/pdfExport';
import { MathText } from '../../components/MathText';
import { NavSection } from '../../types';

const STORAGE_VIDEO_STATE = 'bp_video_hub_v2';

export interface VideoPlaylist {
  id: string;
  name: string;
  videos: EduVideoItem[];
  createdAt: string;
}

export interface OfflineStudyPack {
  videoId: string;
  title: string;
  channel: string;
  url: string;
  topic: string;
  note: string;
  fullClassNote: string;
  savedAt: string;
}

interface VideoHubPersisted {
  searchHistory: string[];
  watchHistory: EduVideoItem[];
  watchLater: EduVideoItem[];
  playlists: VideoPlaylist[];
  offlinePacks: OfflineStudyPack[];
}

function loadPersisted(): VideoHubPersisted {
  try {
    const raw = localStorage.getItem(STORAGE_VIDEO_STATE) || localStorage.getItem('bp_video_hub_v1');
    if (!raw) return { searchHistory: [], watchHistory: [], watchLater: [], playlists: [], offlinePacks: [] };
    const parsed = JSON.parse(raw) as Partial<VideoHubPersisted>;
    return {
      searchHistory: Array.isArray(parsed.searchHistory) ? parsed.searchHistory.slice(0, 10) : [],
      watchHistory: Array.isArray(parsed.watchHistory) ? parsed.watchHistory.slice(0, 20) : [],
      watchLater: Array.isArray(parsed.watchLater) ? parsed.watchLater.slice(0, 50) : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists.slice(0, 25) : [],
      offlinePacks: Array.isArray(parsed.offlinePacks) ? parsed.offlinePacks.slice(0, 30) : [],
    };
  } catch {
    return { searchHistory: [], watchHistory: [], watchLater: [], playlists: [], offlinePacks: [] };
  }
}

function savePersisted(state: VideoHubPersisted): void {
  try {
    localStorage.setItem(STORAGE_VIDEO_STATE, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function extractYouTubeIdClient(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

const SUBJECT_QUICK_CHIPS = [
  { bn: 'পদার্থবিজ্ঞান', en: 'Physics', q: 'HSC SSC Physics class bangla' },
  { bn: 'গণিত', en: 'Math', q: 'SSC HSC Mathematics bangla tutorial' },
  { bn: 'রসায়ন', en: 'Chemistry', q: 'SSC HSC Chemistry bangla class' },
  { bn: 'জীববিজ্ঞান', en: 'Biology', q: 'SSC HSC Biology bangla class' },
  { bn: 'ICT', en: 'ICT', q: 'HSC ICT number system logic gate bangla' },
  { bn: 'ইংরেজি', en: 'English', q: 'SSC HSC English grammar bangla' },
];

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

interface Props {
  onNavigate?: (section: NavSection) => void;
  initialQuery?: string | null;
}

export const VideoHubView: React.FC<Props> = ({ onNavigate, initialQuery }) => {
  const { lang, user, profile, showToast } = useApp();
  const studentCtx = useMemo(() => buildStudentContext(profile), [profile]);
  const initialPersisted = useMemo(() => loadPersisted(), []);

  const [searchQuery, setSearchQuery] = useState(initialQuery || 'SSC HSC Physics Math ICT bangla');
  const [pasteUrl, setPasteUrl] = useState('');
  const [videos, setVideos] = useState<EduVideoItem[]>([]);
  const [activeVideo, setActiveVideo] = useState<EduVideoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedSeed, setFeedSeed] = useState(0);
  const [feedTab, setFeedTab] = useState<'for_you' | 'ssc' | 'hsc' | 'admission' | 'oneshot' | 'trending'>('for_you');
  const [error, setError] = useState<string | null>(null);
  const [videoNote, setVideoNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Filters & player settings
  const [sortBy, setSortBy] = useState<'default' | 'channel' | 'title'>('default');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [theaterMode, setTheaterMode] = useState(false);
  const [landscapeMode, setLandscapeMode] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [focusAudioMode, setFocusAudioMode] = useState(false);
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>(initialPersisted.searchHistory);
  const [watchHistory, setWatchHistory] = useState<EduVideoItem[]>(initialPersisted.watchHistory);
  const [watchLater, setWatchLater] = useState<EduVideoItem[]>(initialPersisted.watchLater);
  const [playlists, setPlaylists] = useState<VideoPlaylist[]>(initialPersisted.playlists);
  const [offlinePacks, setOfflinePacks] = useState<OfflineStudyPack[]>(initialPersisted.offlinePacks);
  const [libraryTab, setLibraryTab] = useState<'history' | 'later' | 'playlists' | 'offline'>('later');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);

  // Full Class Note Generator (AI)
  const [fullNoteBusy, setFullNoteBusy] = useState(false);
  const [fullClassNote, setFullClassNote] = useState('');
  const [readingPack, setReadingPack] = useState<OfflineStudyPack | null>(null);

  // AI Search Assist state
  const [aiAssistLoading, setAiAssistLoading] = useState(false);
  const [aiAssist, setAiAssist] = useState<{
    refinedQuery: string;
    subTopics: string[];
    recommendedChannels: string[];
    studyTip: string;
  } | null>(null);

  const playerWrapRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    savePersisted({ searchHistory, watchHistory, watchLater, playlists, offlinePacks });
  }, [searchHistory, watchHistory, watchLater, playlists, offlinePacks]);

  const toggleWatchLater = (video: EduVideoItem) => {
    setWatchLater((prev) => {
      const exists = prev.some((v) => v.videoId === video.videoId);
      showToast(
        exists
          ? lang === 'bn' ? 'সেভ ফর লেটার থেকে সরানো হয়েছে' : 'Removed from Watch Later'
          : lang === 'bn' ? 'পরে দেখার তালিকায় সেভ হয়েছে' : 'Saved to Watch Later',
        'success'
      );
      return exists ? prev.filter((v) => v.videoId !== video.videoId) : [video, ...prev].slice(0, 50);
    });
  };

  const createPlaylist = () => {
    const clean = newPlaylistName.trim();
    if (!clean) return;
    const pl: VideoPlaylist = {
      id: `pl-${Date.now()}`,
      name: clean.slice(0, 60),
      videos: activeVideo ? [activeVideo] : [],
      createdAt: new Date().toISOString(),
    };
    setPlaylists((prev) => [pl, ...prev].slice(0, 25));
    setNewPlaylistName('');
    showToast(lang === 'bn' ? `"${pl.name}" প্লেলিস্ট তৈরি হয়েছে` : `Created playlist "${pl.name}"`, 'success');
  };

  const toggleVideoInPlaylist = (playlistId: string, video: EduVideoItem) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const has = pl.videos.some((v) => v.videoId === video.videoId);
        return {
          ...pl,
          videos: has ? pl.videos.filter((v) => v.videoId !== video.videoId) : [...pl.videos, video],
        };
      })
    );
    showToast(lang === 'bn' ? 'প্লেলিস্ট আপডেট হয়েছে' : 'Playlist updated', 'success');
  };

  const deletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  };

  const saveOfflineStudyPack = (video: EduVideoItem, noteOverride?: string, fullNoteOverride?: string) => {
    const pack: OfflineStudyPack = {
      videoId: video.videoId,
      title: video.title,
      channel: video.channel,
      url: video.url,
      topic: video.topic,
      note: (noteOverride ?? videoNote).trim(),
      fullClassNote: (fullNoteOverride ?? fullClassNote).trim(),
      savedAt: new Date().toISOString(),
    };
    setOfflinePacks((prev) => [pack, ...prev.filter((p) => p.videoId !== video.videoId)].slice(0, 30));
    showToast(
      lang === 'bn'
        ? 'অফলাইন স্টাডি প্যাক সেভ হয়েছে (নোট ও তথ্য অফলাইনে পড়া যাবে)।'
        : 'Offline Study Pack saved (notes & metadata readable offline).',
      'success'
    );
  };

  const generateFullClassNote = async () => {
    if (!activeVideo) return;
    setFullNoteBusy(true);
    try {
      const prompt =
        lang === 'bn'
          ? `"${activeVideo.title}" (চ্যানেল: ${activeVideo.channel}, টপিক: ${activeVideo.topic || searchQuery}) ক্লাসটির ওপর ভিত্তি করে একটি ১০০% পূর্ণাঙ্গ ক্লাস নোট তৈরি করো। কোনো অংশ বাদ দিও না — অবশ্যই থাকবে: (১) মূল ধারণা ও সংজ্ঞা, (২) সব গুরুত্বপূর্ণ সূত্র, একক ও ব্যাখ্যা ($...$ ফরম্যাটে), (৩) ধাপে ধাপে সমাধানসহ কমপক্ষে ৩টি উদাহরণ, (৪) বোর্ড CQ/MCQ ফাঁদ ও টিপস, (৫) অনুশীলনের জন্য ৫টি প্রশ্ন ও উত্তর সংকেত।${videoNote.trim() ? `\nশিক্ষার্থীর নিজের নোট: ${videoNote.trim()}` : ''}`
          : `Create a 100% comprehensive full class note for "${activeVideo.title}" (Channel: ${activeVideo.channel}, Topic: ${activeVideo.topic || searchQuery}). Include everything: (1) core theory & definitions, (2) all formulas with units in $...$, (3) at least 3 worked step-by-step examples, (4) board/exam traps & shortcuts, and (5) 5 practice exercises with answer hints.${videoNote.trim() ? `\nStudent notes: ${videoNote.trim()}` : ''}`;
      const res = await api.askTutor({
        message: prompt,
        subject: activeVideo.topic || 'General',
        language: lang,
        replyLength: 'unlimited',
        classLevel: studentCtx.classLevel,
        board: studentCtx.board,
        group: studentCtx.group,
        targetExam: studentCtx.targetExam,
        plugins: ['syllabus', 'math_steps', 'exam_focus', 'formula_verify'],
      });
      const text = (res.answer || '').trim();
      if (!text) throw new Error('Empty note');
      setFullClassNote(text);
      saveOfflineStudyPack(activeVideo, videoNote, text);
      showToast(lang === 'bn' ? 'পূর্ণাঙ্গ ক্লাস নোট তৈরি ও অফলাইনে সেভ হয়েছে!' : 'Full class note ready & saved offline!', 'success');
    } catch {
      showToast(lang === 'bn' ? 'নোট তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Could not generate class note.', 'error');
    } finally {
      setFullNoteBusy(false);
    }
  };

  const saveFullNoteToCloud = async () => {
    if (!user || !fullClassNote.trim() || !activeVideo) return;
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'notes'), {
        ownerId: user.uid,
        title: `${activeVideo.title.slice(0, 52)} — Class Note`,
        content: fullClassNote.slice(0, 12000),
        subject: activeVideo.topic || 'Video Hub',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      });
      showToast(lang === 'bn' ? 'পূর্ণ ক্লাস নোট নোটসে সেভ হয়েছে।' : 'Full class note saved to Notes.', 'success');
    } catch {
      showToast(lang === 'bn' ? 'নোট সেভ করা যায়নি।' : 'Could not save note.', 'error');
    }
  };

  const sendPlayerCmd = useCallback((func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com');
    } catch {
      // ignore cross-origin restrictions
    }
  }, []);

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    sendPlayerCmd('setPlaybackRate', [speed]);
    showToast(lang === 'bn' ? `গতি: ${speed}x` : `Playback speed: ${speed}x`, 'info');
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    sendPlayerCmd(next ? 'mute' : 'unMute');
  };

  const toggleLandscapeFullscreen = async () => {
    const el = playerWrapRef.current;
    if (!el) return;

    if (landscapeMode || document.fullscreenElement) {
      setLandscapeMode(false);
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        const scr = screen as Screen & { orientation?: { unlock?: () => void } };
        scr.orientation?.unlock?.();
      } catch {
        // ignore
      }
      return;
    }

    setLandscapeMode(true);
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const scr = screen as Screen & { orientation?: { lock?: (mode: string) => Promise<void> } };
      if (scr.orientation?.lock) {
        await scr.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // CSS landscape theater fallback still activates cleanly!
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setLandscapeMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const selectVideoToPlay = useCallback((video: EduVideoItem, scrollToPlayer = true) => {
    setActiveVideo(video);
    setWatchHistory((prev) => [video, ...prev.filter((v) => v.videoId !== video.videoId)].slice(0, 10));
    if (scrollToPlayer) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const runSearch = useCallback(
    async (q: string, channel?: string, saveToHistory = true) => {
      const cleaned = q.trim();
      if (!cleaned) return;
      setLoading(true);
      setError(null);
      setChannelFilter('all');
      if (saveToHistory) {
        setSearchHistory((prev) => [cleaned, ...prev.filter((x) => x.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8));
      }
      try {
        const res = await api.searchEduVideos({
          q: cleaned,
          classLevel: profile?.classId,
          channel,
        });
        const list = res.videos || [];
        setVideos(list);
        if (list.length > 0 && !activeVideo) {
          selectVideoToPlay(list[0], false);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
            ? 'YouTube ভিডিও খোঁজা যায়নি। সরাসরি YouTube লিংক পেস্ট করে চালান।'
            : 'Could not search YouTube right now. Paste any YouTube video URL below to play it inside the app.'
        );
      } finally {
        setLoading(false);
      }
    },
    [activeVideo, lang, profile?.classId, selectVideoToPlay]
  );

  const FEED_QUERIES: Record<typeof feedTab, string[]> = useMemo(
    () => ({
      for_you: [
        `${studentCtx.classLevel || 'HSC SSC'} ${profile?.selectedSubjects?.[0] || 'Physics'} bangla class`,
        `${studentCtx.classLevel || 'HSC SSC'} Chemistry Math ICT bangla lecture`,
        '10 Minute School Shikho Udvash bangla class',
      ],
      ssc: [
        'SSC Physics Chemistry Math bangla full chapter',
        'SSC Higher Math Biology English grammar bangla',
        'SSC Board question solve bangla one shot',
      ],
      hsc: [
        'HSC Physics 1st 2nd paper bangla lecture',
        'HSC Chemistry Organic Math Calculus bangla',
        'HSC ICT Biology English bangla class',
      ],
      admission: [
        'BUET Medical DU Admission preparation bangla',
        'Engineering Varsity Admission Physics Math shortcut',
        'Medical Admission Biology Chemistry class bangla',
      ],
      oneshot: [
        'HSC SSC Physics one shot revision bangla',
        'Chemistry Math ICT one shot marathon bangla',
        'Board exam full chapter revision class bangla',
      ],
      trending: [
        'Bangladesh best SSC HSC class 2026 bangla',
        'Top HSC Physics Math viral lecture bangla',
        'Study tips exam preparation Bangladesh',
      ],
    }),
    [profile?.selectedSubjects, studentCtx.classLevel]
  );

  const handleRefreshFeed = useCallback(
    async (tabOverride?: typeof feedTab) => {
      const targetTab = tabOverride || feedTab;
      const nextSeed = feedSeed + 1;
      setFeedSeed(nextSeed);
      const pool = FEED_QUERIES[targetTab];
      const nextQuery = pool[nextSeed % pool.length];
      setRefreshing(true);
      setError(null);
      setChannelFilter('all');
      setSearchQuery(nextQuery);
      try {
        const res = await api.searchEduVideos({ q: nextQuery, classLevel: profile?.classId });
        const fresh = [...(res.videos || [])].sort(() => Math.random() - 0.5);
        setVideos(fresh);
        showToast(
          lang === 'bn' ? 'ভিডিও ফিড রিফ্রেশ হয়েছে!' : 'Video feed refreshed!',
          'success'
        );
      } catch {
        showToast(
          lang === 'bn' ? 'ফিড রিফ্রেশ করা যায়নি। আবার চেষ্টা করুন।' : 'Could not refresh feed.',
          'error'
        );
      } finally {
        setRefreshing(false);
      }
    },
    [FEED_QUERIES, feedSeed, feedTab, lang, profile?.classId, showToast]
  );

  const handleLoadMoreVideos = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const pool = FEED_QUERIES[feedTab];
    const nextSeed = feedSeed + 1;
    setFeedSeed(nextSeed);
    const moreQuery = pool[nextSeed % pool.length];
    try {
      const res = await api.searchEduVideos({ q: moreQuery, classLevel: profile?.classId });
      const incoming = res.videos || [];
      let addedCount = 0;
      setVideos((prev) => {
        const seen = new Set(prev.map((x) => x.videoId));
        const unique = incoming.filter((v) => {
          if (seen.has(v.videoId)) return false;
          seen.add(v.videoId);
          return true;
        });
        addedCount = unique.length;
        return [...prev, ...unique];
      });
      if (addedCount === 0) {
        showToast(lang === 'bn' ? 'আর কোনো নতুন ভিডিও পাওয়া যায়নি।' : 'No more new videos right now.', 'info');
      }
    } catch {
      showToast(lang === 'bn' ? 'আরও ভিডিও লোড করা যায়নি।' : 'Could not load more videos.', 'error');
    } finally {
      setLoadingMore(false);
    }
  }, [FEED_QUERIES, feedSeed, feedTab, lang, loadingMore, profile?.classId, showToast]);

  const runAiSearchAssist = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setAiAssistLoading(true);
    try {
      const res = await api.assistVideoSearch({
        query: q,
        language: lang,
        classLevel: studentCtx.classLevel,
        group: studentCtx.group,
        board: studentCtx.board,
      });
      setAiAssist(res);
      if (res.refinedQuery) {
        setSearchQuery(res.refinedQuery);
        void runSearch(res.refinedQuery);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI search assist unavailable.', 'error');
    } finally {
      setAiAssistLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setSearchQuery(initialQuery.trim());
      void runSearch(initialQuery.trim(), undefined, true);
      return;
    }
    const cls = profile?.classId ? profile.classId.replace(/-/g, ' ') : '';
    const subj = profile?.selectedSubjects?.[0] || 'Physics Math ICT';
    const initialQ = cls ? `Bangladesh ${cls} ${subj} class bangla` : '10 Minute School SSC HSC Physics ICT bangla';
    setSearchQuery(initialQ);
    void runSearch(initialQ, undefined, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.classId, initialQuery]);

  const availableChannels = useMemo(() => {
    const set = new Set<string>();
    videos.forEach((v) => {
      if (v.channel) set.add(v.channel);
    });
    return Array.from(set).sort();
  }, [videos]);

  const sortedVideos = useMemo(() => {
    const list = channelFilter === 'all' ? videos : videos.filter((v) => v.channel === channelFilter);
    if (sortBy === 'channel') return [...list].sort((a, b) => a.channel.localeCompare(b.channel));
    if (sortBy === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [videos, sortBy, channelFilter]);

  const activeIdx = useMemo(
    () => (activeVideo ? sortedVideos.findIndex((v) => v.videoId === activeVideo.videoId) : -1),
    [activeVideo, sortedVideos]
  );

  const playPrev = useCallback(() => {
    if (sortedVideos.length === 0) return;
    const prevIdx = activeIdx > 0 ? activeIdx - 1 : sortedVideos.length - 1;
    selectVideoToPlay(sortedVideos[prevIdx], false);
  }, [activeIdx, selectVideoToPlay, sortedVideos]);

  const playNext = useCallback(() => {
    if (sortedVideos.length === 0) return;
    const nextIdx = activeIdx >= 0 && activeIdx < sortedVideos.length - 1 ? activeIdx + 1 : 0;
    selectVideoToPlay(sortedVideos[nextIdx], false);
  }, [activeIdx, selectVideoToPlay, sortedVideos]);

  // Keyboard shortcuts for player (M mute, F landscape fullscreen, Shift+N next, Shift+P prev)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleLandscapeFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.shiftKey && (e.key === 'N' || e.key === 'ArrowRight')) {
        playNext();
      } else if (e.shiftKey && (e.key === 'P' || e.key === 'ArrowLeft')) {
        playPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleLoadPastedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeIdClient(pasteUrl);
    if (!id) {
      showToast(
        lang === 'bn' ? 'সঠিক YouTube লিংক বা ১১ অক্ষরের ভিডিও ID দিন।' : 'Enter a valid YouTube URL or 11-character video ID.',
        'error'
      );
      return;
    }
    const custom: EduVideoItem = {
      videoId: id,
      title: lang === 'bn' ? 'কাস্টম YouTube ক্লাস' : 'Custom YouTube Class',
      channel: 'YouTube',
      topic: lang === 'bn' ? 'অ্যাপের ভেতরে চালু' : 'Playing in-app',
      url: `https://www.youtube.com/watch?v=${id}`,
    };
    selectVideoToPlay(custom, false);
    setVideos((prev) => (prev.some((v) => v.videoId === id) ? prev : [custom, ...prev]));
    setPasteUrl('');
  };

  const copyVideoLink = async (video: EduVideoItem) => {
    try {
      await navigator.clipboard.writeText(video.url);
      setCopiedId(video.videoId);
      showToast(lang === 'bn' ? 'ভিডিও লিংক কপি হয়েছে।' : 'Video link copied.', 'success');
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      showToast(lang === 'bn' ? 'কপি করা যায়নি।' : 'Could not copy link.', 'error');
    }
  };

  const shareVideo = async (video: EduVideoItem) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: video.title, url: video.url });
        return;
      } catch {
        // user cancelled
      }
    }
    await copyVideoLink(video);
  };

  const saveQuickNote = async () => {
    if (!videoNote.trim() || !user?.uid) return;
    if (!user.emailVerified) {
      showToast(lang === 'bn' ? 'নোট সংরক্ষণ করতে ইমেইল যাচাই করুন।' : 'Verify your email to save notes.', 'error');
      return;
    }
    setSavingNote(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'notes'), {
        ownerId: user.uid,
        title: activeVideo ? `Video: ${activeVideo.title.slice(0, 70)}` : 'Video Class Note',
        content: `${videoNote.trim()}\n\n${activeVideo ? activeVideo.url : ''}`,
        subject: activeVideo?.topic || 'Video Class',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      });
      setVideoNote('');
      showToast(lang === 'bn' ? 'ভিডিও নোট সংরক্ষিত হয়েছে।' : 'Video note saved to Notes.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save note.', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const bookmarkVideo = async (video: EduVideoItem) => {
    if (!user?.uid || !user.emailVerified) {
      showToast(lang === 'bn' ? 'বুকমার্ক করতে ইমেইল যাচাই করুন।' : 'Verify your email to bookmark videos.', 'error');
      return;
    }
    try {
      await addDoc(collection(db, 'bookmarks'), {
        ownerId: user.uid,
        itemType: 'resource',
        itemId: video.videoId,
        title: video.title,
        createdAt: new Date().toISOString(),
      });
      showToast(lang === 'bn' ? 'ভিডিওটি বুকমার্ক করা হয়েছে।' : 'Video bookmarked.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bookmark failed.', 'error');
    }
  };

  const embedSrc = activeVideo
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.videoId)}?rel=0&modestbranding=1&enablejsapi=1&playsinline=0&autoplay=${autoplayEnabled ? 1 : 0}${
        loopEnabled ? `&loop=1&playlist=${encodeURIComponent(activeVideo.videoId)}` : ''
      }`
    : '';

  return (
    <div className="space-y-5 animate-page-in">
      {/* Header */}
      <div className="app-surface rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 text-white"
            style={{
              background: 'linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 18px -6px rgba(220,38,38,0.4)',
            }}
          >
            <TvMinimalPlay className="w-5 h-5" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">
              {lang === 'bn' ? 'বাংলাদেশ শিক্ষা ভিডিও হাব (Pro Player)' : 'Bangladesh Education Video Hub (Pro Player)'}
            </h1>
            <p className="text-xs text-secondary mt-1">
              {lang === 'bn'
                ? 'ল্যান্ডস্কেপ ফুলস্ক্রিন, স্পিড কন্ট্রোল (0.75x–2x), লুপ, ফোকাস মোড ও এআই সার্চ সহ অথেনটিক শিক্ষা চ্যানেল।'
                : 'Landscape fullscreen, speed controls (0.75x–2x), loop, focus audio mode, and AI-assisted search.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={refreshing || loading}
          onClick={() => void handleRefreshFeed()}
          className="btn-secondary px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-60 self-start md:self-center"
        >
          <RotateCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? (lang === 'bn' ? 'রিফ্রেশ হচ্ছে...' : 'Refreshing...') : lang === 'bn' ? 'ফিড রিফ্রেশ' : 'Refresh Feed'}</span>
        </button>
      </div>

      {/* YouTube-Style Feed Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'for_you', bn: 'আপনার জন্য', en: 'For You' },
            { id: 'ssc', bn: 'SSC ক্লাস', en: 'SSC' },
            { id: 'hsc', bn: 'HSC ক্লাস', en: 'HSC' },
            { id: 'admission', bn: 'ভর্তি প্রস্তুতি', en: 'Admission' },
            { id: 'oneshot', bn: 'ওয়ান-শট', en: 'One-Shot' },
            { id: 'trending', bn: 'ট্রেন্ডিং', en: 'Trending' },
          ] as const
        ).map((tab) => {
          const active = feedTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFeedTab(tab.id);
                void handleRefreshFeed(tab.id);
              }}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active ? 'btn-primary' : 'btn-secondary'
              }`}
            >
              {lang === 'bn' ? tab.bn : tab.en}
            </button>
          );
        })}
      </div>

      {/* Search + AI Assist + Paste URL */}
      <div className="grid lg:grid-cols-2 gap-3.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(searchQuery);
          }}
          className="app-surface rounded-3xl p-3 flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-muted ml-1 shrink-0" strokeWidth={2.4} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'bn' ? 'ক্লাস বা অধ্যায় লিখুন (যেমন: HSC ICT সংখ্যা পদ্ধতি)...' : 'Search BD edu classes...'}
            className="bg-transparent flex-1 text-sm font-medium text-primary outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1.5 rounded-lg text-muted hover:text-primary cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={aiAssistLoading || !searchQuery.trim()}
            onClick={() => void runAiSearchAssist()}
            className="btn-secondary px-2.5 py-2 rounded-2xl text-xs inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
            title={lang === 'bn' ? 'এআই দিয়ে নিখুঁত সার্চ করুন' : 'AI smart query optimization'}
          >
            {aiAssistLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
            <span className="hidden sm:inline">AI</span>
          </button>
          <button type="submit" disabled={loading} className="btn-primary px-3.5 py-2 rounded-2xl text-xs whitespace-nowrap cursor-pointer disabled:opacity-60">
            {lang === 'bn' ? 'খুঁজুন' : 'Search'}
          </button>
        </form>

        <form onSubmit={handleLoadPastedUrl} className="app-surface rounded-3xl p-3 flex items-center gap-2">
          <Link2 className="w-4 h-4 text-muted ml-1 shrink-0" strokeWidth={2.4} />
          <input
            type="text"
            value={pasteUrl}
            onChange={(e) => setPasteUrl(e.target.value)}
            placeholder={lang === 'bn' ? 'যেকোনো YouTube লিংক পেস্ট করে চালান...' : 'Paste any YouTube URL to play in-app...'}
            className="bg-transparent flex-1 text-sm font-medium text-primary outline-none min-w-0"
          />
          <button type="submit" className="btn-secondary px-4 py-2 rounded-2xl text-xs whitespace-nowrap cursor-pointer">
            <Play className="w-3.5 h-3.5 inline mr-1" strokeWidth={2.4} />
            {lang === 'bn' ? 'চালান' : 'Play'}
          </button>
        </form>
      </div>

      {/* AI Search Assist Card */}
      {aiAssist && (
        <div className="liquid-glass rounded-3xl p-4 space-y-2.5 border app-border">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-primary inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>{lang === 'bn' ? 'এআই স্মার্ট সার্চ সাজেশন' : 'AI Smart Search Suggestions'}</span>
              </p>
              {aiAssist.studyTip && <p className="text-[11px] text-secondary">{aiAssist.studyTip}</p>}
            </div>
            <button type="button" onClick={() => setAiAssist(null)} className="text-muted hover:text-primary p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {aiAssist.subTopics.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {aiAssist.subTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => {
                    setSearchQuery(topic);
                    void runSearch(topic);
                  }}
                  className="btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-medium cursor-pointer"
                >
                  {topic}
                </button>
              ))}
              {aiAssist.recommendedChannels.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    const q = `${searchQuery} ${ch}`;
                    setSearchQuery(q);
                    void runSearch(q, ch);
                  }}
                  className="app-surface-alt border app-border px-2.5 py-1 rounded-xl text-[11px] font-semibold text-primary cursor-pointer"
                >
                  @ {ch}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick Subject + Channel Filters */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              const parts = [
                studentCtx.classLevel || (profile?.classId ? profile.classId.replace(/-/g, ' ') : 'HSC SSC'),
                studentCtx.group || '',
                profile?.selectedSubjects?.[0] || '',
                studentCtx.targetExam || '',
                'bangla class',
              ]
                .filter(Boolean)
                .join(' ');
              setSearchQuery(parts);
              void runSearch(parts);
            }}
            className="btn-primary px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            <span>{lang === 'bn' ? 'আমার প্রোফাইল অনুযায়ী' : 'For My Profile'}</span>
          </button>
          {SUBJECT_QUICK_CHIPS.map((s) => (
            <button
              key={s.en}
              type="button"
              onClick={() => {
                setSearchQuery(s.q);
                void runSearch(s.q);
              }}
              className="btn-primary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap shrink-0 cursor-pointer opacity-90 hover:opacity-100"
            >
              {lang === 'bn' ? s.bn : s.en}
            </button>
          ))}
          {BD_YOUTUBE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSearchQuery(p.query);
                void runSearch(p.query, p.channel);
              }}
              className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? p.labelBn : p.labelEn}
            </button>
          ))}
        </div>

        {searchHistory.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <Clock className="w-3 h-3 text-muted shrink-0" />
            {searchHistory.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setSearchQuery(h);
                  void runSearch(h, undefined, false);
                }}
                className="app-surface-soft text-[11px] text-secondary hover:text-primary px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {h}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSearchHistory([])}
              className="text-[10px] text-muted hover:text-primary inline-flex items-center gap-0.5 px-2 py-1 shrink-0 cursor-pointer"
              aria-label="Clear history"
            >
              <Trash2 className="w-3 h-3" />
              {lang === 'bn' ? 'মুছুন' : 'Clear'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="app-surface rounded-2xl p-4 text-xs font-bold" style={{ color: 'var(--status-warn)' }}>
          {error}
        </div>
      )}

      {/* Pro Video Player + Controls + Quick Notes */}
      {activeVideo && (
        <div className={`grid gap-4 items-start ${theaterMode ? 'grid-cols-1' : 'lg:grid-cols-12'}`}>
          <div className={`${theaterMode ? '' : 'lg:col-span-8'} app-surface rounded-3xl overflow-hidden`}>
            <div
              ref={playerWrapRef}
              className={`relative bg-black ${landscapeMode ? 'video-landscape-stage' : 'aspect-video w-full'}`}
            >
              <iframe
                ref={iframeRef}
                key={`${activeVideo.videoId}-${loopEnabled ? 'L' : 'N'}`}
                src={embedSrc}
                title={activeVideo.title}
                className={`w-full h-full border-0 transition-opacity ${focusAudioMode ? 'opacity-20' : 'opacity-100'}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
              {focusAudioMode && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-white bg-black/60 gap-2 p-4 text-center">
                  <Headphones className="w-9 h-9 opacity-90" />
                  <p className="text-sm font-bold">{lang === 'bn' ? 'ফোকাস অডিও মোড চালু' : 'Focus Audio Mode Active'}</p>
                  <p className="text-xs opacity-75 line-clamp-2 max-w-sm">{activeVideo.title}</p>
                </div>
              )}
              {landscapeMode && (
                <button
                  type="button"
                  onClick={() => void toggleLandscapeFullscreen()}
                  className="absolute top-3 right-3 z-20 rounded-full bg-black/70 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'বের হন' : 'Exit'}</span>
                </button>
              )}
            </div>

            {/* Player Settings Bar */}
            <div className="px-4 py-2.5 border-b app-border app-surface-alt flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleLandscapeFullscreen()}
                  className="btn-primary px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title={lang === 'bn' ? 'ল্যান্ডস্কেপ ফুলস্ক্রিন (F)' : 'Landscape Fullscreen (F)'}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ল্যান্ডস্কেপ' : 'Landscape'}</span>
                </button>

                <select
                  value={String(playbackSpeed)}
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                  className="app-input px-2 py-1.5 rounded-xl text-[11px] font-bold font-mono-num"
                  aria-label="Playback speed"
                >
                  {PLAYBACK_SPEEDS.map((sp) => (
                    <option key={sp} value={String(sp)}>{sp}x</option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={toggleMute}
                  className={`btn-secondary p-1.5 rounded-xl cursor-pointer ${isMuted ? 'text-rose-500' : ''}`}
                  title={lang === 'bn' ? 'মিউট / আনমিউট (M)' : 'Mute / Unmute (M)'}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLoopEnabled((v) => !v)}
                  className={`p-1.5 rounded-xl cursor-pointer ${loopEnabled ? 'btn-primary' : 'btn-secondary'}`}
                  title={lang === 'bn' ? 'লুপ' : 'Loop'}
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFocusAudioMode((v) => !v)}
                  className={`p-1.5 rounded-xl cursor-pointer ${focusAudioMode ? 'btn-primary' : 'btn-secondary'}`}
                  title={lang === 'bn' ? 'ফোকাস অডিও মোড' : 'Focus Audio Mode'}
                >
                  <Headphones className="w-3.5 h-3.5" />
                </button>
                <label className="inline-flex items-center gap-1 pl-1 text-[11px] text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoplayEnabled}
                    onChange={(e) => setAutoplayEnabled(e.target.checked)}
                    className="rounded accent-[var(--accent)]"
                  />
                  <span>{lang === 'bn' ? 'অটোপ্লে' : 'Autoplay'}</span>
                </label>
              </div>

              <div className="flex items-center gap-1">
                <button type="button" onClick={playPrev} disabled={sortedVideos.length < 2} className="btn-secondary p-1.5 rounded-xl cursor-pointer disabled:opacity-40" aria-label="Previous video">
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={playNext} disabled={sortedVideos.length < 2} className="btn-secondary p-1.5 rounded-xl cursor-pointer disabled:opacity-40" aria-label="Next video">
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTheaterMode((v) => !v)}
                  className="btn-secondary p-1.5 rounded-xl cursor-pointer hidden lg:inline-flex"
                  aria-label="Toggle theater mode"
                >
                  {theaterMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold text-muted">{activeVideo.channel} · {activeVideo.topic}</p>
                <h2 className="text-base md:text-lg font-bold text-primary leading-snug">{activeVideo.title}</h2>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleWatchLater(activeVideo)}
                  className={`${watchLater.some((v) => v.videoId === activeVideo.videoId) ? 'btn-primary' : 'btn-secondary'} inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer`}
                >
                  <Clock className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>{watchLater.some((v) => v.videoId === activeVideo.videoId) ? (lang === 'bn' ? 'সেভ করা' : 'Saved') : (lang === 'bn' ? 'পরে দেখুন' : 'Watch Later')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlaylistModalOpen((v) => !v)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>{lang === 'bn' ? 'প্লেলিস্ট' : 'Playlist'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => saveOfflineStudyPack(activeVideo)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer"
                  title={lang === 'bn' ? 'অফলাইনে পড়ার জন্য নোট ও তথ্য সেভ করুন' : 'Save study pack offline'}
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>{lang === 'bn' ? 'অফলাইন প্যাক' : 'Offline Pack'}</span>
                </button>
                <button type="button" onClick={() => void bookmarkVideo(activeVideo)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer">
                  <Bookmark className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>{lang === 'bn' ? 'নোট বুকমার্ক' : 'Bookmark'}</span>
                </button>
                <button type="button" onClick={() => void copyVideoLink(activeVideo)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer">
                  {copiedId === activeVideo.videoId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{lang === 'bn' ? 'লিংক কপি' : 'Copy'}</span>
                </button>
                <button type="button" onClick={() => void shareVideo(activeVideo)} className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs cursor-pointer">
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'শেয়ার' : 'Share'}</span>
                </button>
                {onNavigate && (
                  <button type="button" onClick={() => onNavigate('ai-tutor')} className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs cursor-pointer">
                    <Bot className="w-3.5 h-3.5" strokeWidth={2.3} />
                    <span>{lang === 'bn' ? 'এআই টিউটর' : 'Ask AI'}</span>
                  </button>
                )}
                <a href={activeVideo.url} target="_blank" rel="noopener noreferrer" className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs">
                  <ExternalLink className="w-3.5 h-3.5" strokeWidth={2.3} />
                  <span>YouTube</span>
                </a>
              </div>

              {playlistModalOpen && (
                <div className="app-surface-alt rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-primary inline-flex items-center gap-1.5">
                      <ListVideo className="w-3.5 h-3.5" />
                      {lang === 'bn' ? 'প্লেলিস্টে যোগ করুন' : 'Add to Playlist'}
                    </p>
                    <button type="button" onClick={() => setPlaylistModalOpen(false)} className="text-muted hover:text-primary cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && createPlaylist()}
                      placeholder={lang === 'bn' ? 'নতুন প্লেলিস্ট নাম...' : 'New playlist name...'}
                      className="app-input flex-1 px-3 py-1.5 rounded-xl text-xs"
                    />
                    <button type="button" onClick={createPlaylist} className="btn-primary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer">
                      <Plus className="w-3.5 h-3.5" />
                      {lang === 'bn' ? 'তৈরি' : 'Add'}
                    </button>
                  </div>
                  {playlists.length > 0 && (
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {playlists.map((pl) => {
                        const included = pl.videos.some((v) => v.videoId === activeVideo.videoId);
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => toggleVideoInPlaylist(pl.id, activeVideo)}
                            className="w-full px-3 py-2 rounded-xl app-surface flex items-center justify-between text-xs font-semibold text-primary cursor-pointer"
                          >
                            <span className="truncate">{pl.name} ({pl.videos.length})</span>
                            {included && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className={`${theaterMode ? '' : 'lg:col-span-4'} app-surface rounded-3xl p-5 space-y-3`}>
            <div className="flex items-center gap-2">
              <NotebookPen className="w-4 h-4 text-primary" strokeWidth={2.4} />
              <h3 className="text-sm font-bold text-primary">{lang === 'bn' ? 'ক্লাস দেখার সময় দ্রুত নোট' : 'Quick Class Note'}</h3>
            </div>
            <textarea
              rows={theaterMode ? 3 : 6}
              value={videoNote}
              onChange={(e) => setVideoNote(e.target.value)}
              placeholder={lang === 'bn' ? 'গুরুত্বপূর্ণ সূত্র বা টাইমস্ট্যাম্প লিখে রাখুন...' : 'Jot down formulas, timestamps, or key takeaways...'}
              className="app-input w-full rounded-2xl p-3.5 text-xs resize-none"
            />
            <button
              type="button"
              disabled={!videoNote.trim() || savingNote}
              onClick={() => void saveQuickNote()}
              className="btn-primary w-full py-2.5 rounded-2xl text-xs cursor-pointer disabled:opacity-50"
            >
              {savingNote ? '...' : lang === 'bn' ? 'নোটসে সংরক্ষণ করুন' : 'Save to Notes'}
            </button>
            <button
              type="button"
              disabled={fullNoteBusy}
              onClick={() => void generateFullClassNote()}
              className="btn-secondary w-full py-2.5 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {fullNoteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {fullNoteBusy
                  ? (lang === 'bn' ? 'পূর্ণ ক্লাস নোট তৈরি হচ্ছে...' : 'Generating Full Note...')
                  : (lang === 'bn' ? 'সম্পূর্ণ ক্লাস নোট বানান (AI)' : 'Generate Full Class Note (AI)')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* AI Generated Full Class Note Output */}
      {fullClassNote && activeVideo && (
        <section className="app-surface rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-primary inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{lang === 'bn' ? 'পূর্ণাঙ্গ ক্লাস নোট' : 'Full Class Note'} — {activeVideo.title.slice(0, 48)}</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void saveFullNoteToCloud()}
                className="btn-primary px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'নোটসে সেভ' : 'Save to Notes'}
              </button>
              <button
                type="button"
                onClick={() =>
                  exportStudyPdf({
                    title: activeVideo.title,
                    subtitle: `${activeVideo.channel} · Full Class Note`,
                    content: fullClassNote,
                  })
                }
                className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => setFullClassNote('')}
                className="btn-secondary p-1.5 rounded-xl cursor-pointer"
                aria-label="Close note"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="app-surface-alt rounded-2xl p-4 text-xs sm:text-sm leading-relaxed allow-select max-h-[420px] overflow-y-auto">
            <MathText text={fullClassNote} />
          </div>
        </section>
      )}

      {/* Offline Study Pack Reader */}
      {readingPack && (
        <section className="app-surface rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-muted inline-flex items-center gap-1">
                <WifiOff className="w-3 h-3" /> {lang === 'bn' ? 'অফলাইন স্টাডি প্যাক' : 'Offline Study Pack'}
              </p>
              <h3 className="text-sm font-bold text-primary truncate">{readingPack.title}</h3>
            </div>
            <button type="button" onClick={() => setReadingPack(null)} className="btn-secondary p-1.5 rounded-xl cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {readingPack.note && (
            <div className="app-surface-alt rounded-2xl p-3 text-xs allow-select">
              <p className="font-bold text-primary mb-1">{lang === 'bn' ? 'নিজের নোট:' : 'My Note:'}</p>
              <p className="whitespace-pre-wrap text-secondary">{readingPack.note}</p>
            </div>
          )}
          {readingPack.fullClassNote && (
            <div className="app-surface-alt rounded-2xl p-4 text-xs sm:text-sm allow-select max-h-[380px] overflow-y-auto">
              <MathText text={readingPack.fullClassNote} />
            </div>
          )}
        </section>
      )}

      {/* YouTube-Style Personal Library Tabs (Watch Later, Playlists, Offline Study Packs, History) */}
      <section className="app-surface rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'later' as const, bn: `পরে দেখুন (${watchLater.length})`, en: `Watch Later (${watchLater.length})`, icon: Clock },
            { id: 'playlists' as const, bn: `প্লেলিস্ট (${playlists.length})`, en: `Playlists (${playlists.length})`, icon: ListVideo },
            { id: 'offline' as const, bn: `অফলাইন প্যাক (${offlinePacks.length})`, en: `Offline (${offlinePacks.length})`, icon: WifiOff },
            { id: 'history' as const, bn: `হিস্ট্রি (${watchHistory.length})`, en: `History (${watchHistory.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLibraryTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  libraryTab === tab.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? tab.bn : tab.en}</span>
              </button>
            );
          })}
        </div>

        {libraryTab === 'later' && (
          watchLater.length === 0 ? (
            <p className="text-xs text-muted py-2">
              {lang === 'bn' ? 'যেকোনো ভিডিওর নিচে "পরে দেখুন" বাটনে ট্যাপ করে এখানে জমিয়ে রাখুন।' : 'Tap "Watch Later" on any video to queue it here.'}
            </p>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {watchLater.map((v) => (
                <div key={`later-${v.videoId}`} className="app-surface-alt rounded-2xl p-2 flex items-center gap-2.5 min-w-[230px] max-w-[260px] shrink-0">
                  <button type="button" onClick={() => selectVideoToPlay(v)} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
                    <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/mqdefault.jpg`} alt={v.title} referrerPolicy="no-referrer" className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black/20" />
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold text-primary line-clamp-2 leading-tight">{v.title}</span>
                      <span className="block text-[10px] text-muted truncate mt-0.5">{v.channel}</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => toggleWatchLater(v)} className="text-muted hover:text-rose-500 p-1 cursor-pointer" aria-label="Remove">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )
        )}

        {libraryTab === 'playlists' && (
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <input
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createPlaylist()}
                placeholder={lang === 'bn' ? 'নতুন স্টাডি প্লেলিস্টের নাম (যেমন: HSC Physics Ch-2)...' : 'New study playlist (e.g. HSC Physics Ch-2)...'}
                className="app-input flex-1 px-3 py-2 rounded-xl text-xs"
              />
              <button type="button" onClick={createPlaylist} className="btn-primary px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'তৈরি' : 'Create'}</span>
              </button>
            </div>
            {playlists.length === 0 ? (
              <p className="text-xs text-muted">{lang === 'bn' ? 'এখনও কোনো প্লেলিস্ট তৈরি করা হয়নি।' : 'No playlists created yet.'}</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {playlists.map((pl) => (
                  <div key={pl.id} className="app-surface-alt rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-primary truncate">{pl.name} ({pl.videos.length})</p>
                      <button type="button" onClick={() => deletePlaylist(pl.id)} className="text-muted hover:text-rose-500 cursor-pointer" aria-label="Delete playlist">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {pl.videos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setVideos(pl.videos);
                          selectVideoToPlay(pl.videos[0]);
                        }}
                        className="btn-secondary w-full py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" fill="currentColor" />
                        <span>{lang === 'bn' ? 'প্লেলিস্ট চালান' : 'Play Queue'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {libraryTab === 'offline' && (
          <div className="space-y-2">
            <p className="text-[11px] text-muted">
              {lang === 'bn'
                ? 'YouTube নীতিমালা অনুযায়ী সরাসরি ভিডিও ফাইল (MP4) ডাউনলোড করা যায় না — তবে ক্লাসের নোট, সম্পূর্ণ AI ক্লাস নোট ও রেফারেন্স প্যাক ইন্টারনেট ছাড়াই অফলাইনে পড়ার জন্য সেভ থাকে।'
                : 'Per YouTube Terms, raw MP4 video files are not ripped. Your saved study metadata, notes, and AI full class notes stay readable offline.'}
            </p>
            {offlinePacks.length === 0 ? (
              <p className="text-xs text-muted py-1">{lang === 'bn' ? 'এখনও কোনো অফলাইন স্টাডি প্যাক সেভ করা হয়নি।' : 'No offline study packs saved yet.'}</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {offlinePacks.map((pack) => (
                  <div key={`off-${pack.videoId}`} className="app-surface-alt rounded-2xl p-3 space-y-2">
                    <p className="text-xs font-bold text-primary line-clamp-2">{pack.title}</p>
                    <p className="text-[10px] text-muted truncate">{pack.channel} · {pack.fullClassNote ? (lang === 'bn' ? 'পূর্ণ AI নোটসহ' : 'Includes AI note') : (lang === 'bn' ? 'সংক্ষিপ্ত প্যাক' : 'Quick pack')}</p>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setReadingPack(pack)} className="btn-primary flex-1 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer">
                        {lang === 'bn' ? 'অফলাইনে পড়ুন' : 'Read Offline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOfflinePacks((prev) => prev.filter((p) => p.videoId !== pack.videoId))}
                        className="btn-secondary p-1.5 rounded-xl cursor-pointer"
                        aria-label="Delete pack"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {libraryTab === 'history' && (
          watchHistory.length === 0 ? (
            <p className="text-xs text-muted py-2">{lang === 'bn' ? 'কোনো দেখার হিস্ট্রি নেই।' : 'Watch history is empty.'}</p>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button type="button" onClick={() => setWatchHistory([])} className="text-[11px] font-semibold text-muted hover:text-primary cursor-pointer">
                  {lang === 'bn' ? 'হিস্ট্রি মুছুন' : 'Clear history'}
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {watchHistory.slice(0, 10).map((v) => (
                  <button
                    key={`hist-${v.videoId}`}
                    type="button"
                    onClick={() => selectVideoToPlay(v)}
                    className="app-surface-alt rounded-2xl p-2 flex items-center gap-2.5 min-w-[220px] max-w-[250px] shrink-0 text-left cursor-pointer"
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/mqdefault.jpg`}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black/20"
                    />
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold text-primary line-clamp-2 leading-tight">{v.title}</span>
                      <span className="block text-[10px] text-muted truncate mt-0.5">{v.channel}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )
        )}
      </section>

      {/* Video Results Grid + Channel Filter */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-primary">
            {lang === 'bn' ? 'সংশ্লিষ্ট শিক্ষামূলক ভিডিওসমূহ' : 'Matching Education Videos'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {availableChannels.length > 1 && (
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="app-input px-3 py-1.5 rounded-xl text-xs max-w-[170px]"
                aria-label="Filter by channel"
              >
                <option value="all">{lang === 'bn' ? 'সকল চ্যানেল' : 'All Channels'}</option>
                {availableChannels.map((ch) => (
                  <option key={ch} value={ch}>{ch}</option>
                ))}
              </select>
            )}
            {sortedVideos.length > 1 && (
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'default' | 'channel' | 'title')}
                className="app-input px-3 py-1.5 rounded-xl text-xs"
                aria-label="Sort videos"
              >
                <option value="default">{lang === 'bn' ? 'সর্বাধিক প্রাসঙ্গিক' : 'Most Relevant'}</option>
                <option value="channel">{lang === 'bn' ? 'চ্যানেল অনুযায়ী' : 'By Channel'}</option>
                <option value="title">{lang === 'bn' ? 'শিরোনাম অনুযায়ী' : 'By Title'}</option>
              </select>
            )}
          </div>
        </div>
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-48 rounded-3xl skeleton" />
            ))}
          </div>
        ) : sortedVideos.length === 0 ? (
          <div className="app-surface rounded-3xl p-8 text-center text-sm text-muted">
            {lang === 'bn'
              ? 'কোনো ভিডিও পাওয়া যায়নি। অন্য বিষয় লিখে খুঁজুন বা সরাসরি YouTube লিংক পেস্ট করুন।'
              : 'No videos found yet. Try another keyword or paste a YouTube URL above.'}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sortedVideos.map((v) => {
              const isPlaying = activeVideo?.videoId === v.videoId;
              return (
                <button
                  key={v.videoId}
                  type="button"
                  onClick={() => selectVideoToPlay(v)}
                  className={`app-card-interactive rounded-3xl overflow-hidden text-left flex flex-col cursor-pointer ${
                    isPlaying ? 'ring-2 ring-current' : ''
                  }`}
                >
                  <div className="relative aspect-video w-full app-surface-alt overflow-hidden">
                    <img
                      src={`https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/hqdefault.jpg`}
                      alt={v.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <div className="w-10 h-10 rounded-full bg-black/75 text-white flex items-center justify-center">
                        <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
                      </div>
                    </div>
                  </div>
                  <div className="p-3.5 space-y-1 flex-1">
                    <p className="text-xs font-bold text-primary line-clamp-2">{v.title}</p>
                    <p className="text-[11px] text-muted truncate">
                      {v.channel} {v.durationHint ? `· ${v.durationHint}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {!loading && sortedVideos.length > 0 && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMoreVideos()}
              className="btn-secondary px-6 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loadingMore ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCw className="w-3.5 h-3.5" />
              )}
              <span>
                {loadingMore
                  ? lang === 'bn'
                    ? 'লোড হচ্ছে...'
                    : 'Loading more...'
                  : lang === 'bn'
                    ? 'আরও ভিডিও দেখুন'
                    : 'Load More Videos'}
              </span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
