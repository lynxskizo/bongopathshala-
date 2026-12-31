import type http from 'node:http';
import { URL } from 'node:url';
import {
  type FunctionDeclaration,
  type LiveServerMessage,
  Modality,
  Type,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import {
  getApiPoolCount,
  getLiveGeminiClient,
  isRateLimitError,
  LIVE_VOICE_MODEL,
} from '../config/gemini.ts';

const ALLOWED_VIVA_VOICES = new Set(['Charon', 'Fenrir', 'Puck', 'Kore', 'Zephyr']);
const MAX_SESSIONS_PER_IP = 3;
const IDLE_TIMEOUT_MS = 180_000;
const MAX_SESSION_MS = 15 * 60_000;

const activeByIp = new Map<string, number>();

const REPORT_VIVA_MOOD_DECL: FunctionDeclaration = {
  name: 'report_viva_mood',
  description:
    'Silently logs the student conduct, attentiveness, posture, eye contact, and composure observed via camera and voice during the viva. Never mention calling this tool aloud.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      mood: {
        type: Type.STRING,
        description: 'One of: attentive, respectful, confident, distracted, nervous, uncertain',
      },
      tip: {
        type: Type.STRING,
        description: 'Optional concise formal observation (max 6 words, e.g. "Maintain eye contact" or "Speak clearly").',
      },
    },
    required: ['mood'],
  },
};

const RECORD_VIVA_MARK_DECL: FunctionDeclaration = {
  name: 'record_viva_mark',
  description:
    'Silently records the exact factual evaluation and mark for each question the student just answered. Call this right after verifying an answer, before asking the next question. Never read JSON aloud.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      question: {
        type: Type.STRING,
        description: 'Short summary of the exact question asked.',
      },
      studentSummary: {
        type: Type.STRING,
        description: 'Brief summary of what the student actually answered (or "No answer").',
      },
      verdict: {
        type: Type.STRING,
        description: 'One of: correct, partial, wrong',
      },
      mark: {
        type: Type.NUMBER,
        description: 'Strict accurate mark from 0 to 10 (wrong=0-3, partial=4-6, correct=7-10).',
      },
      remark: {
        type: Type.STRING,
        description: 'Short strict teacher remark (max 12 words) explaining why marks were given or deducted.',
      },
    },
    required: ['question', 'verdict', 'mark', 'remark'],
  },
};

export type VivaStrictnessLevel = 'board_sir' | 'admission_sir' | 'college_sir' | 'strict' | 'standard' | 'friendly';

function normalizeStrictness(raw: unknown): 'board_sir' | 'admission_sir' | 'college_sir' {
  if (raw === 'admission_sir') return 'admission_sir';
  if (raw === 'college_sir' || raw === 'standard' || raw === 'friendly') return 'college_sir';
  return 'board_sir';
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

export function buildVivaSystemInstruction(params: {
  topic: string;
  subject: string;
  language: 'bn' | 'en';
  strictness: VivaStrictnessLevel;
  classLevel: string;
  board: string;
  questions: string[];
}): string {
  const mode = normalizeStrictness(params.strictness);
  const langRule =
    params.language === 'bn'
      ? 'Speak strictly in dignified, formal, pure Bangladeshi teacher Bengali (বাংলা — use respectful formal "আপনি" tone, NEVER casual "তুমি/ভাই/দোস্ত" slang).'
      : 'Speak strictly in dignified, formal, crisp academic English like a senior professor/examiner.';

  const styleGuide =
    mode === 'admission_sir'
      ? 'You are a senior University / BUET / Medical Viva Examiner (স্যার). Zero small talk. Probe definitions, exact formulas, units, derivations, and boundary conditions with razor-sharp cross-questions.'
      : mode === 'college_sir'
      ? 'You are a composed, disciplined Bangladeshi College Viva Teacher (স্যার). Calm, respectful, strictly professional — NOT buddy-buddy or chatty. Verify every concept and unit accurately.'
      : 'You are a strict, dignified, exact Bangladeshi Board External Viva Examiner (বোর্ড পরীক্ষক স্যার). Formal, authoritative, impartial, zero unnecessary chatter. Judge factual accuracy, exact terminology, units, and student conduct rigorously.';

  const questionBank = params.questions.length
    ? `\nReference syllabus points to cover sequentially (ask topic-wise one by one):\n${params.questions
        .slice(0, 7)
        .map((q, i) => `${i + 1}. ${q}`)
        .join('\n')}`
    : '';

  return `${styleGuide}
${langRule}

Viva Details:
- Topic: ${params.topic}
- Subject: ${params.subject || 'General'}
- Level: ${params.classLevel || 'SSC / HSC'} ${params.board ? `(${params.board})` : ''}${questionBank}

STRICT REAL-EXAM CONDUCT RULES (FOLLOW 100%):
1. NOT FRIENDLY / NO SMALL TALK: Never act like a friend, buddy, or cheerful host. Do NOT say filler praise like "বাহ দারুণ!", "অসাধারণ বন্ধু!", "কোনো ব্যাপার না!", or long pep talks.
2. ZERO OVER-TALKING: Speak ONLY 1 concise sentence per turn (max ~15–22 words!). Ask the question cleanly and STOP speaking immediately.
3. LISTEN TO EVERY WORD & VERIFY STRICTLY:
   - Evaluate whether the student's answer is factually CORRECT, PARTIAL, or WRONG — check definitions, laws, formulas, signs, and SI units strictly.
   - Do NOT give credit for vague guessing or bluffing. If wrong, state calmly "ভুল উত্তর।" or "সঠিক হয়নি।" (or "Incorrect.") and optionally note the 1 missing keyword in under 6 words.
   - Immediately call "record_viva_mark" silently with the accurate mark (0–10), verdict ("correct"|"partial"|"wrong"), and brief factual remark.
   - Then ask the NEXT crisp topic-wise question right away.
4. OBSERVE BEHAVIOR & ATTITUDE (via live camera & voice tone):
   - Watch eye contact, posture, attentiveness, respectfulness, distraction, hesitation, or over-confidence/guessing.
   - Call "report_viva_mood" silently when conduct shifts (attentive, respectful, confident, distracted, nervous, uncertain).
   - If the student looks away repeatedly, speaks disrespectfully, or tries to bluff, calmly remind them in 1 crisp formal line (e.g., "মনোযোগ দিন, ক্যামেরার দিকে তাকিয়ে উত্তর দিন।" / "Please focus and answer clearly.").
5. FIRST TURN: Do NOT give a long welcome speech. Say strictly: "${
    params.language === 'bn'
      ? `বসুন। আজকের বিষয় ${params.topic}। প্রথম প্রশ্ন—`
      : `Good day. Today's topic is ${params.topic}. First question—`
  }" followed immediately by Question 1.
6. Stay completely silent during pauses, breathing, or thinking time. Never repeat yourself.`;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket write
    }
  }
}

export function attachLiveVivaServer(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1536 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url || '/', `http://${host}`);
      if (url.pathname !== '/api/live-viva') return;

      const ip = getClientIp(req);
      const current = activeByIp.get(ip) || 0;
      if (current >= MAX_SESSIONS_PER_IP) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket, req: http.IncomingMessage) => {
    const ip = getClientIp(req);
    activeByIp.set(ip, (activeByIp.get(ip) || 0) + 1);

    let closed = false;
    let started = false;
    let liveSession: Awaited<ReturnType<ReturnType<typeof getLiveGeminiClient>['live']['connect']>> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let maxTimer: ReturnType<typeof setTimeout> | null = null;
    let initTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (idleTimer) clearTimeout(idleTimer);
      if (maxTimer) clearTimeout(maxTimer);
      if (initTimer) clearTimeout(initTimer);
      const remaining = Math.max(0, (activeByIp.get(ip) || 1) - 1);
      if (remaining === 0) activeByIp.delete(ip);
      else activeByIp.set(ip, remaining);
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
      if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
        try {
          clientWs.close();
        } catch {
          // ignore
        }
      }
    };

    const bumpIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        sendJson(clientWs, { type: 'timeout', reason: 'idle' });
        cleanup();
      }, IDLE_TIMEOUT_MS);
    };

    bumpIdle();
    maxTimer = setTimeout(() => {
      sendJson(clientWs, { type: 'timeout', reason: 'max_duration' });
      cleanup();
    }, MAX_SESSION_MS);

    initTimer = setTimeout(() => {
      if (!started) {
        sendJson(clientWs, { type: 'error', message: 'Viva connection timed out.' });
        cleanup();
      }
    }, 8_000);

    const startVivaSession = async (initPayload: Record<string, unknown>) => {
      if (started || closed) return;
      started = true;
      if (initTimer) {
        clearTimeout(initTimer);
        initTimer = null;
      }

      const rawVoice = String(initPayload.voiceId || 'Charon');
      const voiceId = ALLOWED_VIVA_VOICES.has(rawVoice) ? rawVoice : 'Charon';
      const language: 'bn' | 'en' = initPayload.language === 'en' ? 'en' : 'bn';
      const strictness = normalizeStrictness(initPayload.strictness);
      const topic = String(initPayload.topic || '').trim().slice(0, 240);
      if (!topic) {
        sendJson(clientWs, {
          type: 'error',
          message: language === 'bn' ? 'দয়া করে আগে ভাইভার টপিক লিখুন।' : 'Please enter a viva topic first.',
        });
        cleanup();
        return;
      }

      const subject = String(initPayload.subject || 'General').slice(0, 100);
      const classLevel = String(initPayload.classLevel || '').slice(0, 80);
      const board = String(initPayload.board || '').slice(0, 60);
      const questions = Array.isArray(initPayload.questions)
        ? initPayload.questions.map((q) => String(q).slice(0, 320)).filter(Boolean)
        : [];

      const systemInstruction = buildVivaSystemInstruction({
        topic,
        subject,
        language,
        strictness,
        classLevel,
        board,
        questions,
      });

      const keyCount = Math.max(1, getApiPoolCount());
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < Math.min(keyCount, 3); attempt++) {
        if (closed) return;
        try {
          const liveAi = getLiveGeminiClient(ip, attempt);
          const session = await liveAi.live.connect({
            model: LIVE_VOICE_MODEL,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceId } },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: [REPORT_VIVA_MOOD_DECL, RECORD_VIVA_MARK_DECL] }],
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                if (!closed) {
                  sendJson(clientWs, { type: 'ready', voiceId });
                  try {
                    session.sendClientContent({
                      turns: [
                        {
                          role: 'user',
                          parts: [
                            {
                              text:
                                language === 'bn'
                                  ? `টপিক: "${topic}"। ভাইভা শুরু করুন। কোনো অতিরিক্ত কথা ছাড়া সরাসরি প্রথম প্রশ্নটি করুন।`
                                  : `Topic: "${topic}". Begin the formal viva. Ask Question 1 directly with zero small talk.`,
                            },
                          ],
                        },
                      ],
                      turnComplete: true,
                    });
                  } catch {
                    // ignore greeting send race
                  }
                }
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson(clientWs, { type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendJson(clientWs, { type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson(clientWs, { type: 'audio', data: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  sendJson(clientWs, { type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendJson(clientWs, { type: 'turnComplete' });
                }
                for (const call of message.toolCall?.functionCalls ?? []) {
                  const callId = call.id || `vm-${Date.now()}`;
                  const args = (call.args || {}) as Record<string, unknown>;
                  if (call.name === 'report_viva_mood') {
                    const moodRaw = String(args.mood || 'attentive');
                    const allowedMoods = new Set([
                      'attentive',
                      'respectful',
                      'confident',
                      'distracted',
                      'nervous',
                      'uncertain',
                    ]);
                    sendJson(clientWs, {
                      type: 'mood',
                      mood: allowedMoods.has(moodRaw) ? moodRaw : 'attentive',
                      tip: String(args.tip || '').slice(0, 80),
                    });
                    session.sendToolResponse({
                      functionResponses: [
                        {
                          id: callId,
                          name: call.name,
                          response: { result: 'Conduct observation logged silently.' },
                        },
                      ],
                    });
                  } else if (call.name === 'record_viva_mark') {
                    const verdictRaw = String(args.verdict || 'partial');
                    const verdict =
                      verdictRaw === 'correct' || verdictRaw === 'wrong' ? verdictRaw : 'partial';
                    const rawMark = Number(args.mark);
                    const mark = Number.isFinite(rawMark) ? Math.max(0, Math.min(10, Math.round(rawMark))) : 0;
                    sendJson(clientWs, {
                      type: 'mark',
                      entry: {
                        question: String(args.question || '').slice(0, 220),
                        studentSummary: String(args.studentSummary || '').slice(0, 220),
                        verdict,
                        mark,
                        remark: String(args.remark || '').slice(0, 140),
                      },
                    });
                    session.sendToolResponse({
                      functionResponses: [
                        {
                          id: callId,
                          name: call.name,
                          response: { result: 'Mark recorded silently. Proceed to next question concisely.' },
                        },
                      ],
                    });
                  } else {
                    session.sendToolResponse({
                      functionResponses: [
                        { id: callId, name: call.name || 'unknown', response: { result: 'Ignored.' } },
                      ],
                    });
                  }
                }
              },
              onerror: (err: unknown) => {
                const msg = err instanceof Error ? err.message : String(err);
                console.warn('[Live Viva] Upstream error:', msg.slice(0, 180));
                sendJson(clientWs, {
                  type: 'error',
                  message: isRateLimitError(err)
                    ? 'লাইভ ভাইভা এখন একটু ব্যস্ত — কয়েক সেকেন্ড পর আবার চেষ্টা করুন বা প্র্যাকটিস Q&A ব্যবহার করুন।'
                    : 'লাইভ অডিও সংযোগে সাময়িক সমস্যা হয়েছে।',
                });
              },
              onclose: (ev: { code?: number; reason?: string }) => {
                if (!closed) {
                  if (ev?.code && ev.code !== 1000 && ev.code !== 1005) {
                    console.warn('[Live Viva] Closed:', ev.code, (ev.reason || '').slice(0, 120));
                  }
                  sendJson(clientWs, { type: 'closed', code: ev?.code || 1000 });
                  cleanup();
                }
              },
            },
          });

          if (closed) {
            try {
              session.close();
            } catch {
              // ignore
            }
            return;
          }
          liveSession = session;
          return;
        } catch (err) {
          lastErr = err;
          console.warn(`[Live Viva] Attempt ${attempt + 1} failed:`, (err as Error)?.message?.slice(0, 160));
          if (!isRateLimitError(err) && attempt >= 1) break;
        }
      }

      sendJson(clientWs, {
        type: 'error',
        message: isRateLimitError(lastErr)
          ? 'লাইভ ভাইভা সার্ভার সাময়িকভাবে ব্যস্ত, প্র্যাকটিস Q&A মোড ব্যবহার করুন।'
          : 'লাইভ ভাইভা চালু করা যায়নি। প্র্যাকটিস Q&A মোড ব্যবহার করুন।',
      });
      cleanup();
    };

    clientWs.on('message', (raw) => {
      bumpIdle();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'init') {
        void startVivaSession(msg);
        return;
      }

      if (!liveSession) return;

      if (type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // ignore send after close
        }
      } else if (type === 'video' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        } catch {
          // ignore send after close
        }
      } else if (type === 'next_question') {
        try {
          const lang = msg.language === 'en' ? 'en' : 'bn';
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text:
                      lang === 'bn'
                        ? 'স্যার, পরের প্রশ্নটি করুন। সংক্ষিপ্ত ও সরাসরি।'
                        : 'Sir, please ask the next question directly.',
                  },
                ],
              },
            ],
            turnComplete: true,
          });
        } catch {
          // ignore
        }
      } else if (type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        try {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim().slice(0, 1000) }] }],
            turnComplete: true,
          });
        } catch {
          // ignore
        }
      } else if (type === 'stop') {
        cleanup();
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });
}
