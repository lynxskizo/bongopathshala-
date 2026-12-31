import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  checkSinglePracticeAnswer,
  evaluateExamSubmission,
  getPublicExams,
  getPublicExamWithQuestions,
  getPublicQuestions,
} from '../data/examBank.ts';

const router = Router();

router.get('/questions', (req: Request, res: Response) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject : undefined;
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined;
  const questionType = typeof req.query.questionType === 'string' ? req.query.questionType : undefined;
  const year = typeof req.query.year === 'string' ? req.query.year : undefined;
  const board = typeof req.query.board === 'string' ? req.query.board : undefined;
  const paperType = typeof req.query.paperType === 'string' ? req.query.paperType : undefined;
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
  res.json({ questions: getPublicQuestions({ subject, difficulty, questionType, year, board, paperType, q }) });
});

const checkAnswerSchema = z.object({
  selectedOptionId: z.string().max(16).optional(),
});

router.post('/questions/:questionId/check', (req: Request, res: Response) => {
  const parsed = checkAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid option payload.' });
    return;
  }
  const result = checkSinglePracticeAnswer(req.params.questionId, parsed.data.selectedOptionId);
  if (!result) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  res.json(result);
});

router.get('/exams', (req: Request, res: Response) => {
  const year = typeof req.query.year === 'string' ? req.query.year : undefined;
  const board = typeof req.query.board === 'string' ? req.query.board : undefined;
  const paperType = typeof req.query.paperType === 'string' ? req.query.paperType : undefined;
  res.json({ exams: getPublicExams({ year, board, paperType }) });
});

router.get('/exams/:examId', (req: Request, res: Response) => {
  const payload = getPublicExamWithQuestions(req.params.examId);
  if (!payload) {
    res.status(404).json({ error: 'Exam not found.' });
    return;
  }
  res.json(payload);
});

const submitExamSchema = z.object({
  answers: z.record(z.string(), z.string().max(32)),
  timeTakenSeconds: z.number().min(0).max(18000).default(0),
});

router.post('/exams/:examId/submit', (req: Request, res: Response) => {
  const parsed = submitExamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam submission payload.' });
    return;
  }
  const evaluation = evaluateExamSubmission(
    req.params.examId,
    parsed.data.answers,
    parsed.data.timeTakenSeconds
  );
  if (!evaluation) {
    res.status(404).json({ error: 'Exam not found.' });
    return;
  }
  res.json(evaluation);
});

export default router;
