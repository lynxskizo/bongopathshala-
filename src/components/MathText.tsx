import React, { useState } from 'react';
import katex from 'katex';
import { Check, Copy } from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { repairMathDelimiters, sanitizeLatexForKatex } from '../utils/speechFormatter';

interface FormulaBlockProps {
  latex: string;
  display?: boolean;
}

export const MathFormula: React.FC<FormulaBlockProps> = ({ latex, display = true }) => {
  const cleanLatex = React.useMemo(() => sanitizeLatexForKatex(latex), [latex]);
  const html = React.useMemo(() => {
    if (!cleanLatex) return '';
    try {
      return katex.renderToString(cleanLatex, {
        displayMode: display,
        throwOnError: true,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      return '';
    }
  }, [cleanLatex, display]);

  if (!html) {
    // Graceful readable fallback — NEVER show scary red KaTeX error walls
    const readable = cleanLatex
      .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\mathrm\s*\{([^{}]*)\}/g, '$1')
      .replace(/\\times/g, '×')
      .replace(/\\cdot/g, '·')
      .replace(/\\div/g, '÷')
      .replace(/\\pm/g, '±')
      .replace(/\\leq/g, '≤')
      .replace(/\\geq/g, '≥')
      .replace(/\\neq/g, '≠')
      .replace(/\\approx/g, '≈')
      .replace(/\\infty/g, '∞')
      .replace(/\\rightleftharpoons/g, '⇌')
      .replace(/\\xrightarrow\s*\{([^{}]*)\}/g, '—[$1]→')
      .replace(/\\rightarrow|\\to/g, '→')
      .replace(/\\Rightarrow|\\implies/g, '⇒')
      .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
    return display ? (
      <div className="font-mono-num text-[13px] sm:text-sm text-primary whitespace-pre-wrap break-words leading-relaxed">
        {readable}
      </div>
    ) : (
      <code className="ai-inline-code font-mono-num">{readable}</code>
    );
  }
  // Safe: katex.renderToString with trust: false generates strictly sanitized math markup
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
};

const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="ai-code-block rounded-2xl overflow-hidden my-1">
      <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 ai-code-header text-[11px]">
        <span className="font-mono-num uppercase tracking-wider text-muted font-semibold">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-primary cursor-pointer transition-colors"
          aria-label="Copy code"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[12.5px] sm:text-[13px] leading-relaxed font-mono-num text-primary m-0">
        <code>{code}</code>
      </pre>
    </div>
  );
};

interface FlowStep {
  id: string;
  label: string;
  edgeLabel?: string;
}

export function parseFlowchartSteps(raw: string): FlowStep[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(flowchart|graph)\s+/i.test(l) && !/^%%/.test(l));

  const labelMap = new Map<string, string>();
  const orderedIds: string[] = [];
  const edgeLabels = new Map<string, string>();

  const cleanLabel = (s: string) =>
    s
      .replace(/^["'`[{()]+/, '')
      .replace(/["'`\]})]+$/, '')
      .trim();

  const registerNode = (token: string): string => {
    const m = token.trim().match(/^([A-Za-z0-9_]+)\s*(?:(\[\[|\[|\(\(|\(|\{)([\s\S]*?)(\]\]|\]|\)\)|\)|\}))?$/);
    if (!m) {
      const cleaned = cleanLabel(token);
      if (!cleaned) return '';
      if (!labelMap.has(cleaned)) {
        labelMap.set(cleaned, cleaned);
        orderedIds.push(cleaned);
      }
      return cleaned;
    }
    const id = m[1];
    const lbl = m[3] ? cleanLabel(m[3]) : labelMap.get(id) || id;
    labelMap.set(id, lbl);
    if (!orderedIds.includes(id)) orderedIds.push(id);
    return id;
  };

  for (const line of lines) {
    // Support A[Start] -->|Yes| B[Next] or A -> B -> C or A ==> B
    const parts = line.split(/\s*(?:-->|==>|\|->|->|→)\s*/);
    if (parts.length < 2) {
      registerNode(line);
      continue;
    }
    for (let i = 0; i < parts.length; i++) {
      let part = parts[i].trim();
      let eLabel: string | undefined;
      const pipeMatch = part.match(/^\|([^|]+)\|\s*(.+)$/);
      if (pipeMatch) {
        eLabel = pipeMatch[1].trim();
        part = pipeMatch[2].trim();
      }
      const nodeId = registerNode(part);
      if (nodeId && eLabel) {
        edgeLabels.set(nodeId, eLabel);
      }
    }
  }

  return orderedIds.slice(0, 12).map((id) => ({
    id,
    label: labelMap.get(id) || id,
    edgeLabel: edgeLabels.get(id),
  }));
}

const FlowchartBlock: React.FC<{ raw: string }> = ({ raw }) => {
  const steps = React.useMemo(() => parseFlowchartSteps(raw), [raw]);
  if (steps.length < 2) {
    return <CodeBlock language="flowchart" code={raw} />;
  }
  return (
    <div className="app-surface-alt rounded-2xl p-4 my-1.5 border app-border overflow-x-auto">
      <div className="flex flex-col items-center gap-1.5 min-w-[220px]">
        {steps.map((step, idx) => (
          <React.Fragment key={`${step.id}-${idx}`}>
            {idx > 0 && (
              <div className="flex flex-col items-center text-muted" aria-hidden="true">
                {step.edgeLabel && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full app-surface mb-0.5">
                    {step.edgeLabel}
                  </span>
                )}
                <div className="w-px h-3" style={{ background: 'var(--border-strong)' }} />
                <div
                  className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px]"
                  style={{ borderTopColor: 'var(--accent)' }}
                />
              </div>
            )}
            <div
              className="w-full max-w-md px-4 py-2.5 rounded-xl text-center text-xs sm:text-[13px] font-semibold text-primary app-surface border app-border shadow-sm"
              style={
                idx === 0 || idx === steps.length - 1
                  ? { borderColor: 'var(--accent)' }
                  : undefined
              }
            >
              {renderInline(step.label, `fc-${idx}`)}
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

interface ParsedChartSpec {
  type: 'bar' | 'line';
  title?: string;
  data: { name: string; value: number }[];
}

export function parseChartSpec(raw: string): ParsedChartSpec | null {
  try {
    const obj = JSON.parse(raw) as {
      type?: string;
      title?: string;
      data?: unknown[];
    };
    if (!obj || !Array.isArray(obj.data) || obj.data.length === 0) return null;
    const rows = obj.data
      .map((row) => {
        if (!row || typeof row !== 'object') return null;
        const r = row as Record<string, unknown>;
        const name = String(r.name ?? r.label ?? r.x ?? '').trim();
        const valNum = Number(r.value ?? r.y ?? r.count ?? NaN);
        if (!name || !Number.isFinite(valNum)) return null;
        return { name: name.slice(0, 28), value: valNum };
      })
      .filter((x): x is { name: string; value: number } => Boolean(x))
      .slice(0, 24);
    if (rows.length === 0) return null;
    return {
      type: obj.type === 'line' ? 'line' : 'bar',
      title: typeof obj.title === 'string' ? obj.title.slice(0, 80) : undefined,
      data: rows,
    };
  } catch {
    return null;
  }
}

const ChartBlock: React.FC<{ raw: string }> = ({ raw }) => {
  const spec = React.useMemo(() => parseChartSpec(raw), [raw]);
  if (!spec) return <CodeBlock language="chart" code={raw} />;
  return (
    <div className="app-surface-alt rounded-2xl p-4 my-1.5 border app-border space-y-2.5">
      {spec.title && (
        <p className="text-xs font-bold text-primary text-center">{spec.title}</p>
      )}
      <div className="w-full h-52 min-w-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === 'line' ? (
            <LineChart data={spec.data} margin={{ top: 8, right: 14, left: -14, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-glass-strong)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  color: 'var(--text-primary)',
                  fontSize: 12,
                }}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--accent)"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: 'var(--accent)' }}
              />
            </LineChart>
          ) : (
            <BarChart data={spec.data} margin={{ top: 8, right: 14, left: -14, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-glass-strong)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 12,
                  color: 'var(--text-primary)',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="value" fill="var(--accent)" radius={[8, 8, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Parses inline Markdown + LaTeX safely into React elements (zero raw HTML injection).
 * Supports: `code`, $$...$$, $...$, ***bold italic***, **bold**, __bold__, *italic*, _italic_, ~~strike~~, [link](url)
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(\$\$[^$\n]+\$\$|`[^`\n]+`|\$[^$\n]+\$|\[[^\]\n]+\]\([^)\s]+\)|\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|__[^_\n]+__|~~[^~\n]+~~|\*(?!\s)(?:[^*\n]*?[^\s*])\*|_(?!\s)(?:[^_\n]*?[^\s_])_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const k = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('$$') && token.endsWith('$$') && token.length > 4) {
      nodes.push(<MathFormula key={k} latex={token.slice(2, -2).trim()} display={false} />);
    } else if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code key={k} className="ai-inline-code font-mono-num">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$') && token.endsWith('$') && token.length > 2) {
      nodes.push(<MathFormula key={k} latex={token.slice(1, -1).trim()} display={false} />);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={k}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-dotted underline-offset-2 font-semibold hover:opacity-80"
            style={{ color: 'var(--accent)' }}
          >
            {renderInline(linkMatch[1], `${k}-lbl`)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      nodes.push(
        <strong key={k} className="font-extrabold italic ai-bold">
          {renderInline(token.slice(3, -3), `${k}-bi`)}
        </strong>
      );
    } else if (
      ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) &&
      token.length > 4
    ) {
      nodes.push(
        <strong key={k} className="font-bold ai-bold">
          {renderInline(token.slice(2, -2), `${k}-b`)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length > 4) {
      nodes.push(
        <del key={k} className="opacity-65 line-through">
          {renderInline(token.slice(2, -2), `${k}-s`)}
        </del>
      );
    } else if (
      ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) &&
      token.length > 2
    ) {
      nodes.push(
        <em key={k} className="italic ai-italic">
          {renderInline(token.slice(1, -1), `${k}-i`)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function isTableSeparatorLine(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

/**
 * Renders structured academic Markdown + LaTeX safely without raw HTML injection.
 * Supports: bold, italic, bold-italic, monospace inline & fenced code blocks,
 * strikethrough, headings, blockquotes, ordered/unordered lists, tables, horizontal rules, and KaTeX math.
 */
export const MathText: React.FC<{
  text: string;
  className?: string;
  compact?: boolean;
  inline?: boolean;
}> = ({ text, className = '', compact = false, inline = false }) => {
  const safeText = React.useMemo(() => repairMathDelimiters(text || ''), [text]);

  const inlineNodes = React.useMemo(() => {
    if (!inline) return null;
    return renderInline(safeText.replace(/\r?\n/g, ' ').trim(), 'in');
  }, [safeText, inline]);

  const elements = React.useMemo(() => {
    if (inline) return [];
    const out: React.ReactNode[] = [];
    const lines = safeText.replace(/\r\n/g, '\n').split('\n');
    let i = 0;
    let blockKey = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      // Skip blank lines
      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced code / flowchart / chart block ```lang ... ```
      if (trimmed.startsWith('```')) {
        const langTag = trimmed.slice(3).trim().toLowerCase();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++; // consume closing ```
        const body = codeLines.join('\n').trim();
        if (langTag === 'mermaid' || langTag === 'flowchart') {
          out.push(<FlowchartBlock key={`b-${blockKey++}`} raw={body} />);
        } else if (langTag === 'chart') {
          out.push(<ChartBlock key={`b-${blockKey++}`} raw={body} />);
        } else {
          out.push(<CodeBlock key={`b-${blockKey++}`} language={langTag} code={codeLines.join('\n')} />);
        }
        continue;
      }

      // Display math block $$ ... $$ (single or multi-line, with strict structural safety break)
      if (trimmed.startsWith('$$')) {
        const afterOpen = trimmed.slice(2);
        const closePos = afterOpen.indexOf('$$');
        if (closePos >= 0) {
          const mathExpr = afterOpen.slice(0, closePos).trim();
          const trailing = afterOpen.slice(closePos + 2).trim();
          if (mathExpr) {
            out.push(
              <div key={`b-${blockKey++}`} className="py-2.5 px-3.5 rounded-2xl app-surface-alt overflow-x-auto my-1">
                <MathFormula latex={mathExpr} display />
              </div>
            );
          }
          if (trailing) {
            const bk = `b-${blockKey++}`;
            out.push(
              <p key={bk} className="leading-relaxed">
                {renderInline(trailing, bk)}
              </p>
            );
          }
          i++;
          continue;
        }
        const mathLines: string[] = afterOpen.trim() ? [afterOpen] : [];
        i++;
        while (i < lines.length) {
          const lt = lines[i].trim();
          // Structural safety break: never swallow Markdown headings, rules, code fences, or lists
          if (
            lt.startsWith('```') ||
            /^#{1,4}\s+/.test(lt) ||
            /^([-*_]){3,}\s*$/.test(lt) ||
            /^\s*[-*•]\s+/.test(lines[i]) ||
            /^\s*(?:\d+|[০-৯]+)[.)]\s+/.test(lines[i])
          ) {
            break;
          }
          const endIdx = lt.indexOf('$$');
          if (endIdx >= 0) {
            const beforeClose = lt.slice(0, endIdx).trim();
            if (beforeClose) mathLines.push(beforeClose);
            const afterClose = lt.slice(endIdx + 2).trim();
            i++;
            const mathStr = mathLines.join('\n').trim();
            if (mathStr) {
              out.push(
                <div key={`b-${blockKey++}`} className="py-2.5 px-3.5 rounded-2xl app-surface-alt overflow-x-auto my-1">
                  <MathFormula latex={mathStr} display />
                </div>
              );
            }
            if (afterClose) {
              const bk = `b-${blockKey++}`;
              out.push(
                <p key={bk} className="leading-relaxed">
                  {renderInline(afterClose, bk)}
                </p>
              );
            }
            mathLines.length = 0;
            break;
          }
          mathLines.push(lines[i]);
          i++;
        }
        if (mathLines.length > 0) {
          out.push(
            <div key={`b-${blockKey++}`} className="py-2.5 px-3.5 rounded-2xl app-surface-alt overflow-x-auto my-1">
              <MathFormula latex={mathLines.join('\n').trim()} display />
            </div>
          );
        }
        continue;
      }

      // Horizontal rule
      if (/^([-*_]){3,}\s*$/.test(trimmed)) {
        out.push(<hr key={`b-${blockKey++}`} className="ai-hairline-t my-2 border-0" />);
        i++;
        continue;
      }

      // ATX Headings (# .. ####)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = headingMatch[2];
        const bk = `b-${blockKey++}`;
        const sizeClass =
          level === 1
            ? 'text-[17px] sm:text-lg font-extrabold text-primary pt-1'
            : level === 2
            ? 'text-[15.5px] sm:text-[16px] font-extrabold text-primary pt-1'
            : level === 3
            ? 'text-[14.5px] sm:text-[15px] font-bold text-primary pt-0.5'
            : 'text-[13.5px] sm:text-sm font-bold text-secondary';
        out.push(
          <div key={bk} className={`${sizeClass} leading-snug tracking-tight`}>
            {renderInline(content, bk)}
          </div>
        );
        i++;
        continue;
      }

      // Blockquote (> ...)
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        const bk = `b-${blockKey++}`;
        out.push(
          <blockquote key={bk} className="ai-blockquote rounded-r-xl px-3.5 py-2.5 text-[13px] sm:text-sm space-y-1">
            {quoteLines.map((ql, qi) => (
              <p key={qi} className="leading-relaxed">
                {renderInline(ql, `${bk}-q${qi}`)}
              </p>
            ))}
          </blockquote>
        );
        continue;
      }

      // Markdown Table
      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
        const headers = splitTableRow(trimmed);
        i += 2; // skip header & separator
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim().length > 0) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        const bk = `b-${blockKey++}`;
        out.push(
          <div key={bk} className="overflow-x-auto rounded-2xl border app-border my-1">
            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
              <thead className="app-surface-alt">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-2 font-bold text-primary ai-hairline-b whitespace-nowrap">
                      {renderInline(h, `${bk}-th${hi}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr key={ri} className={ri < rows.length - 1 ? 'ai-hairline-b' : ''}>
                    {headers.map((_, ci) => (
                      <td key={ci} className="px-3 py-2 text-secondary align-top">
                        {renderInline(row[ci] ?? '', `${bk}-r${ri}c${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Unordered list (- , * , • )
      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
          i++;
        }
        const bk = `b-${blockKey++}`;
        out.push(
          <ul key={bk} className="space-y-1.5 pl-4 sm:pl-5 list-disc marker:text-muted">
            {items.map((item, ii) => (
              <li key={ii} className="pl-0.5 leading-relaxed">
                {renderInline(item, `${bk}-li${ii}`)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered list (1. , 2. , or Bengali digits ১. )
      if (/^(?:\d+|[০-৯]+)[.)]\s+/.test(trimmed)) {
        const items: { marker: string; body: string }[] = [];
        while (i < lines.length && /^\s*(?:\d+|[০-৯]+)[.)]\s+/.test(lines[i])) {
          const m = lines[i].match(/^\s*((?:\d+|[০-৯]+)[.)])\s+(.*)$/);
          if (m) items.push({ marker: m[1], body: m[2] });
          i++;
        }
        const bk = `b-${blockKey++}`;
        out.push(
          <div key={bk} className="space-y-1.5">
            {items.map((item, ii) => (
              <div key={ii} className="flex items-start gap-2 leading-relaxed">
                <span className="font-mono-num font-bold text-primary shrink-0 min-w-[1.25rem]">
                  {item.marker}
                </span>
                <span className="min-w-0 flex-1">{renderInline(item.body, `${bk}-ol${ii}`)}</span>
              </div>
            ))}
          </div>
        );
        continue;
      }

      // Standard paragraph (collect contiguous non-structural lines)
      const paraLines: string[] = [];
      while (i < lines.length) {
        const l = lines[i];
        const lt = l.trim();
        if (
          !lt ||
          lt.startsWith('```') ||
          lt.startsWith('$$') ||
          lt.startsWith('>') ||
          /^#{1,4}\s+/.test(lt) ||
          /^([-*_]){3,}\s*$/.test(lt) ||
          /^\s*[-*•]\s+/.test(l) ||
          /^\s*(?:\d+|[০-৯]+)[.)]\s+/.test(l) ||
          (lt.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
        ) {
          break;
        }
        paraLines.push(l);
        i++;
      }

      const bk = `b-${blockKey++}`;
      out.push(
        <p key={bk} className="leading-relaxed">
          {paraLines.map((pl, pi) => (
            <React.Fragment key={pi}>
              {renderInline(pl, `${bk}-p${pi}`)}
              {pi < paraLines.length - 1 && <br />}
            </React.Fragment>
          ))}
        </p>
      );
    }

    return out;
  }, [safeText, inline]);

  if (inline) {
    return <span className={`ai-prose ${className}`}>{inlineNodes}</span>;
  }

  return (
    <div className={`ai-prose ${compact ? 'space-y-1.5 leading-snug' : 'space-y-2.5 leading-relaxed'} ${className}`}>
      {elements}
    </div>
  );
};
