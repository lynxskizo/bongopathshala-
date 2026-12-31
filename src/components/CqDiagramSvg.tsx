import React, { useId } from 'react';
import type { CqDiagram, CqDiagramElement } from '../services/api';

const SAFE_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_POINTS_RE = /^[0-9.,\s-]+$/;
const SAFE_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;

function safeColor(color?: string, fallback = '#0f172a'): string {
  if (color && SAFE_HEX_RE.test(color.trim())) return color.trim();
  return fallback;
}

function isNeutralInk(hex: string): boolean {
  const lower = hex.toLowerCase();
  return lower === '#0f172a' || lower === '#111827' || lower === '#1e293b' || lower === '#000' || lower === '#000000';
}

function clamp(val: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function getMarkerKey(hex: string): string {
  return hex.replace('#', '').toLowerCase();
}

interface CqDiagramSvgProps {
  diagram: CqDiagram;
  className?: string;
}

export const CqDiagramSvg: React.FC<CqDiagramSvgProps> = ({ diagram, className = '' }) => {
  const markerId = useId().replace(/:/g, '');
  const elements: CqDiagramElement[] = Array.isArray(diagram?.elements) ? diagram.elements : [];

  if (elements.length === 0) return null;

  // Collect every arrow stroke color so each colored arrow gets a matching arrowhead marker
  const arrowColors = Array.from(
    new Set(
      elements
        .filter((el) => el.type === 'arrow')
        .map((el) => safeColor(el.color, '#0284c7'))
    )
  );

  // Track placed label coordinates lightly to nudge exact-spot collisions apart
  const placedLabels: { x: number; y: number }[] = [];
  const decollide = (cx: number, cy: number): { x: number; y: number } => {
    let x = cx;
    let y = cy;
    for (let attempt = 0; attempt < 4; attempt++) {
      const hit = placedLabels.find((p) => Math.abs(p.x - x) < 42 && Math.abs(p.y - y) < 13);
      if (!hit) break;
      y = y > 90 ? Math.max(14, y - 15) : Math.min(168, y + 15);
    }
    placedLabels.push({ x, y });
    return { x, y };
  };

  const haloStyle: React.CSSProperties = {
    fontFamily: "'Noto Sans Bengali', system-ui, sans-serif",
    paintOrder: 'stroke',
    strokeWidth: 4,
    strokeLinejoin: 'round',
  };

  return (
    <figure
      className={`my-3 rounded-2xl border border-slate-300/80 dark:border-slate-600/70 bg-white dark:bg-slate-900/95 p-3 sm:p-4 flex flex-col items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 360 180"
        className="w-full max-w-[420px] h-auto select-none text-slate-900 dark:text-slate-100"
        role="img"
        aria-label={diagram.caption || 'CQ Diagram'}
      >
        <defs>
          <pattern id={`grid-${markerId}`} width="18" height="18" patternUnits="userSpaceOnUse">
            <path
              d="M 18 0 L 0 0 0 18"
              fill="none"
              stroke="#94a3b8"
              strokeOpacity="0.14"
              strokeWidth="0.6"
            />
          </pattern>
          {arrowColors.map((hex) => (
            <marker
              key={hex}
              id={`arrow-${markerId}-${getMarkerKey(hex)}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={hex} />
            </marker>
          ))}
        </defs>

        <rect x="0" y="0" width="360" height="180" rx="8" fill={`url(#grid-${markerId})`} />

        {elements.map((el, idx) => {
          const rawColor = safeColor(el.color, '#0f172a');
          const neutral = !el.color || isNeutralInk(rawColor);
          const stroke = neutral ? 'currentColor' : rawColor;
          const sw = clamp(el.strokeWidth, 1, 4.5, 2);
          const dash = el.dashed ? '5 4' : undefined;
          const key = `${el.type}-${idx}`;

          if (el.type === 'line') {
            const x1 = clamp(el.x, 0, 360, 0);
            const y1 = clamp(el.y, 0, 180, 0);
            const x2 = clamp(el.x2, 0, 360, x1);
            const y2 = clamp(el.y2, 0, 180, y1);
            return (
              <line
                key={key}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeDasharray={dash}
              />
            );
          }

          if (el.type === 'arrow') {
            const x1 = clamp(el.x, 0, 360, 0);
            const y1 = clamp(el.y, 0, 180, 0);
            const x2 = clamp(el.x2, 0, 360, x1);
            const y2 = clamp(el.y2, 0, 180, y1);
            const arrowHex = safeColor(el.color, '#0284c7');

            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.max(1, Math.hypot(dx, dy));
            // Perpendicular unit normal for crisp non-overlapping label placement
            let nx = -dy / len;
            let ny = dx / len;
            if (ny > 0.3) {
              nx = -nx;
              ny = -ny;
            }
            const defaultAnchor: 'start' | 'middle' | 'end' =
              Math.abs(dx) < 18 ? 'start' : 'middle';
            const rawLx =
              el.labelX !== undefined
                ? clamp(el.labelX, 14, 346, (x1 + x2) / 2)
                : clamp((x1 + x2) / 2 + (Math.abs(dx) < 18 ? 10 : nx * 13), 18, 340, 180);
            const rawLy =
              el.labelY !== undefined
                ? clamp(el.labelY, 14, 168, (y1 + y2) / 2)
                : clamp((y1 + y2) / 2 + (Math.abs(dx) < 18 ? 4 : ny * 13), 14, 166, 90);
            const pos = el.label ? decollide(rawLx, rawLy) : { x: rawLx, y: rawLy };

            return (
              <g key={key}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={arrowHex}
                  strokeWidth={sw + 0.1}
                  strokeLinecap="round"
                  strokeDasharray={dash}
                  markerEnd={`url(#arrow-${markerId}-${getMarkerKey(arrowHex)})`}
                />
                {el.label ? (
                  <text
                    x={pos.x}
                    y={pos.y}
                    textAnchor={el.anchor || defaultAnchor}
                    fontSize="10.5"
                    fontWeight="700"
                    fill={arrowHex}
                    className="stroke-white dark:stroke-slate-900"
                    style={haloStyle}
                  >
                    {el.label}
                  </text>
                ) : null}
              </g>
            );
          }

          if (el.type === 'rect') {
            const x = clamp(el.x, 0, 355, 20);
            const y = clamp(el.y, 0, 175, 20);
            const w = clamp(el.w, 2, 360 - x, 40);
            const h = clamp(el.h, 2, 180 - y, 30);
            const customFill = el.fill === 'none' ? 'none' : el.fill && SAFE_HEX_RE.test(el.fill) ? el.fill : undefined;
            return (
              <g key={key}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="3"
                  fill={customFill || (neutral ? '#64748b' : rawColor)}
                  fillOpacity={customFill === 'none' ? 0 : customFill ? 0.16 : 0.1}
                  stroke={stroke}
                  strokeWidth={sw}
                  strokeDasharray={dash}
                />
                {el.label ? (
                  <text
                    x={clamp(el.labelX, 12, 348, x + w / 2)}
                    y={clamp(el.labelY, 12, 170, y + h / 2 + 4)}
                    textAnchor={el.anchor || 'middle'}
                    fontSize="10.5"
                    fontWeight="700"
                    fill="currentColor"
                    className="stroke-white dark:stroke-slate-900"
                    style={haloStyle}
                  >
                    {el.label}
                  </text>
                ) : null}
              </g>
            );
          }

          if (el.type === 'circle') {
            const cx = clamp(el.x, 2, 358, 180);
            const cy = clamp(el.y, 2, 178, 90);
            const r = clamp(el.r, 2, 85, 16);
            const customFill = el.fill === 'none' ? 'none' : el.fill && SAFE_HEX_RE.test(el.fill) ? el.fill : undefined;
            return (
              <g key={key}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={customFill || (neutral ? '#64748b' : rawColor)}
                  fillOpacity={customFill === 'none' ? 0 : customFill ? 0.16 : 0.1}
                  stroke={stroke}
                  strokeWidth={sw}
                  strokeDasharray={dash}
                />
                {el.label ? (
                  <text
                    x={clamp(el.labelX, 12, 348, cx)}
                    y={clamp(el.labelY, 12, 170, cy + 4)}
                    textAnchor={el.anchor || 'middle'}
                    fontSize="10.5"
                    fontWeight="700"
                    fill="currentColor"
                    className="stroke-white dark:stroke-slate-900"
                    style={haloStyle}
                  >
                    {el.label}
                  </text>
                ) : null}
              </g>
            );
          }

          if (el.type === 'polygon') {
            if (!el.points || !SAFE_POINTS_RE.test(el.points.trim())) return null;
            const customFill = el.fill === 'none' ? 'none' : el.fill && SAFE_HEX_RE.test(el.fill) ? el.fill : undefined;
            return (
              <polygon
                key={key}
                points={el.points.trim()}
                fill={customFill || (neutral ? '#64748b' : rawColor)}
                fillOpacity={customFill === 'none' ? 0 : customFill ? 0.16 : 0.09}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
                strokeDasharray={dash}
              />
            );
          }

          if (el.type === 'polyline') {
            if (!el.points || !SAFE_POINTS_RE.test(el.points.trim())) return null;
            return (
              <polyline
                key={key}
                points={el.points.trim()}
                fill="none"
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={dash}
              />
            );
          }

          if (el.type === 'path') {
            if (!el.d || !SAFE_PATH_RE.test(el.d.trim())) return null;
            const hasFill = Boolean(el.fill && el.fill !== 'none' && SAFE_HEX_RE.test(el.fill));
            return (
              <path
                key={key}
                d={el.d.trim()}
                fill={hasFill ? el.fill : 'none'}
                fillOpacity={hasFill ? 0.14 : undefined}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={dash}
              />
            );
          }

          if (el.type === 'text' && el.label) {
            const x = clamp(el.x, 10, 350, 180);
            const y = clamp(el.y, 13, 172, 90);
            const pos = decollide(x, y);
            return (
              <text
                key={key}
                x={pos.x}
                y={pos.y}
                textAnchor={el.anchor || 'middle'}
                fontSize="11"
                fontWeight="700"
                fill={neutral ? 'currentColor' : rawColor}
                className="stroke-white dark:stroke-slate-900"
                style={haloStyle}
              >
                {el.label}
              </text>
            );
          }

          return null;
        })}
      </svg>

      {diagram.caption ? (
        <figcaption
          className="mt-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 text-center"
          style={{ fontFamily: "'Noto Sans Bengali', system-ui, sans-serif" }}
        >
          {diagram.caption}
        </figcaption>
      ) : null}
    </figure>
  );
};
