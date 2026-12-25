# MPSC Prep Hub — Full-Stack (Node.js + Express + SQLite / MongoDB)

Complete **MPSC Rajyaseva & Combine Group B/C** exam preparation web app in a **warm light cream & espresso brown** theme with a full **REST API backend**, **JWT Authentication**, **dual database support** (zero-setup built-in SQLite on Node 22+ **and** MongoDB / Atlas via Mongoose), **cloud-synced progress**, **personal study notes**, **custom MCQs/flashcards**, **analytics**, and a **leaderboard**.

## Features Included
- **Zero-Setup Dual Database (`db/`)**:
  - `DB_DRIVER=auto` (default): connects to MongoDB if reachable; otherwise automatically falls back to Node 22's built-in `node:sqlite` database at `./data/mpsc_prep_hub.sqlite`.
  - Force either mode with `DB_DRIVER=sqlite` or `DB_DRIVER=mongodb`.
- **Authentication & Account Management (`/api/auth/*`)**:
  - Sign Up, Login, Logout, and Session check (`JWT` in HTTP-only cookie + Bearer token)
  - `bcryptjs` password hashing, `helmet` security headers, rate limiting
  - Profile editing (`name`, `targetExam`, `bio`), password change, and permanent account deletion
- **Full Content API (`/api/content/*`)**:
  - Auto-seeded from `data/seed-content.json` (`3` exam patterns, `5` syllabus sections / `46` topics, `12` Marathi chapters, `12` English chapters, `136` bilingual MCQs, `20` flashcards, `9` subjects)
  - Filterable syllabus, theory chapters, MCQs (subject/difficulty/exam/search/pagination), and flashcards
  - Authenticated users can **add, edit, and delete custom MCQs and flashcards**
- **Synced Study Progress & Analytics (`/api/progress/*`)**:
  - Syncs syllabus checks, chapter reads, MCQ history, bookmarks, mock results, streak, and language preference
  - Server-computed readiness & subject-wise accuracy summary (`/api/progress/summary`)
  - Live student leaderboard (`/api/progress/leaderboard`)
- **Personal Study Notes (`/api/notes/*`)**:
  - Per-user CRUD with subject tagging, custom tags, pinning, and search

---

## Project Structure
```text
mpsc-prep-hub-fullstack/
├── server.js            # Express app & DB startup
├── package.json         # Dependencies & scripts (start, dev, seed)
├── .env.example         # Environment configuration template
├── data/
│   └── seed-content.json # Extracted MPSC syllabus, theory, 136 MCQs, flashcards
├── db/
│   ├── index.js         # Auto-switching DB loader (MongoDB / SQLite)
│   ├── sqlite.js        # Zero-setup built-in node:sqlite adapter
│   └── mongodb.js       # Mongoose MongoDB / Atlas adapter
├── models/
│   ├── User.js          # User schema (role, bio, targetExam, passwordHash)
│   ├── Progress.js      # Per-user synced study progress schema
│   ├── Content.js       # ExamPattern, Syllabus, Theory, Question, Flashcard, Subject
│   └── StudyNote.js     # Personal study notes schema
├── middleware/
│   └── auth.js          # requireAuth, optionalAuth, requireAdmin
├── routes/
│   ├── auth.js          # /api/auth/*
│   ├── progress.js      # /api/progress/*
│   ├── content.js       # /api/content/*
│   └── notes.js         # /api/notes/*
├── scripts/
│   └── seed.js          # CLI content seeder (npm run seed)
└── public/
    └── index.html       # Complete cream & brown frontend (online API + offline fallback)
```

---

## Quick Start

### 1. Prerequisites
- **Node.js 22.5+** for built-in SQLite (`node:sqlite`), or **Node.js 18+** when using MongoDB (`DB_DRIVER=mongodb`).

### 2. Install & Configure
```bash
cd mpsc-prep-hub-fullstack
npm install
Copy-Item .env.example .env   # Windows PowerShell (or cp .env.example .env on macOS/Linux)
```
*(In `.env`, replace `JWT_SECRET` with a long random string. Set `DB_DRIVER=mongodb` and `MONGODB_URI` if you want to connect to local MongoDB or MongoDB Atlas.)*

### 3. Seed & Run
```bash
npm run seed   # Optional — server also auto-seeds on first boot!
npm start      # Or npm run dev for watch mode
```
Open **http://localhost:3000**.

---

## API Reference

| Group | Method | Endpoint | Auth | Description |
|-------|--------|----------|------|-------------|
| Health | `GET` | `/api/health` | Public | Server status, active DB driver & content counts |
| Auth | `POST` | `/api/auth/signup` | Public | Create account `{ name, email, password, targetExam }` |
| Auth | `POST` | `/api/auth/login` | Public | Log in `{ email, password }` |
| Auth | `POST` | `/api/auth/logout` | Public | Clear session cookie |
| Auth | `GET` | `/api/auth/me` | Auth | Fetch logged-in user profile |
| Auth | `PUT` | `/api/auth/profile` | Auth | Update `{ name, targetExam, bio }` |
| Auth | `PUT` | `/api/auth/password` | Auth | Change password `{ currentPassword, newPassword }` |
| Auth | `DELETE` | `/api/auth/account` | Auth | Delete account & synced data |
| Progress | `GET` | `/api/progress` | Auth | Fetch synced study progress |
| Progress | `PUT` | `/api/progress` | Auth | Save/update study progress |
| Progress | `POST` | `/api/progress/reset` | Auth | Reset progress |
| Progress | `GET` | `/api/progress/summary` | Auth | Server-computed readiness & subject accuracy |
| Progress | `GET` | `/api/progress/leaderboard` | Public/Opt | Student rankings by points & accuracy |
| Content | `GET` | `/api/content/bootstrap` | Public | All study content in one request |
| Content | `GET` | `/api/content/patterns` | Public | Exam pattern tables |
| Content | `GET` | `/api/content/subjects` | Public | Subject metadata & colors |
| Content | `GET` | `/api/content/syllabus` | Public | Syllabus sections (`?track=&search=`) |
| Content | `GET` | `/api/content/theory/:lang` | Public | Marathi / English theory chapters |
| Content | `GET` | `/api/content/theory/:lang/:id` | Public | Single theory chapter |
| Content | `GET` | `/api/content/mcqs` | Public | MCQs (`?subject=&diff=&exam=&search=&limit=&offset=`) |
| Content | `POST` | `/api/content/mcqs` | Auth | Add custom MCQ |
| Content | `PUT` | `/api/content/mcqs/:id` | Owner/Admin | Edit custom MCQ |
| Content | `DELETE` | `/api/content/mcqs/:id` | Owner/Admin | Delete custom MCQ |
| Content | `GET` | `/api/content/flashcards` | Public | Flashcards (`?deck=`) |
| Content | `POST` | `/api/content/flashcards` | Auth | Add custom flashcard |
| Content | `DELETE` | `/api/content/flashcards/:id` | Owner/Admin | Delete custom flashcard |
| Notes | `GET` | `/api/notes` | Auth | List personal notes (`?subject=&search=`) |
| Notes | `POST` | `/api/notes` | Auth | Create note |
| Notes | `PUT` | `/api/notes/:id` | Auth | Update note |
| Notes | `DELETE` | `/api/notes/:id` | Auth | Delete note |
