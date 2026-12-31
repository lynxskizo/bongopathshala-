// Converts markdown and LaTeX math expressions into clean, natural spoken text
// so TTS never reads out raw backslashes, braces, or markdown punctuation.

export type VoiceLangCode = 'bn-BD' | 'en-US' | 'hi-IN' | 'ar-SA' | 'ur-PK' | 'ja-JP' | 'es-ES' | 'fr-FR';

const GREEK_WORDS_BN: Record<string, string> = {
  alpha: 'আলফা',
  beta: 'বিটা',
  gamma: 'গামা',
  delta: 'ডেল্টা',
  Delta: 'ডেল্টা',
  theta: 'থিটা',
  lambda: 'ল্যাম্বডা',
  mu: 'মিউ',
  pi: 'পাই',
  sigma: 'সিগমা',
  Sigma: 'সামেশন',
  omega: 'ওমেগা',
  Omega: 'ওহম',
  phi: 'ফাই',
  psi: 'সাই',
  rho: 'রো',
  tau: 'টাউ',
  epsilon: 'এপসাইলন',
  eta: 'ইটা',
};

const GREEK_WORDS_EN: Record<string, string> = {
  alpha: 'alpha',
  beta: 'beta',
  gamma: 'gamma',
  delta: 'delta',
  Delta: 'delta',
  theta: 'theta',
  lambda: 'lambda',
  mu: 'mu',
  pi: 'pi',
  sigma: 'sigma',
  Sigma: 'sum of',
  omega: 'omega',
  Omega: 'ohm',
  phi: 'phi',
  psi: 'psi',
  rho: 'rho',
  tau: 'tau',
  epsilon: 'epsilon',
  eta: 'eta',
};

export function detectLanguageCode(text: string, fallback: VoiceLangCode = 'bn-BD'): VoiceLangCode {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-BD';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar-SA';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) return 'ja-JP';
  if (/[a-zA-Z]{2,}/.test(text)) return 'en-US';
  return fallback;
}

const CHEM_ELEMENT_SPOKEN: Record<string, string> = {
  H: 'H',
  He: 'helium',
  Li: 'lithium',
  Be: 'beryllium',
  B: 'boron',
  C: 'C',
  N: 'N',
  O: 'O',
  F: 'F',
  Ne: 'neon',
  Na: 'N a',
  Mg: 'M g',
  Al: 'A L',
  Si: 'silicon',
  P: 'P',
  S: 'S',
  Cl: 'C L',
  Ar: 'argon',
  K: 'K',
  Ca: 'C a',
  Fe: 'F e',
  Cu: 'C u',
  Zn: 'Z n',
  Br: 'B r',
  Ag: 'A g',
  I: 'I',
  Ba: 'B a',
  Au: 'A u',
  Hg: 'H g',
  Pb: 'P b',
};

function expandChemicalFormula(formula: string, isBangla: boolean): string {
  // Replace braces/subscripts around parentheses first, e.g. Ca(OH)_2 -> Ca (OH) 2
  let f = formula.replace(/_\{?(\d+)\}?/g, ' $1');
  // Tokenize element symbols + digits + parens + charges
  const parts: string[] = [];
  const tokenRe = /([A-Z][a-z]?)|(\d+)|(\([^)]+\))|(\^\{?[0-9]*[+-]\}?)/g;
  let m: RegExpExecArray | null;
  let lastIdx = 0;
  while ((m = tokenRe.exec(f)) !== null) {
    lastIdx = tokenRe.lastIndex;
    if (m[1]) {
      parts.push(CHEM_ELEMENT_SPOKEN[m[1]] || m[1]);
    } else if (m[2]) {
      parts.push(m[2]);
    } else if (m[3]) {
      parts.push(expandChemicalFormula(m[3].slice(1, -1), isBangla));
    } else if (m[4]) {
      const inner = m[4].replace(/[\^{}]/g, '');
      const sign = inner.endsWith('+') ? (isBangla ? 'প্লাস' : 'plus') : isBangla ? 'মাইনাস' : 'minus';
      const num = inner.replace(/[+-]/g, '');
      parts.push(num ? `${num} ${sign}` : sign);
    }
  }
  if (parts.length === 0 || lastIdx === 0) return formula;
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function normalizeChemistryTokens(raw: string, isBangla: boolean): string {
  let s = raw;

  // Reaction arrows & heat/conditions
  s = s.replace(/\\rightleftharpoons|⇌|⇄/g, isBangla ? ' উভমুখী বিক্রিয়ায় তৈরি করে ' : ' reversible reaction yields ');
  s = s.replace(/\\xrightarrow\s*\{([^}]*)\}/g, (_, cond) =>
    isBangla ? ` ${cond} উপস্থিতিতে তৈরি করে ` : ` with ${cond} yields `
  );
  s = s.replace(/\\rightarrow|\\longrightarrow|->|→|⟶/g, isBangla ? ' বিক্রিয়া করে তৈরি করে ' : ' yields ');

  // Physical states in chemical equations
  s = s
    .replace(/\(\s*aq\s*\)/gi, isBangla ? ' অ্যাকুয়াস ' : ' aqueous ')
    .replace(/\(\s*g\s*\)/gi, isBangla ? ' গ্যাস ' : ' gas ')
    .replace(/\(\s*s\s*\)/gi, isBangla ? ' সলিড ' : ' solid ')
    .replace(/\(\s*l\s*\)/gi, isBangla ? ' লিকুইড ' : ' liquid ');

  // LaTeX chemical ions with charges like Fe^{3+}, SO_4^{2-}, NH_4^+, CO_3^{2-}, H^+, OH^-
  s = s.replace(
    /(?<![A-Za-z])((?:[A-Z][a-z]?(?:_\{?\d+\}?|\d+)?|\([A-Za-z0-9_]+\)(?:_\{?\d+\}?|\d+)?)+)\^\{?([0-9]*[+-])\}?/g,
    (_, base: string, charge: string) => {
      const sign = charge.endsWith('+') ? (isBangla ? 'প্লাস' : 'plus') : isBangla ? 'মাইনাস' : 'minus';
      const mag = charge.replace(/[+-]/g, '');
      const ionWord = isBangla ? 'আয়ন' : 'ion';
      return ` ${expandChemicalFormula(base, isBangla)} ${mag ? `${mag} ` : ''}${sign} ${ionWord} `.replace(/\s+/g, ' ');
    }
  );

  // Chemical formulas containing element+subscript/digit pairs (e.g. 6CO_2, H_2O, C_6H_{12}O_6, H2SO4, Ca(OH)2, O2)
  s = s.replace(
    /(?<![A-Za-z0-9])(\d*)((?:[A-Z][a-z]?(?:_\{?\d+\}?|\d*)?|\([A-Z][A-Za-z0-9_]*\)(?:_\{?\d+\}?|\d*)?)+)(?![a-z])/g,
    (full, coeff: string, formula: string) => {
      if (!/[0-9]/.test(formula)) return full;
      const capCount = (formula.match(/[A-Z]/g) || []).length;
      const isDiatomicOrAllotrope = /^(?:H_?\{?2\}?|O_?\{?[23]\}?|N_?\{?2\}?|F_?\{?2\}?|Cl_?\{?2\}?|Br_?\{?2\}?|I_?\{?2\}?|P_?\{?4\}?|S_?\{?8\}?)$/.test(
        formula
      );
      if (capCount < 2 && !isDiatomicOrAllotrope) return full;
      const expanded = expandChemicalFormula(formula, isBangla);
      return coeff ? `${coeff} ${expanded}` : expanded;
    }
  );

  // Common 2-element/3-element formulas without digits (e.g., NaOH, NaCl, KOH, HCl, HBr, CaO, MgO, ZnO, CuO)
  const noDigitChem: Record<string, string> = {
    NaOH: 'N a O H',
    NaCl: 'N a C L',
    KOH: 'K O H',
    HCl: 'H C L',
    HBr: 'H B r',
    HI: 'H I',
    HF: 'H F',
    CaO: 'C a O',
    MgO: 'M g O',
    ZnO: 'Z n O',
    CuO: 'C u O',
    AgCl: 'A g C L',
    KBr: 'K B r',
    CO: 'C O',
    NO: 'N O',
  };
  s = s.replace(/\b(NaOH|NaCl|KOH|HCl|HBr|HI|HF|CaO|MgO|ZnO|CuO|AgCl|KBr|CO|NO)\b(?!_|\d)/g, (m) => noDigitChem[m] || m);

  return s;
}

function normalizeUnitsForSpeech(raw: string, isBangla: boolean): string {
  return raw
    .replace(/\bm\s*\/\s*s\^?\{?-?2\}?|ms\^\{-2\}|ms⁻²/g, isBangla ? ' মিটার পার সেকেন্ড স্কয়ার ' : ' meters per second squared ')
    .replace(/\bm\s*\/\s*s\b|ms\^\{-1\}|ms⁻¹/g, isBangla ? ' মিটার পার সেকেন্ড ' : ' meters per second ')
    .replace(/\bkm\s*\/\s*h\b/g, isBangla ? ' কিলোমিটার পার ঘণ্টা ' : ' kilometers per hour ')
    .replace(/\bkJ\s*\/\s*mol\b|kJ\s*mol\^\{-1\}/g, isBangla ? ' কিলোজুল পার মোল ' : ' kilojoules per mole ')
    .replace(/\bJ\s*\/\s*mol\b|J\s*mol\^\{-1\}/g, isBangla ? ' জুল পার মোল ' : ' joules per mole ')
    .replace(/\bg\s*\/\s*mol\b|g\s*mol\^\{-1\}/g, isBangla ? ' গ্রাম পার মোল ' : ' grams per mole ')
    .replace(/\bmol\s*\/\s*L\b|mol\s*L\^\{-1\}/g, isBangla ? ' মোল পার লিটার ' : ' moles per liter ')
    .replace(/\\text\s*\{\s*\\AA\s*\}|\\mathrm\s*\{\s*\\AA\s*\}|\\AA\b|Å/g, isBangla ? ' অ্যাংস্ট্রম ' : ' angstrom ')
    .replace(/°C|\^\\circ\s*C/g, isBangla ? ' ডিগ্রি সেলসিয়াস ' : ' degrees Celsius ')
    .replace(/°F|\^\\circ\s*F/g, isBangla ? ' ডিগ্রি ফারেনহাইট ' : ' degrees Fahrenheit ')
    .replace(/\bpH\b/g, 'P H');
}

export function normalizeLatexForSpeech(raw: string, isBangla: boolean): string {
  const greek = isBangla ? GREEK_WORDS_BN : GREEK_WORDS_EN;
  const overWord = isBangla ? ' ভাগ ' : ' over ';
  const sqrtWord = isBangla ? 'বর্গমূল ' : 'square root of ';
  const powerWord = isBangla ? ' ঘাত ' : ' to the power of ';
  const squaredWord = isBangla ? ' স্কয়ার' : ' squared';
  const cubedWord = isBangla ? ' কিউব' : ' cubed';
  const timesWord = isBangla ? ' গুণ ' : ' times ';
  const plusWord = isBangla ? ' প্লাস ' : ' plus ';
  const plusMinusWord = isBangla ? ' প্লাস মাইনাস ' : ' plus or minus ';
  const eqWord = isBangla ? ' সমান ' : ' equals ';

  let s = normalizeUnitsForSpeech(raw, isBangla);

  // Unwrap \text{...} / \mathrm{...} / \mathbf{...} FIRST so \text{CO}_2 becomes CO_2 before chemistry tokenization
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|left|right)\s*\{([^{}]*)\}/g, '$1');
  }
  s = s.replace(/\\(?:left|right|quad|qquad)\b|\\,/g, ' ');

  s = normalizeChemistryTokens(s, isBangla);

  // Handle \frac{a}{b} (iteratively for nested fractions)
  for (let i = 0; i < 4; i++) {
    s = s.replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ` $1${overWord}$2 `);
  }
  // Roots
  s = s.replace(/\\sqrt\[(\d+)\]\s*\{([^{}]*)\}/g, isBangla ? '$1 তম মূল $2' : '$1th root of $2');
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, ` ${sqrtWord}$1 `);

  // Vectors & decorators
  s = s.replace(/\\vec\s*\{([^{}]*)\}/g, isBangla ? ' ভেক্টর $1 ' : ' vector $1 ');
  s = s.replace(/\\hat\s*\{([^{}]*)\}/g, isBangla ? ' $1 ক্যাপ ' : ' $1 hat ');
  s = s.replace(/\\bar\s*\{([^{}]*)\}/g, isBangla ? ' $1 বার ' : ' $1 bar ');

  // Calculus & algebra tokens
  s = s.replace(/\\int(?:\s*_\{([^{}]*)\}\s*\^\{([^{}]*)\})?/g, (_, a, b) =>
    a && b ? (isBangla ? `ইন্টিগ্রাল ${a} থেকে ${b} ` : `integral from ${a} to ${b} `) : isBangla ? 'ইন্টিগ্রাল ' : 'integral '
  );
  s = s.replace(/\\lim(?:_\{([^{}]*)\})?/g, (_, a) =>
    a ? (isBangla ? `লিমিট ${a} ` : `limit as ${a} `) : isBangla ? 'লিমিট ' : 'limit '
  );
  s = s.replace(/\\infty/g, isBangla ? ' অসীম ' : ' infinity ');
  s = s.replace(/\\sum/g, isBangla ? ' সামেশন ' : ' sum ');
  s = s.replace(/\\propto/g, isBangla ? ' সমানুপাতিক ' : ' proportional to ');
  s = s.replace(/\\(?:cdot|times)/g, timesWord);
  s = s.replace(/\\div/g, overWord);
  s = s.replace(/\\pm/g, plusMinusWord);
  s = s.replace(/\\(?:neq|ne)/g, isBangla ? ' অসমান ' : ' not equal to ');
  s = s.replace(/\\(?:approx|simeq)/g, isBangla ? ' প্রায় সমান ' : ' approximately ');
  s = s.replace(/\\(?:leq|le)/g, isBangla ? ' এর ছোট বা সমান ' : ' less than or equal to ');
  s = s.replace(/\\(?:geq|ge)/g, isBangla ? ' এর বড় বা সমান ' : ' greater than or equal to ');
  s = s.replace(/\\(?:Rightarrow|implies)/g, isBangla ? ' অতএব ' : ' implies ');
  s = s.replace(/\\(?:rightarrow|to)/g, isBangla ? ' থেকে ' : ' to ');
  s = s.replace(/\\therefore/g, isBangla ? ' অতএব ' : ' therefore ');
  s = s.replace(/\\because/g, isBangla ? ' যেহেতু ' : ' because ');
  s = s.replace(/\\degree|\^\\circ|°/g, isBangla ? ' ডিগ্রি' : ' degrees');
  s = s.replace(/\\sin/g, 'sine ').replace(/\\cos/g, 'cosine ').replace(/\\tan/g, 'tan ');
  s = s.replace(/\\log/g, 'log ').replace(/\\ln/g, 'natural log ');

  // Greek letters
  s = s.replace(/\\([A-Za-z]+)/g, (_, cmd: string) => {
    if (greek[cmd]) return ` ${greek[cmd]} `;
    return ` ${cmd} `;
  });

  // Powers & subscripts
  s = s.replace(/\^\{2\}|\^2(?![0-9])|²/g, squaredWord);
  s = s.replace(/\^\{3\}|\^3(?![0-9])|³/g, cubedWord);
  s = s.replace(/\^\{(-\d+)\}/g, isBangla ? ' ইনভার্স $1' : ' to the power $1');
  s = s.replace(/\^\{([^{}]+)\}/g, `${powerWord}$1`);
  s = s.replace(/\^([A-Za-z0-9]+)/g, `${powerWord}$1`);
  s = s.replace(/_\{([^{}]+)\}/g, ' $1');
  s = s.replace(/_([A-Za-z0-9]+)/g, ' $1');

  // Unicode & ASCII math operators inside formulas
  s = s
    .replace(/×/g, timesWord)
    .replace(/÷/g, overWord)
    .replace(/±/g, plusMinusWord)
    .replace(/√/g, sqrtWord)
    .replace(/π/g, isBangla ? ' পাই ' : ' pi ')
    .replace(/≠/g, isBangla ? ' অসমান ' : ' not equal to ')
    .replace(/≈/g, isBangla ? ' প্রায় ' : ' approximately ')
    .replace(/≤/g, isBangla ? ' এর ছোট বা সমান ' : ' less than or equal to ')
    .replace(/≥/g, isBangla ? ' এর বড় বা সমান ' : ' greater than or equal to ')
    .replace(/∝/g, isBangla ? ' সমানুপাতিক ' : ' proportional to ')
    .replace(/→|⇒/g, isBangla ? ' থেকে ' : ' gives ')
    .replace(/∞/g, isBangla ? ' অসীম ' : ' infinity ')
    .replace(/\+/g, plusWord)
    .replace(/=/g, eqWord);

  return s.replace(/[{}]/g, ' ');
}

export function formatTextForSpeech(input: string, preferredLang: 'bn' | 'en' | 'auto' = 'auto'): string {
  if (!input) return '';
  const detected = detectLanguageCode(input, preferredLang === 'en' ? 'en-US' : 'bn-BD');
  const isBangla = preferredLang === 'bn' || (preferredLang === 'auto' && detected === 'bn-BD');

  let text = input;

  // Replace fenced code blocks with a concise spoken phrase
  text = text.replace(/```[\s\S]*?```/g, isBangla ? ' (কোড উদাহরণ পর্দায় দেখুন) ' : ' (see code example on screen) ');

  // Normalize display & inline LaTeX math (including chemistry inside $...$)
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => ` ${normalizeLatexForSpeech(expr, isBangla)} `);
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr: string) => ` ${normalizeLatexForSpeech(expr, isBangla)} `);
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr: string) => ` ${normalizeLatexForSpeech(expr, isBangla)} `);
  text = text.replace(/\$([^$\n]{1,500})\$/g, (_, expr: string) => ` ${normalizeLatexForSpeech(expr, isBangla)} `);

  // Normalize plain-text units, chemistry formulas & algebraic equations even outside $...$
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  text = normalizeUnitsForSpeech(text, isBangla);
  text = normalizeChemistryTokens(text, isBangla);
  text = text
    .replace(/([A-Za-z0-9)])\s+\*\s+([A-Za-z0-9(])/g, isBangla ? '$1 গুণ $2' : '$1 times $2')
    .replace(/([A-Za-z0-9)])\s+=\s+([A-Za-z0-9(])/g, isBangla ? '$1 সমান $2' : '$1 equals $2')
    .replace(/([A-Za-z0-9)])\s+\+\s+([A-Za-z0-9(])/g, isBangla ? '$1 প্লাস $2' : '$1 plus $2');

  // Strip stray markdown formatting while preserving natural pauses
  text = text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\|\s*/gm, '')
    .replace(/\|/g, ', ')
    .replace(/[-]{3,}/g, ' ')
    .replace(/[*_~`#>\\]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Also normalize standalone unicode math even outside $...$
  if (/[×÷±√π≠≈≤≥∞²³°∝→⇌]/.test(text)) {
    text = normalizeLatexForSpeech(text, isBangla).replace(/\s+/g, ' ').trim();
  }

  return text;
}

export function splitSpokenWords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

// Normalizes LaTeX commands that KaTeX rejects in math mode so formulas never render as red errors.
export function sanitizeLatexForKatex(latex: string): string {
  if (!latex) return '';
  return latex
    .replace(/\\text\s*\{\s*\\AA\s*\}/g, '\\text{Å}')
    .replace(/\\mathrm\s*\{\s*\\AA\s*\}/g, '\\mathrm{Å}')
    .replace(/\\AA(?![A-Za-z])/g, '\\text{Å}')
    .replace(/\\degree(?![A-Za-z])/g, '^\\circ')
    .replace(/\\angstrom(?![A-Za-z])/gi, '\\text{Å}')
    .replace(/\\dfrac\b/g, '\\frac')
    .replace(/\\tfrac\b/g, '\\frac')
    .trim();
}

// Auto-repairs common unclosed/misaligned math delimiters line-by-line so an unmatched $$
// can NEVER swallow subsequent Bengali prose, headings, or tables into one giant error block.
export function repairMathDelimiters(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/\r\n/g, '\n');

  // Convert \[ ... \] and \( ... \) to standard $$...$$ and $...$
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner: string) => {
    const clean = sanitizeLatexForKatex(inner);
    return clean.includes('\n') ? `\n$$\n${clean}\n$$\n` : `\n$$${clean}$$\n`;
  });
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, inner: string) => `$${sanitizeLatexForKatex(inner)}$`);

  // Normalize unsupported KaTeX commands globally inside lines that contain math symbols
  text = text
    .replace(/\\text\s*\{\s*\\AA\s*\}/g, '\\text{Å}')
    .replace(/\\mathrm\s*\{\s*\\AA\s*\}/g, '\\mathrm{Å}')
    .replace(/\\AA(?![A-Za-z])/g, '\\text{Å}');

  const rawLines = text.split('\n');
  const out: string[] = [];
  let inCodeFence = false;
  let inDisplayMath = false;

  const isStructuralBreak = (line: string) => {
    const t = line.trim();
    return (
      /^#{1,6}\s+/.test(t) ||
      /^([-*_]){3,}\s*$/.test(t) ||
      /^```/.test(t) ||
      /^\s*[-*•]\s+/.test(line) ||
      /^\s*(?:\d+|[০-৯]+)[.)]\s+/.test(line) ||
      /^>\s/.test(t)
    );
  };

  const looksLikeProse = (s: string) => {
    // Long Bengali text outside \text{...} or markdown headings/dividers indicates prose, not pure math
    const stripped = s.replace(/\\text\{[^{}]*\}/g, '').replace(/\\mathrm\{[^{}]*\}/g, '');
    return /#{2,4}\s|\s---\s|\*\*/.test(stripped) || /[\u0980-\u09FF]{3,}(?:\s+[\u0980-\u09FF]{2,}){2,}/.test(stripped);
  };

  for (const line of rawLines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (inDisplayMath) {
        out.push('$$');
        inDisplayMath = false;
      }
      inCodeFence = !inCodeFence;
      out.push(line);
      continue;
    }

    if (inCodeFence) {
      out.push(line);
      continue;
    }

    // If we were inside an unclosed multi-line $$ block and suddenly hit a heading/rule/prose/blank+heading, close it first!
    if (inDisplayMath) {
      if (isStructuralBreak(line) || (looksLikeProse(trimmed) && !trimmed.includes('$$'))) {
        out.push('$$');
        inDisplayMath = false;
        // Fall through to process this line normally
      } else {
        const closeIdx = trimmed.indexOf('$$');
        if (closeIdx >= 0) {
          const mathPart = trimmed.slice(0, closeIdx).trim();
          const afterPart = trimmed.slice(closeIdx + 2).trim();
          if (mathPart) out.push(mathPart);
          out.push('$$');
          inDisplayMath = false;
          if (afterPart) out.push(afterPart);
        } else {
          out.push(line);
        }
        continue;
      }
    }

    // Handle single line containing $$ delimiters safely
    if (trimmed.includes('$$')) {
      // Exact standalone $$ toggle
      if (trimmed === '$$') {
        inDisplayMath = true;
        out.push('$$');
        continue;
      }

      // Line contains complete $$...$$ pair(s) — possibly with prose before/after (e.g. "$$r_n=...$$ *(যেখানে...)* --- ### ...")
      const pairCount = (trimmed.match(/\$\$/g) || []).length;
      if (pairCount >= 2 && pairCount % 2 === 0) {
        // Isolate each $$...$$ block on its own single line so trailing prose never leaks inside math
        const split = trimmed.replace(/\$\$([^$]+?)\$\$/g, (_, inner: string) => `\n$$${sanitizeLatexForKatex(inner)}$$\n`);
        for (const seg of split.split('\n')) {
          if (seg.trim()) out.push(seg.trim());
        }
        continue;
      }

      // Odd number of $$ on ONE line:
      // Case A: Starts with $$ followed by math + prose (missing closing $$)
      if (trimmed.startsWith('$$') && !trimmed.slice(2).includes('$$')) {
        const body = trimmed.slice(2).trim();
        if (looksLikeProse(body)) {
          // Probably stray opening $$ before mixed prose — strip stray $$
          out.push(body);
        } else {
          inDisplayMath = true;
          out.push('$$');
          if (body) out.push(body);
        }
        continue;
      }

      // Case B: Formula WITHOUT opening $$, ending or splitting with a stray closing $$ (exact screenshot bug!)
      // e.g. "r_n = 0.529 \times \frac{n^2}{Z} \text{ \AA}$$ *(যেখানে $Z$ = পারমাণবিক সংখ্যা)*"
      const idx = trimmed.indexOf('$$');
      const before = trimmed.slice(0, idx).trim();
      const after = trimmed.slice(idx + 2).trim();
      const beforeLooksLatex = /\\[A-Za-z]+|\^|_|\{|\}/.test(before) && !looksLikeProse(before);
      if (before && beforeLooksLatex) {
        out.push(`$$${sanitizeLatexForKatex(before)}$$`);
        if (after) out.push(after);
        continue;
      }
      // Fallback: strip stray $$ so it cannot corrupt the rest of the document
      out.push(`${before} ${after}`.replace(/\s+/g, ' ').trim());
      continue;
    }

    out.push(line);
  }

  if (inDisplayMath) {
    out.push('$$');
  }

  return out.join('\n');
}
