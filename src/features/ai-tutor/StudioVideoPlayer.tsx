import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Subtitles,
} from 'lucide-react';
import type { StudioVideoScene } from '../../types';
import { formatNum } from '../../localization/translations';
import { MathText } from '../../components/MathText';
import { sharedStudioVoicePlayer } from '../../utils/liveAudioPlayer';

export type VideoThemeId = 'aurora' | 'midnight' | 'paper' | 'cyber';
export type VideoAspectId = '16:9' | '4:3' | '9:16';
export type VideoFontSize = 'sm' | 'md' | 'lg';
export type StudioVoicePersona = 'Puck' | 'Kore' | 'Charon' | 'Zephyr';

interface StudioVideoPlayerProps {
  title: string;
  scenes: StudioVideoScene[];
  lang: 'bn' | 'en';
  emotion: string;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  fetchHumanAudioUrl?: (
    text: string,
    voice: StudioVoicePersona,
    emo: string,
    signal?: AbortSignal
  ) => Promise<string | null>;
}

const VIDEO_THEMES: Record<
  VideoThemeId,
  { bn: string; en: string; getBg: (accent: string) => string; text: string; muted: string; box: string }
> = {
  aurora: {
    bn: 'অরোরা',
    en: 'Aurora',
    getBg: (accent) => `linear-gradient(135deg, ${accent || '#2563eb'} 0%, #0f172a 72%, #1e1b4b 100%)`,
    text: '#ffffff',
    muted: 'rgba(226,232,240,0.9)',
    box: 'rgba(0,0,0,0.34)',
  },
  midnight: {
    bn: 'ব্ল্যাকবোর্ড',
    en: 'Board',
    getBg: () => `radial-gradient(circle at 20% 20%, #1e3a2f 0%, #0b1f18 65%, #07130f 100%)`,
    text: '#fefce8',
    muted: 'rgba(254,249,195,0.88)',
    box: 'rgba(255,255,255,0.09)',
  },
  paper: {
    bn: 'ক্লাসিক পেপার',
    en: 'Paper',
    getBg: () => `linear-gradient(135deg, #fffbeb 0%, #fef3c7 55%, #fde68a 100%)`,
    text: '#0f172a',
    muted: '#334155',
    box: 'rgba(15,23,42,0.07)',
  },
  cyber: {
    bn: 'সাইবার',
    en: 'Cyber',
    getBg: (accent) => `linear-gradient(140deg, #090d16 0%, #1e1b4b 52%, ${accent || '#0284c7'} 100%)`,
    text: '#f0f9ff',
    muted: 'rgba(186,230,253,0.92)',
    box: 'rgba(15,23,42,0.52)',
  },
};

export const StudioVideoPlayer: React.FC<StudioVideoPlayerProps> = ({
  title,
  scenes,
  lang,
  emotion,
  playbackRate,
  onChangePlaybackRate,
  fetchHumanAudioUrl,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [progress, setProgress] = useState(0); // 0..100 within current scene
  const [themeId, setThemeId] = useState<VideoThemeId>('aurora');
  const [aspect, setAspect] = useState<VideoAspectId>('16:9');
  const [fontSize, setFontSize] = useState<VideoFontSize>('md');
  const [showSubs, setShowSubs] = useState(true);
  const [showCustomize, setShowCustomize] = useState(false);
  const [voice, setVoice] = useState<StudioVoicePersona>('Puck');
  const [expanded, setExpanded] = useState(false);

  const timerRef = useRef<number | null>(null);
  const playTokenRef = useRef(0);
  const [bufferingNext, setBufferingNext] = useState(false);

  const safeIdx = Math.max(0, Math.min(scenes.length - 1, sceneIdx));
  const cur = scenes[safeIdx];
  const theme = VIDEO_THEMES[themeId];

  const stopPlayback = () => {
    playTokenRef.current += 1;
    sharedStudioVoicePlayer.stop();
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setAudioLoading(false);
    setBufferingNext(false);
  };

  useEffect(() => {
    sharedStudioVoicePlayer.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    return () => stopPlayback();
  }, []);

  // Atomic synced streaming runner: real human voice starts in ~0.85s and scene flips on EXACT onAudioStart!
  const playSyncedFrom = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= scenes.length) {
      setPlaying(false);
      setAudioLoading(false);
      setBufferingNext(false);
      return;
    }

    const token = ++playTokenRef.current;
    sharedStudioVoicePlayer.stop();
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (targetIdx !== safeIdx) setBufferingNext(true);
    setAudioLoading(true);

    const advance = () => {
      if (token !== playTokenRef.current) return;
      setProgress(100);
      if (targetIdx + 1 < scenes.length) {
        playSyncedFrom(targetIdx + 1);
      } else {
        setPlaying(false);
      }
    };

    const runTimedFallback = () => {
      setBufferingNext(false);
      setAudioLoading(false);
      setProgress(0);
      setSceneIdx(targetIdx);
      const ms = Math.max(4000, (scenes[targetIdx].durationSec || 6) * 1000);
      const started = Date.now();
      const tick = () => {
        if (token !== playTokenRef.current) return;
        const pct = Math.min(100, ((Date.now() - started) / ms) * 100);
        setProgress(pct);
        if (pct >= 100) {
          advance();
        } else {
          timerRef.current = window.setTimeout(tick, 120);
        }
      };
      tick();
    };

    void sharedStudioVoicePlayer.play({
      text: scenes[targetIdx].narration,
      voice,
      emotion,
      language: /[\u0980-\u09FF]/.test(scenes[targetIdx].narration) ? 'bn-BD' : 'en-US',
      playbackRate,
      onAudioStart: () => {
        if (token !== playTokenRef.current) return;
        setBufferingNext(false);
        setAudioLoading(false);
        setProgress(0);
        setSceneIdx(targetIdx);
      },
      onProgress: (pct) => {
        if (token === playTokenRef.current) setProgress(pct);
      },
      onEnd: advance,
      onError: runTimedFallback,
    });
  };

  // Re-sync cleanly if voice or emotion changes while playing
  useEffect(() => {
    if (!playing) return;
    playSyncedFrom(safeIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice, emotion]);

  const togglePlay = () => {
    if (playing) {
      stopPlayback();
      setPlaying(false);
    } else {
      setPlaying(true);
      playSyncedFrom(safeIdx);
    }
  };

  const jumpToScene = (idx: number) => {
    const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
    if (playing) {
      playSyncedFrom(clamped);
    } else {
      setProgress(0);
      setSceneIdx(clamped);
    }
  };

  if (!cur) return null;

  const aspectClass =
    aspect === '9:16'
      ? 'max-w-[300px] mx-auto min-h-[380px]'
      : aspect === '4:3'
      ? 'min-h-[290px] sm:min-h-[330px]'
      : 'min-h-[250px] sm:min-h-[300px]';

  const titleSizeClass =
    fontSize === 'lg' ? 'text-xl sm:text-2xl' : fontSize === 'sm' ? 'text-base sm:text-lg' : 'text-lg sm:text-xl';
  const bodySizeClass =
    fontSize === 'lg' ? 'text-sm sm:text-base' : fontSize === 'sm' ? 'text-xs' : 'text-xs sm:text-sm';

  return (
    <div className="space-y-3">
      {/* Top Customization Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(Object.keys(VIDEO_THEMES) as VideoThemeId[]).map((tid) => (
            <button
              key={tid}
              type="button"
              onClick={() => setThemeId(tid)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-all shrink-0 ${
                themeId === tid ? 'btn-primary' : 'app-surface-alt border app-border text-secondary'
              }`}
            >
              {lang === 'bn' ? VIDEO_THEMES[tid].bn : VIDEO_THEMES[tid].en}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSubs((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
              showSubs ? 'btn-primary' : 'btn-secondary'
            }`}
            aria-label="Toggle subtitles"
          >
            <Subtitles className="w-3.5 h-3.5" />
            <span>CC</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className="btn-secondary px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'কাস্টমাইজ' : 'Customize'}</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="btn-secondary p-1.5 rounded-xl cursor-pointer"
            aria-label="Toggle expand"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Customization Panel */}
      {showCustomize && (
        <div className="app-surface-alt rounded-2xl p-3.5 border app-border grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'ফ্রেম অনুপাত' : 'Aspect Ratio'}
            </span>
            <div className="flex gap-1.5">
              {(['16:9', '4:3', '9:16'] as VideoAspectId[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAspect(a)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    aspect === a ? 'btn-primary' : 'app-surface border app-border text-secondary'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'লেখার আকার' : 'Font Size'}
            </span>
            <div className="flex gap-1.5">
              {([
                { id: 'sm', lbl: 'S' },
                { id: 'md', lbl: 'M' },
                { id: 'lg', lbl: 'L' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFontSize(f.id)}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    fontSize === f.id ? 'btn-primary' : 'app-surface border app-border text-secondary'
                  }`}
                >
                  {f.lbl}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted block">
              {lang === 'bn' ? 'কণ্ঠস্বর' : 'Voice Persona'}
            </span>
            <div className="flex flex-wrap gap-1">
              {(['Puck', 'Kore', 'Charon', 'Zephyr'] as StudioVoicePersona[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVoice(v)}
                  className={`px-2 py-1 rounded-lg font-bold text-[10px] cursor-pointer ${
                    voice === v ? 'btn-primary' : 'app-surface border app-border text-secondary'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Animated Video Stage */}
      <div
        className={`rounded-3xl p-5 sm:p-7 relative overflow-hidden flex flex-col justify-between gap-4 shadow-2xl border border-white/15 transition-all ${aspectClass} ${
          expanded ? 'min-h-[420px]' : ''
        }`}
        style={{ background: theme.getBg(cur.accentColor || '#2563eb'), color: theme.text }}
      >
        {/* Subtle kinetic background visual accent */}
        <svg
          viewBox="0 0 400 200"
          className={`absolute inset-0 w-full h-full pointer-events-none opacity-20 ${playing ? 'studio-video-kenburns' : ''}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <circle cx="330" cy="40" r="70" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 8" />
          <circle cx="60" cy="170" r="55" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M0 140 Q100 90 200 135 T400 110" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M0 160 Q120 115 240 155 T400 130" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
        </svg>

        {/* Top segmented progress bars */}
        <div className="relative z-10 space-y-2">
          <div className="flex gap-1.5">
            {scenes.map((_, si) => (
              <button
                key={si}
                type="button"
                onClick={() => jumpToScene(si)}
                aria-label={`Jump to scene ${si + 1}`}
                className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/25 cursor-pointer"
              >
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    background: themeId === 'paper' ? '#0f172a' : '#ffffff',
                    width: si < safeIdx ? '100%' : si === safeIdx ? `${progress}%` : '0%',
                  }}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold opacity-90">
            <span className="truncate max-w-[65%]">{title}</span>
            <span className="tabular-nums shrink-0 flex items-center gap-1.5">
              {(audioLoading || bufferingNext) && playing && <Loader2 className="w-3 h-3 animate-spin" />}
              {lang === 'bn'
                ? `দৃশ্য ${formatNum(safeIdx + 1, 'bn')} / ${formatNum(scenes.length, 'bn')}`
                : `${safeIdx + 1} / ${scenes.length}`}
            </span>
          </div>
        </div>

        {/* Scene Main Content */}
        <div key={safeIdx} className="relative z-10 space-y-3 animate-page-in">
          <h4 className={`${titleSizeClass} font-extrabold leading-snug studio-prose`}>{cur.sceneTitle}</h4>
          {cur.visualCaption && (
            <div
              className="rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold inline-block max-w-full overflow-x-auto border border-white/15 studio-formula-box"
              style={{ background: theme.box }}
            >
              <MathText text={cur.visualCaption} inline />
            </div>
          )}
        </div>

        {/* Bottom Subtitle Bar */}
        {showSubs && (
          <div
            className={`relative z-10 rounded-2xl px-4 py-2.5 leading-relaxed studio-prose border border-white/10 ${bodySizeClass}`}
            style={{ background: theme.box, color: theme.muted }}
          >
            <MathText text={cur.narration} inline />
          </div>
        )}
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => jumpToScene(safeIdx - 1)}
            className="btn-secondary p-2 rounded-xl disabled:opacity-40 cursor-pointer"
            aria-label="Previous scene"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {audioLoading && playing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : playing ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>
              {playing
                ? lang === 'bn'
                  ? 'বিরতি'
                  : 'Pause'
                : lang === 'bn'
                ? 'HD ভয়েসে চালান'
                : 'Play HD Video'}
            </span>
          </button>
          <button
            type="button"
            disabled={safeIdx >= scenes.length - 1}
            onClick={() => jumpToScene(safeIdx + 1)}
            className="btn-secondary p-2 rounded-xl disabled:opacity-40 cursor-pointer"
            aria-label="Next scene"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(true);
              void playSyncedFrom(0);
            }}
            className="btn-secondary p-2 rounded-xl cursor-pointer"
            aria-label="Replay video"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            onChangePlaybackRate(playbackRate >= 1.4 ? 0.8 : Number((playbackRate + 0.1).toFixed(1)))
          }
          className="btn-secondary px-3 py-1.5 rounded-xl text-[11px] font-bold tabular-nums cursor-pointer"
        >
          {playbackRate.toFixed(1)}x
        </button>
      </div>
    </div>
  );
};
