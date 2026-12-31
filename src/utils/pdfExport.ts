/**
 * Safe, Bengali- & math-friendly Study PDF / Printable Document exporter.
 * Uses a hidden print iframe (works inside sandboxed iframes without window.open)
 * and falls back to downloading a clean self-contained print-ready HTML file.
 */

export function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escaped: string): string {
  return escaped
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Bold
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    // Markdown links (only allow http/https)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
}

/**
 * Converts study markdown (headings, lists, tables, code fences, math hints, blockquotes)
 * into clean print-safe semantic HTML with Bengali-friendly typography.
 */
export function markdownToPrintableHtml(markdown: string): string {
  const src = String(markdown || '').replace(/\r\n/g, '\n');
  const lines = src.split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inUl = false;
  let inOl = false;
  let inTable = false;

  const closeLists = () => {
    if (inUl) { out.push('</ul>'); inUl = false; }
    if (inOl) { out.push('</ol>'); inOl = false; }
  };
  const closeTable = () => {
    if (inTable) { out.push('</tbody></table>'); inTable = false; }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      closeLists();
      closeTable();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
        codeBuf = [];
      }
      continue;
    }

    if (inCode) {
      codeBuf.push(rawLine);
      continue;
    }

    if (!trimmed) {
      closeLists();
      closeTable();
      continue;
    }

    // Markdown table row
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeLists();
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      const isSeparator = cells.every((c) => /^:?-{2,}:?$/.test(c));
      if (isSeparator) continue;
      if (!inTable) {
        const nextLine = (lines[i + 1] || '').trim();
        const nextIsSep = nextLine.startsWith('|') && /^\|[\s:|\-]+\|$/.test(nextLine);
        out.push('<table>');
        if (nextIsSep) {
          out.push(`<thead><tr>${cells.map((c) => `<th>${formatInlineMarkdown(escapeHtml(c))}</th>`).join('')}</tr></thead><tbody>`);
          inTable = true;
          continue;
        }
        out.push('<tbody>');
        inTable = true;
      }
      out.push(`<tr>${cells.map((c) => `<td>${formatInlineMarkdown(escapeHtml(c))}</td>`).join('')}</tr>`);
      continue;
    } else {
      closeTable();
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      closeLists();
      const level = headingMatch[1].length;
      out.push(`<h${level}>${formatInlineMarkdown(escapeHtml(headingMatch[2]))}</h${level}>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      closeLists();
      out.push('<hr />');
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      closeLists();
      out.push(`<blockquote>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^>\s?/, '')))}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      if (inOl) { out.push('</ol>'); inOl = false; }
      if (!inUl) { out.push('<ul>'); inUl = true; }
      out.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^[-*•]\s+/, '')))}</li>`);
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (!inOl) { out.push('<ol>'); inOl = true; }
      out.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.replace(/^\d+[.)]\s+/, '')))}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${formatInlineMarkdown(escapeHtml(rawLine))}</p>`);
  }

  if (inCode && codeBuf.length > 0) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  }
  closeLists();
  closeTable();
  return out.join('\n');
}

export function buildStudyPdfHtml(options: {
  title: string;
  subtitle?: string;
  content: string;
  footerLabel?: string;
}): string {
  const safeTitle = escapeHtml(options.title || 'Bongo Pathshala Study Note');
  const safeSubtitle = options.subtitle ? escapeHtml(options.subtitle) : '';
  const safeFooter = escapeHtml(options.footerLabel || 'বঙ্গ পাঠশালা — Bongo Pathshala');
  const dateStr = escapeHtml(
    new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' }),
  );
  const bodyHtml = markdownToPrintableHtml(options.content);

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Hind Siliguri', 'Noto Sans Bengali', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11.5pt;
      line-height: 1.65;
      margin: 0;
      padding: 0;
      overflow-wrap: break-word;
      word-break: normal;
    }
    .doc-header {
      border-bottom: 2px solid #2563eb;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .brand {
      font-size: 9pt;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #2563eb;
      margin-bottom: 4px;
    }
    h1.doc-title {
      font-size: 19pt;
      font-weight: 700;
      margin: 0 0 4px 0;
      line-height: 1.25;
      color: #0f172a;
    }
    .doc-meta {
      font-size: 9.5pt;
      color: #475569;
    }
    h1, h2, h3, h4 {
      color: #0f172a;
      font-weight: 700;
      margin: 14px 0 6px;
      line-height: 1.3;
      page-break-after: avoid;
    }
    h1 { font-size: 15pt; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    h2 { font-size: 13pt; color: #1e3a8a; }
    h3 { font-size: 11.5pt; }
    p { margin: 6px 0; }
    ul, ol { margin: 6px 0 8px 20px; padding: 0; }
    li { margin: 3px 0; }
    blockquote {
      margin: 8px 0;
      padding: 8px 12px;
      border-left: 3px solid #2563eb;
      background: #f1f5f9;
      color: #1e293b;
      border-radius: 0 6px 6px 0;
    }
    pre {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 9.5pt;
      overflow-x: auto;
      white-space: pre-wrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      page-break-inside: avoid;
    }
    code {
      background: #eef2ff;
      color: #1e3a8a;
      padding: 1px 4px;
      border-radius: 4px;
      font-size: 9.5pt;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    pre code { background: transparent; padding: 0; color: #0f172a; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      font-size: 10pt;
      page-break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #eff6ff; font-weight: 700; color: #1e3a8a; }
    hr { border: none; border-top: 1px solid #cbd5e1; margin: 14px 0; }
    a { color: #2563eb; text-decoration: none; }
    .doc-footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      font-size: 8.5pt;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="brand">${safeFooter}</div>
    <h1 class="doc-title">${safeTitle}</h1>
    <div class="doc-meta">${safeSubtitle ? `${safeSubtitle} · ` : ''}${dateStr}</div>
  </div>
  <main class="doc-body">
    ${bodyHtml}
  </main>
  <div class="doc-footer">
    <span>${safeFooter}</span>
    <span>${dateStr}</span>
  </div>
</body>
</html>`;
}

/**
 * Triggers a clean print-to-PDF dialog using a hidden iframe (iframe-sandbox safe)
 * AND provides a downloadable HTML backup copy if print is unavailable.
 */
export function exportStudyPdf(options: {
  title: string;
  subtitle?: string;
  content: string;
  footerLabel?: string;
  downloadFallbackOnly?: boolean;
}): 'print' | 'download' {
  const html = buildStudyPdfHtml(options);
  const safeFile = (options.title || 'study-note')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'study-note';

  const triggerDownload = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeFile}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (options.downloadFallbackOnly) {
    triggerDownload();
    return 'download';
  }

  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      triggerDownload();
      return 'download';
    }

    doc.open();
    doc.write(html);
    doc.close();

    let printed = false;
    const doPrint = () => {
      if (printed) return;
      printed = true;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        triggerDownload();
      }
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 30000);
    };

    iframe.onload = () => setTimeout(doPrint, 280);
    setTimeout(doPrint, 900);
    return 'print';
  } catch {
    triggerDownload();
    return 'download';
  }
}
