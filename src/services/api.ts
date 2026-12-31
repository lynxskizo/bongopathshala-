import { auth } from './firebase';
import type { RagQueryContextPayload } from '../utils/clientRag';
import { getApiBaseUrl, isNativeAndroidApp, isPreviewProxyUrl, resolveApiUrl } from '../utils/nativeBridge';
import type { ReferenceImageItem, SkillAppId, StudioArtifactPayload, StudioArtifactType, TutorPluginId } from '../types';

function formatNativeFetchError(err: unknown): Error {
  if (isNativeAndroidApp() && err instanceof TypeError) {
    const base = getApiBaseUrl();
    if (isPreviewProxyUrl(base)) {
      return new Error(
        'APK থেকে প্রাইভেট প্রিভিউ সার্ভারে (ais-pre) সংযোগ ব্লক হচ্ছে। অ্যাপটি Publish করে পাবলিক লিংক GitHub Secret (VITE_API_BASE_URL)-এ দিন।'
      );
    }
    return new Error('সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ বা সার্ভারের অবস্থা পরীক্ষা করে আবার চেষ্টা করুন।');
  }
  return err instanceof Error ? err : new Error(String(err));
}

async function buildHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Proceed without token so guest/offline requests continue gracefully
    }
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit, allowRetry = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(resolveApiUrl(url), {
      ...init,
      headers: await buildHeaders(init?.headers as Record<string, string> | undefined),
    });
  } catch (err) {
    throw formatNativeFetchError(err);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errPayload = data as { error?: string; retryAfterSeconds?: number };
    const isRetryableAI429 =
      allowRetry &&
      res.status === 429 &&
      url.startsWith('/api/ai/') &&
      typeof errPayload.retryAfterSeconds === 'number' &&
      errPayload.retryAfterSeconds > 0 &&
      errPayload.retryAfterSeconds <= 15 &&
      !init?.signal?.aborted;
    if (isRetryableAI429) {
      const waitMs = Math.min(5000, Math.max(1200, errPayload.retryAfterSeconds! * 1000));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return requestJson<T>(url, init, false);
    }
    const message = errPayload.error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export interface AIUsageInfo {
  date: string;
  requests: number;
  estimatedTokens: number;
  dailyRequestLimit: number;
  dailyTokenLimit: number;
}

export interface TutorResponse {
  answer: string;
  sources: { id: string; chapter: string; classLabel: string; sourceName: string; status: string }[];
  webSources?: { url: string; title?: string }[];
  referenceImages?: ReferenceImageItem[];
  usage: AIUsageInfo;
  disclaimer: string;
}

export interface OfficialNoticeItem {
  id: string;
  title: string;
  authority: string;
  summary: string;
  dateLabel?: string;
  category: 'exam' | 'curriculum' | 'admission' | 'holiday' | 'scholarship' | 'university' | 'job' | 'general';
  url?: string;
  imageUrl?: string;
  pdfUrl?: string;
  storySlug?: string;
  isOfficialDomain: boolean;
  isRelevant?: boolean;
  sourceKind?: 'gov_portal' | 'bd_news';
}

export interface NoticeDetailPayload {
  title: string;
  authority: string;
  dateLabel?: string;
  imageUrl?: string;
  paragraphs: string[];
  pdfUrl?: string;
  sourceUrl: string;
  isOfficialDomain: boolean;
}

export interface OfficialNoticeResponse {
  source: string;
  fetchedAt: string;
  notices: OfficialNoticeItem[];
  groundedSources: { title?: string; url: string; domain: string }[];
  liveSearchAvailable: boolean;
  note: string;
}

export interface EduVideoItem {
  videoId: string;
  title: string;
  channel: string;
  topic: string;
  durationHint?: string;
  viewsHint?: string;
  url: string;
}

export interface VideoSearchResponse {
  query: string;
  fetchedAt: string;
  videos: EduVideoItem[];
  liveSearchAvailable: boolean;
}

export interface PublicQuestion {
  id: string;
  educationLevel: string;
  classLabel: string;
  subject: string;
  chapter: string;
  questionType: 'mcq' | 'short' | 'creative' | 'written' | 'true_false';
  difficulty: 'easy' | 'medium' | 'hard';
  promptBn: string;
  promptEn: string;
  options?: { id: string; textBn: string; textEn: string }[];
  source: string;
  year?: number;
  boardOrUniversity?: string;
  paperType?: 'board' | 'admission' | 'model';
  examTag?: string;
  verificationStatus: 'sample';
}

export interface PublicExam {
  id: string;
  titleBn: string;
  titleEn: string;
  subject: string;
  classLabel: string;
  durationMinutes: number;
  examType: 'practice' | 'chapter' | 'model';
  paperType?: 'board' | 'admission' | 'model';
  year?: number;
  boardOrUniversity?: string;
  examTag?: string;
  totalMarks: number;
  verificationStatus: 'sample';
  questionIds: string[];
}

export interface ExamEvaluation {
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  timeTakenSeconds: number;
  topicAnalysis: { topic: string; total: number; correct: number; accuracy: number }[];
  breakdown: {
    questionId: string;
    promptBn: string;
    promptEn: string;
    selectedOptionId: string | null;
    correctOptionId?: string;
    isCorrect: boolean;
    explanationBn: string;
    explanationEn: string;
    topicTag: string;
  }[];
  evaluatedAt: string;
}

export interface NoticeAnalyticsResult {
  analysis: {
    executiveSummary: string;
    examImpactScore: number;
    urgentAlerts: { title: string; reason: string; priority: 'high' | 'medium' | 'low' }[];
    actionChecklist: string[];
    categoryBreakdown: { category: string; count: number; takeaway: string }[];
    studyRecommendation: string;
  };
  usage: AIUsageInfo;
  analyzedCount: number;
  analyzedAt: string;
}

export interface ContentAnalysisResult {
  analysis: {
    overview: string;
    keyConcepts: string[];
    difficultyMix: { easy: number; medium: number; hard: number };
    examWeightage: string;
    estimatedMinutes: number;
    commonMistakes: string[];
    studyTips: string[];
    selfCheckQuestions: string[];
  };
  usage: AIUsageInfo;
}

export const api = {
  getAIUsage: () => requestJson<AIUsageInfo>('/api/ai/usage'),
  getAIStats: () =>
    requestJson<{ activeUsersToday: number; totalRequestsToday: number; totalEstimatedTokensToday: number }>(
      '/api/ai/stats'
    ),
  askTutor: (payload: {
    message: string;
    subject: string;
    language: 'bn' | 'en';
    classLevel?: string;
    board?: string;
    group?: string;
    targetExam?: string;
    thinkingLevel?: 'low' | 'medium' | 'high';
    replyLength?: 'auto' | 'concise' | 'balanced' | 'detailed' | 'unlimited';
    memoryItems?: string[];
    customPersona?: string;
    webSearch?: boolean;
    plugins?: TutorPluginId[];
    projectContext?: { name: string; subject?: string; instructions?: string; referenceNote?: string };
    skillsContext?: { connectedApps: string[]; summary: string };
    ragContext?: RagQueryContextPayload;
    imageBase64?: string;
    imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
    extraImages?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }[];
    history?: { role: 'user' | 'assistant'; content: string }[];
  }) => requestJson<TutorResponse>('/api/ai/tutor', { method: 'POST', body: JSON.stringify(payload) }),
  streamTutor: async (
    payload: {
      message: string;
      subject: string;
      language: 'bn' | 'en';
      classLevel?: string;
      board?: string;
      group?: string;
      targetExam?: string;
      thinkingLevel?: 'low' | 'medium' | 'high';
      replyLength?: 'auto' | 'concise' | 'balanced' | 'detailed' | 'unlimited';
      memoryItems?: string[];
      customPersona?: string;
      webSearch?: boolean;
      plugins?: TutorPluginId[];
      projectContext?: { name: string; subject?: string; instructions?: string; referenceNote?: string };
      skillsContext?: { connectedApps: string[]; summary: string };
      ragContext?: RagQueryContextPayload;
      imageBase64?: string;
      imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
      extraImages?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }[];
      history?: { role: 'user' | 'assistant'; content: string }[];
    },
    callbacks: {
      onMeta?: (meta: { sources: TutorResponse['sources'] }) => void;
      onDelta: (text: string) => void;
      onDone?: (done: {
        webSources: { url: string; title?: string }[];
        referenceImages?: ReferenceImageItem[];
        appActions?: Array<{
          type: string;
          [key: string]: unknown;
        }>;
        usage: AIUsageInfo;
      }) => void;
      onError?: (err: string) => void;
    },
    signal?: AbortSignal
  ) => {
    const runStream = async (allowRetry: boolean): Promise<void> => {
      let res: Response;
      try {
        res = await fetch(resolveApiUrl('/api/ai/tutor/stream'), {
          method: 'POST',
          headers: await buildHeaders(),
          body: JSON.stringify(payload),
          signal,
        });
      } catch (err) {
        throw formatNativeFetchError(err);
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; retryAfterSeconds?: number };
        if (allowRetry && res.status === 429 && typeof data.retryAfterSeconds === 'number' && !signal?.aborted) {
          const waitMs = Math.min(5000, Math.max(1200, data.retryAfterSeconds * 1000));
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          return runStream(false);
        }
        throw new Error(data.error || `Stream failed (${res.status})`);
      }
      if (!res.body) {
        throw new Error('Streaming is not supported by this browser.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let emittedAnyDelta = false;
      let retryWaitSec: number | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          const lines = block.split('\n');
          let eventType = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          try {
            const parsed = JSON.parse(dataStr);
            if (eventType === 'meta') callbacks.onMeta?.(parsed);
            else if (eventType === 'delta' && typeof parsed.text === 'string') {
              emittedAnyDelta = true;
              callbacks.onDelta(parsed.text);
            } else if (eventType === 'done') callbacks.onDone?.(parsed);
            else if (eventType === 'error') {
              if (allowRetry && !emittedAnyDelta && typeof parsed.retryAfterSeconds === 'number' && !signal?.aborted) {
                retryWaitSec = parsed.retryAfterSeconds;
                break;
              }
              callbacks.onError?.(parsed.error || 'AI streaming failed.');
            }
          } catch {
            // ignore malformed SSE chunk
          }
        }
        if (retryWaitSec !== null) break;
      }

      if (retryWaitSec !== null && allowRetry && !signal?.aborted) {
        const waitMs = Math.min(5000, Math.max(1200, retryWaitSec * 1000));
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        return runStream(false);
      }
    };

    return runStream(true);
  },
  getOfficialNotices: (
    source = 'all',
    lang: 'bn' | 'en' = 'bn',
    refresh = false,
    profileCtx?: { level?: string; classId?: string; board?: string; group?: string; subjects?: string[] }
  ) => {
    const qs = new URLSearchParams({ source, lang });
    if (refresh) qs.set('refresh', '1');
    if (profileCtx?.level) qs.set('level', profileCtx.level);
    if (profileCtx?.classId) qs.set('classId', profileCtx.classId);
    if (profileCtx?.board) qs.set('board', profileCtx.board);
    if (profileCtx?.group) qs.set('group', profileCtx.group);
    if (profileCtx?.subjects?.length) qs.set('subjects', profileCtx.subjects.join(','));
    return requestJson<OfficialNoticeResponse>(`/api/notices/official?${qs.toString()}`);
  },
  getNoticeDetail: (params: { url?: string; slug?: string }) => {
    const qs = new URLSearchParams();
    if (params.slug) qs.set('slug', params.slug);
    if (params.url) qs.set('url', params.url);
    return requestJson<NoticeDetailPayload>(`/api/notices/detail?${qs.toString()}`);
  },
  searchEduVideos: (params: { q: string; classLevel?: string; subject?: string; channel?: string; refresh?: boolean }) => {
    const qs = new URLSearchParams({ q: params.q });
    if (params.classLevel) qs.set('classLevel', params.classLevel);
    if (params.subject) qs.set('subject', params.subject);
    if (params.channel) qs.set('channel', params.channel);
    if (params.refresh) qs.set('refresh', '1');
    return requestJson<VideoSearchResponse>(`/api/videos/search?${qs.toString()}`);
  },
  extractImageText: (payload: {
    imageBase64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    language: 'bn' | 'en';
  }) =>
    requestJson<{ text: string; usage?: AIUsageInfo }>('/api/ai/ocr', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  solveImage: (payload: {
    imageBase64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    questionNote?: string;
    language: 'bn' | 'en';
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
  }) => requestJson<{ answer: string; usage: AIUsageInfo }>('/api/ai/solve-image', { method: 'POST', body: JSON.stringify(payload) }),
  askPdf: (payload: {
    pdfBase64?: string;
    ragContext?: RagQueryContextPayload;
    pageImages?: { page: number; base64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp' }[];
    task: 'summary' | 'key_points' | 'qa' | 'revision_notes' | 'questions';
    question?: string;
    language: 'bn' | 'en';
  }) => requestJson<{ answer: string; usage: AIUsageInfo }>('/api/ai/pdf-tutor', { method: 'POST', body: JSON.stringify(payload) }),
  generateSummary: (payload: {
    topic: string;
    style: 'short' | 'detailed' | 'formulas' | 'definitions' | 'revision';
    language: 'bn' | 'en';
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
  }) => requestJson<{ summary: string; usage: AIUsageInfo }>('/api/ai/summary', { method: 'POST', body: JSON.stringify(payload) }),
  generateQuiz: (payload: {
    subject: string;
    chapter: string;
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
    difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
    count: number;
    language: 'bn' | 'en';
    ragContext?: RagQueryContextPayload;
  }) =>
    requestJson<{
      questions: { question: string; options: string[]; correctIndex: number; explanation: string; topic?: string }[];
      generatedByAI: boolean;
      usage: AIUsageInfo;
    }>('/api/ai/quiz', { method: 'POST', body: JSON.stringify(payload) }),
  generateStudioArtifact: (
    payload: {
      artifactType: StudioArtifactType;
      topic: string;
      subject: string;
      language: 'bn' | 'en';
      depth?: 'quick' | 'standard' | 'deep' | 'mega';
      classLevel?: string;
      group?: string;
      board?: string;
      targetExam?: string;
      ragContext?: RagQueryContextPayload;
      history?: { role: 'user' | 'assistant'; content: string }[];
      batchStart?: number;
      batchSize?: number;
      existingTitles?: string[];
    },
    signal?: AbortSignal
  ) =>
    requestJson<{
      artifact: StudioArtifactPayload;
      usage?: AIUsageInfo;
      cached?: boolean;
    }>('/api/ai/studio', { method: 'POST', body: JSON.stringify(payload), signal }),
  generatePodcastAudio: (
    payload: {
      dialogue: { speaker: 'Host A' | 'Host B'; text: string; emotion?: string }[];
      language: 'bn' | 'en';
    },
    signal?: AbortSignal
  ) =>
    requestJson<{
      audioBase64?: string;
      mimeType?: string;
      model?: string;
      cached?: boolean;
      fallback?: 'segment';
    }>('/api/ai/studio-podcast-audio', { method: 'POST', body: JSON.stringify(payload), signal }),
  gradeVivaAnswer: (payload: {
    topic: string;
    question: string;
    idealAnswer?: string;
    studentAnswer: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<{
      score: number;
      verdict: 'excellent' | 'good' | 'needs_work';
      feedback: string;
      improvedAnswer: string;
      tip: string;
    }>('/api/ai/studio-viva-grade', { method: 'POST', body: JSON.stringify(payload) }),
  summarizeVivaSession: (payload: {
    topic: string;
    subject?: string;
    language: 'bn' | 'en';
    strictness: string;
    cameraUsed: boolean;
    durationSec: number;
    marksLog?: {
      question: string;
      studentSummary?: string;
      verdict: 'correct' | 'partial' | 'wrong';
      mark: number;
      remark?: string;
    }[];
    conductLog?: string[];
    transcript: { role: 'examiner' | 'student'; text: string }[];
  }) =>
    requestJson<{
      overallScore: number;
      conductScore: number;
      confidenceScore: number;
      clarityScore: number;
      verdict: 'excellent' | 'good' | 'needs_work';
      expressionSummary: string;
      strengths: string[];
      improvements: string[];
      overallFeedback: string;
    }>('/api/ai/studio-viva-summary', { method: 'POST', body: JSON.stringify(payload) }),
  generateRoutine: (payload: {
    description: string;
    language: 'bn' | 'en';
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
    wakeTime?: string;
    sleepTime?: string;
    existingRoutines?: { title: string; time: string; endTime?: string; daysOfWeek?: number[] }[];
  }) =>
    requestJson<{
      tip: string;
      items: {
        title: string;
        time: string;
        endTime?: string;
        daysOfWeek?: number[];
        durationMinutes: number;
        category: 'study' | 'prayer' | 'exercise' | 'break' | 'exam' | 'other';
        alarmEnabled: boolean;
        sound: 'chime' | 'bell' | 'school_bell' | 'serene' | 'pulse';
        note?: string;
      }[];
      usage: AIUsageInfo;
    }>('/api/ai/routine', { method: 'POST', body: JSON.stringify(payload) }),
  generateFlashcards: (payload: {
    topic: string;
    subject: string;
    count: number;
    language: 'bn' | 'en';
  }) =>
    requestJson<{ cards: { front: string; back: string; subject?: string }[]; usage: AIUsageInfo }>('/api/ai/flashcards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  categorizeFlashcards: (payload: {
    cards: { id: string; front: string; back?: string }[];
    language: 'bn' | 'en';
  }) =>
    requestJson<{ categories: { id: string; subject: string }[]; usage: AIUsageInfo }>('/api/ai/categorize-flashcards', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateStudyPlan: (payload: {
    subjects: string[];
    dailyHours: number;
    days: number;
    examGoal?: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<{
      tasks: { title: string; subject: string; dayOffset: number; durationMinutes: number; priority: 'low' | 'medium' | 'high' }[];
      usage: AIUsageInfo;
    }>('/api/ai/study-plan', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateWritten: (payload: {
    question: string;
    studentAnswer: string;
    subject: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<{ feedback: string; aiGenerated: boolean; usage: AIUsageInfo }>('/api/ai/evaluate-written', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeNotices: (payload: {
    notices: { title: string; authority?: string; category?: string; summary?: string; dateLabel?: string }[];
    classLevel?: string;
    board?: string;
    group?: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<NoticeAnalyticsResult>('/api/ai/analyze-notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeContent: (payload: {
    title: string;
    content: string;
    subject: string;
    classLevel?: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<ContentAnalysisResult>('/api/ai/analyze-content', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getQuestions: (params: {
    subject?: string;
    difficulty?: string;
    questionType?: string;
    year?: string;
    board?: string;
    paperType?: string;
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.subject) qs.set('subject', params.subject);
    if (params.difficulty) qs.set('difficulty', params.difficulty);
    if (params.questionType) qs.set('questionType', params.questionType);
    if (params.year) qs.set('year', params.year);
    if (params.board) qs.set('board', params.board);
    if (params.paperType) qs.set('paperType', params.paperType);
    if (params.q) qs.set('q', params.q);
    return requestJson<{ questions: PublicQuestion[] }>(`/api/questions?${qs.toString()}`);
  },
  checkQuestionAnswer: (questionId: string, selectedOptionId?: string) =>
    requestJson<{
      questionId: string;
      isCorrect: boolean;
      correctOptionId?: string;
      sampleAnswerBn: string;
      sampleAnswerEn: string;
      explanationBn: string;
      explanationEn: string;
    }>(`/api/questions/${encodeURIComponent(questionId)}/check`, {
      method: 'POST',
      body: JSON.stringify({ selectedOptionId }),
    }),
  getExams: (params?: { year?: string; board?: string; paperType?: string }) => {
    const qs = new URLSearchParams();
    if (params?.year) qs.set('year', params.year);
    if (params?.board) qs.set('board', params.board);
    if (params?.paperType) qs.set('paperType', params.paperType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ exams: PublicExam[] }>(`/api/exams${suffix}`);
  },
  getExam: (examId: string) =>
    requestJson<{ exam: PublicExam; questions: PublicQuestion[] }>(`/api/exams/${encodeURIComponent(examId)}`),
  submitExam: (examId: string, answers: Record<string, string>, timeTakenSeconds: number) =>
    requestJson<ExamEvaluation>(`/api/exams/${encodeURIComponent(examId)}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers, timeTakenSeconds }),
    }),
  getAppVersion: () =>
    requestJson<{
      version: string;
      releasedAt: string;
      versionCode?: number;
      minNativeVersionCode?: number;
      releaseMetaUrl?: string;
      apkUrl?: string;
      otaUrl?: string;
      titleBn: string;
      titleEn: string;
      highlightsBn: string[];
      highlightsEn: string[];
    }>('/api/version'),
  synthesizeSpeech: (payload: { text: string; voice: string; emotion: string; language: string }) =>
    requestJson<{
      audioBase64?: string;
      mimeType?: string;
      model?: string;
      voice: string;
      emotion: string;
      fallback?: 'browser';
      errorReason?: string;
    }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transcribeAudio: (payload: { audioBase64: string; mimeType: string; languageHint?: string }) =>
    requestJson<{ text: string; usage?: AIUsageInfo }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendLynxCommand: (payload: {
    transcript: string;
    language?: string;
    currentSection?: string;
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
    appSnapshot?: string;
    history?: { role: 'user' | 'assistant'; content: string }[];
  }) =>
    requestJson<{
      reply: string;
      emotion: 'warm_mentor' | 'cheerful' | 'calm' | 'energetic' | 'empathetic' | 'serious';
      detectedLang: string;
      actions: Array<{
        type: string;
        section?: string;
        studioTool?: string;
        topic?: string;
        subject?: string;
        count?: number;
        description?: string;
        scope?: 'all' | 'daily' | 'weekly' | 'today';
        match?: string;
        taskId?: string;
        done?: boolean;
        time?: string;
        endTime?: string;
        daysOfWeek?: number[];
        replace?: boolean;
        durationMinutes?: number;
        alarmEnabled?: boolean;
        status?: 'completed' | 'revising' | 'reading' | 'not_started';
        priority?: 'high' | 'medium' | 'low';
        mode?: 'daily' | 'weekly' | 'today' | 'light' | 'dark';
        chapter?: string;
        title?: string;
        date?: string;
        dueDate?: string;
        category?: string;
        query?: string;
        themeId?: string;
        lang?: 'bn' | 'en';
        minutes?: number;
        voiceId?: string;
        emotion?: string;
        prompt?: string;
        noteContent?: string;
        speed?: number;
      }>;
      usage?: AIUsageInfo;
    }>('/api/ai/lynx-command', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendLynxVoiceTurn: (payload: {
    audioBase64: string;
    mimeType: string;
    language?: string;
    currentSection?: string;
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
    appSnapshot?: string;
    history?: { role: 'user' | 'assistant'; content: string }[];
  }) =>
    requestJson<{
      transcript: string;
      reply: string;
      isNoise?: boolean;
      emotion: 'warm_mentor' | 'cheerful' | 'calm' | 'energetic' | 'empathetic' | 'serious';
      detectedLang: string;
      actions: Array<{
        type: string;
        section?: string;
        studioTool?: string;
        topic?: string;
        subject?: string;
        count?: number;
        description?: string;
        scope?: 'all' | 'daily' | 'weekly' | 'today';
        match?: string;
        taskId?: string;
        done?: boolean;
        time?: string;
        endTime?: string;
        daysOfWeek?: number[];
        replace?: boolean;
        durationMinutes?: number;
        alarmEnabled?: boolean;
        status?: 'completed' | 'revising' | 'reading' | 'not_started';
        priority?: 'high' | 'medium' | 'low';
        mode?: 'daily' | 'weekly' | 'today' | 'light' | 'dark';
        chapter?: string;
        title?: string;
        date?: string;
        dueDate?: string;
        category?: string;
        query?: string;
        themeId?: string;
        lang?: 'bn' | 'en';
        minutes?: number;
        voiceId?: string;
        emotion?: string;
        prompt?: string;
        noteContent?: string;
        speed?: number;
      }>;
      usage?: AIUsageInfo;
    }>('/api/ai/lynx-voice-turn', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateFlashcardsFromPdf: (payload: {
    extractedText?: string;
    pdfBase64?: string;
    fileName?: string;
    subject?: string;
    count: number;
    language: 'bn' | 'en';
    classLevel?: string;
    group?: string;
    board?: string;
  }) =>
    requestJson<{
      detectedSubject: string;
      cards: { front: string; back: string; subject: string }[];
      usage?: AIUsageInfo;
    }>('/api/ai/flashcards-from-pdf', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  assistVideoSearch: (payload: {
    query: string;
    language: 'bn' | 'en';
    classLevel?: string;
    group?: string;
    board?: string;
  }) =>
    requestJson<{
      refinedQuery: string;
      subTopics: string[];
      recommendedChannels: string[];
      studyTip: string;
      usage?: AIUsageInfo;
    }>('/api/ai/video-search-assist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateCqPaper: (payload: {
    examType: string;
    boardOrUni: string;
    year: number;
    subject: string;
    chapter?: string;
    customWish?: string;
    count?: number;
    includeDiagrams?: boolean;
    difficulty?: 'board_standard' | 'supplement_hard' | 'pre_test' | 'admission_written';
    paperCode?: string;
    classLevel?: string;
    group?: string;
    board?: string;
    targetExam?: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<{
      paper: CqPaperData;
      usage?: AIUsageInfo;
    }>('/api/ai/cq-paper', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  gradeCqImage: (payload: {
    imageBase64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    subject: string;
    examType: string;
    chapter?: string;
    stimulus: string;
    questions: { part: string; text: string; marks?: string }[];
    studentNote?: string;
    language: 'bn' | 'en';
  }) =>
    requestJson<{ result: CqGradeResult; usage?: AIUsageInfo }>('/api/ai/grade-cq-image', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCqSolution: (payload: {
    subject: string;
    examType: string;
    chapter?: string;
    stimulus: string;
    questions: { part: string; text: string; marks?: string }[];
    language: 'bn' | 'en';
  }) =>
    requestJson<CqSolutionResult & { usage?: AIUsageInfo }>('/api/ai/cq-solution', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export interface CqDiagramElement {
  type: 'rect' | 'circle' | 'line' | 'arrow' | 'text' | 'polyline' | 'polygon' | 'path';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  r?: number;
  points?: string;
  d?: string;
  fill?: string;
  label?: string;
  labelX?: number;
  labelY?: number;
  anchor?: 'start' | 'middle' | 'end';
  strokeWidth?: number;
  dashed?: boolean;
  color?: string;
}

export interface CqDiagram {
  viewBox?: string;
  caption?: string;
  elements: CqDiagramElement[];
}

export interface CqSlideItem {
  number: number;
  chapter: string;
  sourceStyle: string;
  stimulus: string;
  diagram?: CqDiagram;
  questions: { part: string; text: string; marks: string }[];
  answerHint: string;
}

export interface CqPaperData {
  boardTitle: string;
  subjectTitle: string;
  code: string;
  timeLabel: string;
  marksLabel: string;
  year: number;
  examType: string;
  boardOrUni: string;
  difficulty: string;
  totalCqs: number;
  totalMarks?: number;
  totalMinutes?: number;
  cqs: CqSlideItem[];
}

export interface CqGradeResult {
  totalMarks: number;
  maxMarks: number;
  parts: {
    part: string;
    awarded: number;
    maxMarks: number;
    status: 'correct' | 'partial' | 'wrong' | 'missing';
    feedback: string;
  }[];
  overallFeedback: string;
  improvements: string[];
  ruleChecks: {
    formulaUsed: boolean;
    unitsCorrect: boolean;
    neatness: boolean;
    logicalSteps: boolean;
  };
}

export interface CqSolutionResult {
  solutions: { part: string; marks: number; answer: string }[];
  keyTakeaway: string;
}

