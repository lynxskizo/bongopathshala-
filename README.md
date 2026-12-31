# বঙ্গ পাঠশালা — Bongo Pathshala

**শিখি, বুঝি, এগিয়ে যাই।** — A full-stack Bangladesh AI education platform and installable Progressive Web App (PWA).

## Core Architecture

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + KaTeX + Recharts + Vite PWA
- **Backend**: Node.js + Express + TypeScript (`server.ts`) with rate limiting and Helmet headers
- **Database & Auth**: Firebase Authentication + Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`, `storage.rules`)
- **AI Engine**: Server-side `@google/genai` Interactions API (`server/routes/ai.ts`) with per-user daily quotas and sample study-guide RAG grounding

## Key Features

- 3 color themes (`Black & White`, `Orange & White`, `Green & Red`) × Light/Dark modes = **6 theme combinations**
- Instant Bengali (`Hind Siliguri`, default) and English (`Times New Roman`) language switching
- Firebase Authentication (Google Sign-In ready; Email/Password requires enabling in Firebase Console)
- Dynamic onboarding (Education Level → Class → Group → Subjects)
- Courses & structured KaTeX lesson reader (sample lessons clearly marked)
- AI Learning Studio: Subject Chat Tutor, Image Question Solver, PDF Tutor, Summary Generator, Quiz Generator, Flashcard Generator
- Question Bank & Examination Engine with **server-side protected answer keys**
- Study Planner with AI plan generator and focus timer
- Private Notes (CRUD, pin, search, Markdown export)
- SM-2 Spaced Repetition Flashcards
- Digital Library (official NCTB/DSHE portals + sample guides)
- Real-data Analytics & Achievements
- Moderated Community (posts, comments, reporting; no unrestricted private DMs)
- Verified Teacher Portal & protected `/admin` control panel with audit logs

## Environment Variables (`.env.example`)

- `GEMINI_API_KEY`: Server-side Gemini API key (configured via Settings → Secrets)
- `APP_URL`: Runtime host URL
- `PORT`: Server port (default `3000`)

## Firebase Setup Checklist

1. Enable **Google Sign-In** (already configured via provisioning).
2. Optional: Enable **Email/Password** provider in Firebase Console → Authentication → Sign-in method.
3. Optional: Enable **Firebase Storage** in Firebase Console if profile picture uploads are needed, and deploy `storage.rules`.
4. Review and harden `firestore.rules` before broad public deployment.

## Install as an App on Android (PWA)

1. Open the deployed Bongo Pathshala URL in **Google Chrome** on Android.
2. Tap **অ্যাপ ইনস্টল করুন / Install App** inside the sidebar/settings menu, **or** tap Chrome's `⋮` menu → **Install app / Add to Home screen**.
3. Launch from your home screen in standalone mode. Cached app shell and saved items remain accessible offline; live AI and server-graded exams require internet.
