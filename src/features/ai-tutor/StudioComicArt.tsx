import React from 'react';
import type { StudioComicPanel } from '../../types';

type SceneKind = 'lab' | 'classroom' | 'library' | 'sky' | 'home' | 'board';

function detectSceneKind(sceneText: string, idx: number): SceneKind {
  const s = (sceneText || '').toLowerCase();
  if (/lab|ল্যাব|পরীক্ষাগার|beaker|বিকার|রসায়ন|chemical|flask|microscope|test tube/.test(s)) return 'lab';
  if (/library|লাইব্রেরি|বই|গ্রন্থাগার|book|shelf/.test(s)) return 'library';
  if (/sky|আকাশ|মহাকাশ|গ্রহ|নক্ষত্র|star|space|moon|gravity|orbit|sun|রাত/.test(s)) return 'sky';
  if (/home|বাসা|রুম|টেবিল|desk|study table|window|জানালা|ঘর|চা/.test(s)) return 'home';
  if (/board|বোর্ড|চকবোর্ড|whiteboard|formula|সূত্র|সমীকরণ|equation/.test(s)) return 'board';
  if (/class|ক্লাস|স্কুল|কলেজ|classroom|শিক্ষক/.test(s)) return 'classroom';
  const cycle: SceneKind[] = ['classroom', 'board', 'lab', 'home', 'library', 'sky'];
  return cycle[idx % cycle.length];
}

const MANGA_PALETTES: Record<SceneKind, { bg1: string; bg2: string; ink: string; accent: string; tone: string }> = {
  lab: { bg1: '#e6f4f1', bg2: '#b6dbd4', ink: '#0b1620', accent: '#0d9488', tone: '#0f172a' },
  classroom: { bg1: '#f8fafc', bg2: '#e2e8f0', ink: '#0f172a', accent: '#2563eb', tone: '#1e293b' },
  library: { bg1: '#f5f0e8', bg2: '#e2d6c3', ink: '#1c1917', accent: '#b45309', tone: '#292524' },
  sky: { bg1: '#111827', bg2: '#312e81', ink: '#020617', accent: '#fbbf24', tone: '#ffffff' },
  home: { bg1: '#fff7ed', bg2: '#fed7aa', ink: '#1c1917', accent: '#ea580c', tone: '#431407' },
  board: { bg1: '#14532d', bg2: '#064e3b', ink: '#052e16', accent: '#fde047', tone: '#f8fafc' },
};

const MANGA_MOOD: Record<string, { sfxBn: string; sfxEn: string; color: string; speedLines: boolean; effect: 'bulb' | 'spark' | 'question' | 'focus' }> = {
  aha: { sfxBn: 'আহা!', sfxEn: 'AHA!', color: '#f59e0b', speedLines: true, effect: 'bulb' },
  happy: { sfxBn: 'দারুণ!', sfxEn: 'NICE!', color: '#10b981', speedLines: true, effect: 'spark' },
  curious: { sfxBn: 'হুম?', sfxEn: 'HMM?', color: '#38bdf8', speedLines: false, effect: 'question' },
  focused: { sfxBn: 'ঝকঝক', sfxEn: 'FOCUS!', color: '#a855f7', speedLines: true, effect: 'focus' },
};

const MangaSceneBackdrop: React.FC<{ kind: SceneKind; ink: string; accent: string; tone: string }> = ({ kind, ink, accent, tone }) => {
  if (kind === 'lab') {
    return (
      <g opacity="0.95">
        <line x1="168" y1="92" x2="352" y2="92" stroke={ink} strokeWidth="2.5" />
        {/* Graduated cylinder */}
        <rect x="200" y="28" width="16" height="64" rx="2" fill="#ffffff" fillOpacity="0.8" stroke={ink} strokeWidth="2" />
        <rect x="202" y="56" width="12" height="34" fill={accent} fillOpacity="0.55" />
        {[36, 44, 52, 60, 68, 76].map((y) => (
          <line key={y} x1="202" y1={y} x2="208" y2={y} stroke={ink} strokeWidth="1" />
        ))}
        {/* Erlenmeyer flask with bubbling reaction */}
        <path d="M254 24 L250 48 L230 92 L288 92 L268 48 L264 24 Z" fill="#ffffff" fillOpacity="0.85" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M240 72 L278 72 L286 90 L232 90 Z" fill={accent} fillOpacity="0.72" />
        <circle cx="252" cy="64" r="3" fill="#ffffff" stroke={ink} strokeWidth="1" />
        <circle cx="264" cy="54" r="2.2" fill="#ffffff" stroke={ink} strokeWidth="1" />
        <path d="M256 18 Q264 10 258 4" stroke={ink} strokeWidth="1.4" fill="none" strokeDasharray="2 2" opacity="0.5" />
        {/* Beaker */}
        <rect x="302" y="48" width="34" height="44" rx="2" fill="#ffffff" fillOpacity="0.78" stroke={ink} strokeWidth="2.2" />
        <path d="M304 68 L334 68 L334 90 L304 90 Z" fill="#f43f5e" fillOpacity="0.55" />
        <rect x="176" y="92" width="174" height="16" fill={tone} fillOpacity="0.16" stroke={ink} strokeWidth="2" />
      </g>
    );
  }
  if (kind === 'board' || kind === 'classroom') {
    const isGreen = kind === 'board';
    return (
      <g>
        <rect x="166" y="14" width="180" height="86" rx="4" fill={isGreen ? '#0f3f24' : '#f8fafc'} stroke={ink} strokeWidth="3.2" />
        <rect x="172" y="20" width="168" height="74" fill="none" stroke={isGreen ? '#fde047' : accent} strokeWidth="1" opacity="0.45" />
        <text x="182" y="46" fontSize="15" fontWeight="900" fill={isGreen ? '#fde047' : ink} fontFamily="Georgia, serif" fontStyle="italic">
          F = m·a
        </text>
        <text x="182" y="68" fontSize="12" fontWeight="700" fill={isGreen ? '#f8fafc' : '#334155'} fontFamily="Georgia, serif">
          v² = u² + 2as
        </text>
        <path d="M266 78 Q290 26 326 60" stroke={isGreen ? '#38bdf8' : accent} strokeWidth="2.4" fill="none" strokeDasharray="4 2.5" />
        <circle cx="326" cy="60" r="3.6" fill={isGreen ? '#fde047' : accent} stroke={ink} strokeWidth="1.2" />
        {/* Manga window rays */}
        <polygon points="166,14 210,14 176,100 166,100" fill="#ffffff" opacity={isGreen ? '0.06' : '0.45'} />
      </g>
    );
  }
  if (kind === 'library') {
    return (
      <g>
        <rect x="190" y="10" width="156" height="96" fill="#e7e5e4" stroke={ink} strokeWidth="2.8" />
        {[22, 52, 82].map((y, row) => (
          <g key={row}>
            <line x1="190" y1={y + 20} x2="346" y2={y + 20} stroke={ink} strokeWidth="2.5" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => {
              const slant = b === 7 ? 'rotate(8)' : '';
              return (
                <rect
                  key={b}
                  x={198 + b * 15}
                  y={y + (b % 3)}
                  width="11"
                  height={20 - (b % 3)}
                  fill={b % 3 === 0 ? accent : b % 2 === 0 ? '#334155' : '#f5f5f4'}
                  stroke={ink}
                  strokeWidth="1.3"
                  transform={slant ? `${slant} translate(0, -14)` : undefined}
                />
              );
            })}
          </g>
        ))}
      </g>
    );
  }
  if (kind === 'sky') {
    return (
      <g>
        <circle cx="298" cy="40" r="22" fill="#fef08a" opacity="0.95" />
        <circle cx="291" cy="36" r="19" fill="#1e1b4b" />
        <ellipse cx="222" cy="64" rx="34" ry="8" fill="none" stroke="#a5b4fc" strokeWidth="2" transform="rotate(-14 222 64)" />
        <circle cx="222" cy="64" r="13" fill="#4f46e5" stroke="#e0e7ff" strokeWidth="1.6" />
        {[[178, 22], [234, 18], [332, 24], [254, 78], [322, 88], [188, 92], [274, 22]].map(([sx, sy], i) => (
          <path
            key={i}
            d={`M${sx} ${sy - 4} L${sx + 1} ${sy - 1} L${sx + 4} ${sy} L${sx + 1} ${sy + 1} L${sx} ${sy + 4} L${sx - 1} ${sy + 1} L${sx - 4} ${sy} L${sx - 1} ${sy - 1} Z`}
            fill="#ffffff"
            opacity={i % 2 ? 0.9 : 0.65}
          />
        ))}
      </g>
    );
  }
  return (
    <g>
      <rect x="196" y="14" width="142" height="68" fill="#ffffff" stroke={ink} strokeWidth="3" />
      <line x1="267" y1="14" x2="267" y2="82" stroke={ink} strokeWidth="2.4" />
      <line x1="196" y1="48" x2="338" y2="48" stroke={ink} strokeWidth="2.4" />
      <polygon points="196,14 252,14 220,82 196,82" fill={accent} opacity="0.16" />
      <rect x="180" y="92" width="168" height="16" fill="#d6d3d1" stroke={ink} strokeWidth="2.4" />
      {/* Stack of manga books */}
      <rect x="278" y="76" width="42" height="16" fill={accent} stroke={ink} strokeWidth="2" />
      <rect x="284" y="66" width="34" height="10" fill="#f8fafc" stroke={ink} strokeWidth="1.8" />
    </g>
  );
};

const MangaCharacter: React.FC<{ isSakib: boolean; mood: string; accent: string }> = ({ isSakib, mood, accent }) => {
  const skin = isSakib ? '#f8d5b8' : '#fce0cb';
  const skinShade = isSakib ? '#e0b08d' : '#eab999';
  const hair = isSakib ? '#111827' : '#1f1629';
  const outfit = isSakib ? '#1e293b' : '#ffffff';
  const trim = isSakib ? '#38bdf8' : '#e11d48';
  const ink = '#09090b';

  const mouth =
    mood === 'happy'
      ? 'M68 85 Q78 96 89 84 Z'
      : mood === 'aha'
      ? 'M72 86 Q79 92 85 85 Q78 82 72 86 Z'
      : mood === 'curious'
      ? 'M72 87 Q78 84 85 87'
      : 'M71 86 L85 85';

  return (
    <g>
      {/* Dynamic manga shoulders & uniform/hoodie */}
      <path d="M22 162 L40 116 C48 106 62 104 78 104 C94 104 108 106 116 116 L134 162 Z" fill={outfit} stroke={ink} strokeWidth="3.2" strokeLinejoin="round" />
      {/* Collar & shadow hatching */}
      <path d="M56 105 L78 134 L100 105" fill={trim} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M78 134 L78 160" stroke={ink} strokeWidth="2" />
      {/* Crosshatch shadow on torso */}
      <g stroke={ink} strokeWidth="1" opacity="0.22">
        <line x1="36" y1="138" x2="50" y2="152" />
        <line x1="42" y1="132" x2="56" y2="146" />
        <line x1="114" y1="132" x2="100" y2="146" />
        <line x1="120" y1="138" x2="106" y2="152" />
      </g>

      {/* Neck & anime chin cast shadow */}
      <rect x="69" y="92" width="18" height="19" fill={skin} stroke={ink} strokeWidth="2.4" />
      <path d="M69 94 Q78 104 87 94 L87 101 Q78 107 69 101 Z" fill={skinShade} />

      {/* Back hair volume for Riya */}
      {!isSakib && (
        <path d="M40 60 C34 86 38 118 50 132 L106 132 C118 118 122 86 116 60 Z" fill={hair} stroke={ink} strokeWidth="2.8" />
      )}

      {/* Manga face shape (sharper jawline) */}
      <path
        d="M50 56 C50 38 62 30 78 30 C94 30 106 38 106 56 L104 76 C100 90 88 99 78 101 C68 99 56 90 52 76 Z"
        fill={skin}
        stroke={ink}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Left cheek cel-shading */}
      <path d="M52 72 Q58 90 78 99 Q62 92 56 72 Z" fill={skinShade} opacity="0.65" />

      {/* Spiky stylized anime hair */}
      {isSakib ? (
        <g>
          <path
            d="M46 62 L40 44 L52 46 L54 24 L68 34 L76 18 L86 32 L102 24 L98 42 L114 40 L106 60 L98 48 L88 58 L78 44 L66 58 L56 48 Z"
            fill={hair}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Glossy anime hair highlight */}
          <path d="M56 38 Q78 30 98 38" stroke="#94a3b8" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.7" />
        </g>
      ) : (
        <g>
          <path
            d="M45 64 C43 32 62 20 78 20 C96 20 113 32 111 64 L102 48 L92 60 L82 44 L72 58 L60 44 L50 58 Z"
            fill={hair}
            stroke={ink}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M58 34 Q78 26 98 34" stroke="#f472b6" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.75" />
          {/* Hairpin */}
          <rect x="92" y="42" width="13" height="4.5" rx="2" fill={trim} stroke={ink} strokeWidth="1.4" transform="rotate(24 92 42)" />
        </g>
      )}

      {/* Manga blush lines */}
      <g stroke="#fb7185" strokeWidth="1.4" opacity="0.65">
        <line x1="57" y1="79" x2="60" y2="75" />
        <line x1="61" y1="79" x2="64" y2="75" />
        <line x1="92" y1="79" x2="95" y2="75" />
        <line x1="96" y1="79" x2="99" y2="75" />
      </g>

      {/* Expressive manga eyebrows */}
      <path d={mood === 'focused' ? 'M59 56 L72 60' : mood === 'curious' ? 'M59 56 L72 58' : 'M59 54 L72 56'} stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      <path d={mood === 'focused' ? 'M84 60 L97 56' : mood === 'curious' ? 'M84 53 L97 50' : 'M84 56 L97 54'} stroke={ink} strokeWidth="2.6" strokeLinecap="round" />

      {/* Detailed anime/manga eyes with iris gradient & specular highlights */}
      {[66, 90].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="68" rx="6.5" ry={mood === 'aha' ? 7 : 6} fill="#ffffff" stroke={ink} strokeWidth="1.8" />
          <path d={`M${cx - 7.5} 65 Q${cx} 59 ${cx + 7.5} 65`} stroke={ink} strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <ellipse cx={cx} cy="68.5" rx="3.8" ry="4.5" fill={isSakib ? '#0284c7' : '#be123c'} />
          <circle cx={cx} cy="68.5" r="2.1" fill={ink} />
          <circle cx={cx - 1.6} cy="66.2" r="1.7" fill="#ffffff" />
          <circle cx={cx + 1.5} cy="71" r="0.9" fill="#ffffff" />
        </g>
      ))}

      {/* Glasses for Sakib */}
      {isSakib && (
        <g stroke={ink} strokeWidth="2.1" fill="rgba(255,255,255,0.12)">
          <rect x="57" y="61" width="18" height="14" rx="2.5" />
          <rect x="81" y="61" width="18" height="14" rx="2.5" />
          <line x1="75" y1="67" x2="81" y2="67" />
        </g>
      )}

      {/* Subtle manga nose & mouth */}
      <path d="M78 75 L76 79" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
      <path d={mouth} stroke={ink} strokeWidth="2.5" fill={mood === 'happy' || mood === 'aha' ? '#fb7185' : 'none'} strokeLinecap="round" strokeLinejoin="round" />

      {/* Expressive hand / reaction prop */}
      {mood === 'aha' ? (
        <g>
          <path d="M112 122 Q132 94 126 68" stroke={skin} strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M112 122 Q132 94 126 68" stroke={ink} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.28" />
          <circle cx="126" cy="64" r="6" fill={skin} stroke={ink} strokeWidth="2" />
          {/* Idea burst */}
          <path d="M126 32 L126 22 M110 38 L102 30 M142 38 L150 30 M112 52 L103 52 M140 52 L149 52" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="126" cy="44" r="7" fill="#fde047" stroke={ink} strokeWidth="2" />
        </g>
      ) : mood === 'curious' ? (
        <g>
          <text x="122" y="48" fontSize="24" fontWeight="900" fill={accent} stroke={ink} strokeWidth="1.2">
            ?
          </text>
        </g>
      ) : null}
    </g>
  );
};

export const StudioComicArt: React.FC<{
  panel: StudioComicPanel;
  index: number;
  active?: boolean;
  lang: 'bn' | 'en';
}> = ({ panel, index, active = false, lang }) => {
  const isSakib = /সাকিব|sakib|host a|ভাই/i.test(panel.speaker || '');
  const mood = panel.mood || (index % 4 === 2 ? 'aha' : index % 4 === 3 ? 'happy' : 'curious');
  const kind = detectSceneKind(panel.scene || '', index);
  const pal = MANGA_PALETTES[kind];
  const moodInfo = MANGA_MOOD[mood] || MANGA_MOOD.curious;
  const halftoneId = `manga-ht-${index}-${kind}`;
  const gradId = `manga-bg-${index}-${kind}`;
  const isDark = kind === 'sky' || kind === 'board';

  return (
    <div
      className={`studio-comic-panel rounded-2xl overflow-hidden relative transition-transform duration-200 will-change-transform ${
        active ? 'ring-2 ring-[var(--accent)] scale-[1.01]' : ''
      }`}
      style={{ boxShadow: '0 8px 24px -10px rgba(0,0,0,0.35)' }}
    >
      <svg viewBox="0 0 360 162" className="w-full h-auto block" role="img" aria-label={panel.scene}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pal.bg1} />
            <stop offset="100%" stopColor={pal.bg2} />
          </linearGradient>
          <pattern id={halftoneId} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.1" fill={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.085)'} />
          </pattern>
        </defs>

        {/* Background + Ben-Day manga screentone */}
        <rect x="0" y="0" width="360" height="162" fill={`url(#${gradId})`} />
        <rect x="0" y="0" width="360" height="162" fill={`url(#${halftoneId})`} />

        {/* Dynamic radial manga speedlines */}
        {moodInfo.speedLines && (
          <g stroke={isDark ? '#fde047' : '#0f172a'} strokeWidth="1.5" opacity={isDark ? 0.28 : 0.22}>
            <line x1="0" y1="12" x2="62" y2="48" />
            <line x1="0" y1="44" x2="54" y2="62" />
            <line x1="0" y1="88" x2="48" y2="82" />
            <line x1="158" y1="8" x2="112" y2="46" />
            <line x1="168" y1="42" x2="120" y2="60" />
            <line x1="360" y1="18" x2="296" y2="54" />
            <line x1="360" y1="74" x2="306" y2="84" />
          </g>
        )}

        {/* Subject-aware manga background */}
        <MangaSceneBackdrop kind={kind} ink={pal.ink} accent={pal.accent} tone={pal.tone} />

        {/* High-contrast floor strip */}
        <rect x="0" y="136" width="360" height="26" fill={isDark ? '#020617' : '#e2e8f0'} opacity="0.88" />
        <line x1="0" y1="136" x2="360" y2="136" stroke="#09090b" strokeWidth="2.8" />

        {/* Manga character */}
        <MangaCharacter isSakib={isSakib} mood={mood} accent={moodInfo.color} />

        {/* Panel number tag */}
        <g>
          <polygon points="10,10 46,10 42,32 10,32" fill="#09090b" />
          <polygon points="8,8 44,8 40,30 8,30" fill="#fde047" stroke="#09090b" strokeWidth="2.2" />
          <text x="25" y="23" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#09090b">
            #{panel.panelNumber || index + 1}
          </text>
        </g>

        {/* Action SFX Burst Sticker */}
        <g transform="translate(274, 114) rotate(-4)">
          <rect x="2" y="2" width="74" height="28" rx="4" fill="#09090b" />
          <rect x="0" y="0" width="74" height="28" rx="4" fill={moodInfo.color} stroke="#09090b" strokeWidth="2.4" />
          <text x="37" y="18.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#09090b">
            {lang === 'bn' ? moodInfo.sfxBn : moodInfo.sfxEn}
          </text>
        </g>

        {/* Manga Speaker Plate */}
        <g transform="translate(142, 118)">
          <rect x="2" y="2" width="124" height="26" fill="#09090b" />
          <rect x="0" y="0" width="124" height="26" fill="#ffffff" stroke="#09090b" strokeWidth="2.2" />
          <text x="62" y="17.5" textAnchor="middle" fontSize="11.5" fontWeight="900" fill="#09090b">
            {(panel.speaker || (lang === 'bn' ? 'রিয়া' : 'Riya')).slice(0, 18)}
          </text>
        </g>

        {/* Heavy Manga Ink Outer Border */}
        <rect x="2.5" y="2.5" width="355" height="157" rx="10" fill="none" stroke="#09090b" strokeWidth="5" />
      </svg>
    </div>
  );
};

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.replace(/\$+/g, '').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

export function exportComicStripPng(title: string, panels: StudioComicPanel[], lang: 'bn' | 'en'): void {
  const cols = 2;
  const rows = Math.max(1, Math.ceil(panels.length / cols));
  const cardW = 540;
  const cardH = 320;
  const pad = 32;
  const headerH = 104;

  const canvas = document.createElement('canvas');
  canvas.width = pad * 2 + cols * cardW + (cols - 1) * 24;
  canvas.height = headerH + rows * cardH + (rows - 1) * 24 + pad;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Manga Screentone dots
  ctx.fillStyle = 'rgba(15,23,42,0.06)';
  for (let gx = 8; gx < canvas.width; gx += 16) {
    for (let gy = 8; gy < canvas.height; gy += 16) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Title banner
  ctx.fillStyle = '#09090b';
  ctx.fillRect(pad + 4, 24, canvas.width - pad * 2, 66);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(pad, 20, canvas.width - pad * 2, 66);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 4;
  ctx.strokeRect(pad, 20, canvas.width - pad * 2, 66);
  ctx.fillStyle = '#09090b';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title.slice(0, 48), pad + 22, 62);

  panels.forEach((panel, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cardW + 24);
    const y = headerH + row * (cardH + 24);

    // Manga ink shadow & heavy frame
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x + 7, y + 7, cardW, cardH);
    ctx.fillStyle = i % 2 === 0 ? '#f1f5f9' : '#fef3c7';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 5;
    ctx.strokeRect(x, y, cardW, cardH);

    // Panel header plate
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x + 14, y + 14, 210, 32);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`#${panel.panelNumber || i + 1} · ${(panel.speaker || '').slice(0, 14)}`, x + 24, y + 36);

    // Dialogue bubble
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 16, y + 60, cardW - 32, 160);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 16, y + 60, cardW - 32, 160);

    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 20px sans-serif';
    const dLines = wrapCanvasText(ctx, `“${panel.dialogue}”`, cardW - 64);
    dLines.forEach((ln, li) => {
      ctx.fillText(ln, x + 32, y + 98 + li * 30);
    });

    // Lesson box
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x + 16, y + 236, cardW - 32, 68);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 16px sans-serif';
    const lLines = wrapCanvasText(
      ctx,
      `${lang === 'bn' ? 'মূল কথা: ' : 'Key: '}${panel.lessonPoint || panel.scene || ''}`,
      cardW - 60
    ).slice(0, 2);
    lLines.forEach((ln, li) => {
      ctx.fillText(ln, x + 28, y + 266 + li * 24);
    });
  });

  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `bongo-manga-${Date.now()}.png`;
  a.click();
}
