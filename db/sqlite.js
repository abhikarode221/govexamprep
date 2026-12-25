const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

function safeJsonParse(str, fallback) {
  if (typeof str !== "string") return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix = "") {
  const raw = crypto.randomBytes(10).toString("hex");
  return prefix ? `${prefix}_${raw}` : raw;
}

function formatUser(row, includeSecret = false) {
  if (!row) return null;
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role || "student",
    bio: row.bio || "",
    targetExam: row.target_exam || "rajyaseva2027",
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at
  };
  if (includeSecret) {
    user.passwordHash = row.password_hash;
  }
  return user;
}

function formatProgress(row) {
  const today = nowIso().slice(0, 10);
  if (!row) {
    return {
      lang: "both",
      targetExam: "rajyaseva2027",
      syllabusChecked: {},
      marathiRead: {},
      englishRead: {},
      mcqHistory: {},
      bookmarks: {},
      mockResults: [],
      streakDays: 1,
      lastStudyDate: today,
      updatedAt: nowIso()
    };
  }
  return {
    lang: row.lang || "both",
    targetExam: row.target_exam || "rajyaseva2027",
    syllabusChecked: safeJsonParse(row.syllabus_checked, {}),
    marathiRead: safeJsonParse(row.marathi_read, {}),
    englishRead: safeJsonParse(row.english_read, {}),
    mcqHistory: safeJsonParse(row.mcq_history, {}),
    bookmarks: safeJsonParse(row.bookmarks, {}),
    mockResults: safeJsonParse(row.mock_results, []),
    streakDays: Number(row.streak_days) || 1,
    lastStudyDate: row.last_study_date || today,
    updatedAt: row.updated_at || nowIso()
  };
}

function formatQuestion(row) {
  if (!row) return null;
  return {
    id: row.id,
    subject: row.subject,
    topic: row.topic || "General",
    diff: row.diff || "Moderate",
    exam: row.exam || "Both",
    q_en: row.q_en || "",
    q_mr: row.q_mr || "",
    opts_en: safeJsonParse(row.opts_en, []),
    opts_mr: safeJsonParse(row.opts_mr, []),
    ans: Number(row.ans),
    exp_en: row.exp_en || "",
    exp_mr: row.exp_mr || "",
    isCustom: Boolean(row.is_custom),
    createdBy: row.created_by || null,
    createdAt: row.created_at
  };
}

function formatFlashcard(row) {
  if (!row) return null;
  return {
    id: row.id,
    deck: row.deck,
    front: row.front,
    back: row.back,
    isCustom: Boolean(row.is_custom),
    createdBy: row.created_by || null,
    createdAt: row.created_at
  };
}

function formatNote(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    content: row.content,
    subject: row.subject || "General",
    tags: safeJsonParse(row.tags, []),
    pinned: Boolean(row.pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function createSqliteAdapter(dbFilePath) {
  const resolved = path.resolve(dbFilePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const db = new DatabaseSync(resolved);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      bio TEXT NOT NULL DEFAULT '',
      target_exam TEXT NOT NULL DEFAULT 'rajyaseva2027',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS progress (
      user_id TEXT PRIMARY KEY,
      lang TEXT NOT NULL DEFAULT 'both',
      target_exam TEXT NOT NULL DEFAULT 'rajyaseva2027',
      syllabus_checked TEXT NOT NULL DEFAULT '{}',
      marathi_read TEXT NOT NULL DEFAULT '{}',
      english_read TEXT NOT NULL DEFAULT '{}',
      mcq_history TEXT NOT NULL DEFAULT '{}',
      bookmarks TEXT NOT NULL DEFAULT '{}',
      mock_results TEXT NOT NULL DEFAULT '[]',
      streak_days INTEGER NOT NULL DEFAULT 1,
      last_study_date TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_patterns (
      key TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      rows_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS syllabus_sections (
      id TEXT PRIMARY KEY,
      track TEXT NOT NULL,
      title TEXT NOT NULL,
      mr_title TEXT NOT NULL DEFAULT '',
      topics_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS theory_chapters (
      id TEXT PRIMARY KEY,
      lang TEXT NOT NULL,
      title TEXT NOT NULL,
      en_subtitle TEXT NOT NULL DEFAULT '',
      high_yield INTEGER NOT NULL DEFAULT 0,
      body TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_theory_lang ON theory_chapters(lang, sort_order);

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT 'General',
      diff TEXT NOT NULL DEFAULT 'Moderate',
      exam TEXT NOT NULL DEFAULT 'Both',
      q_en TEXT NOT NULL DEFAULT '',
      q_mr TEXT NOT NULL DEFAULT '',
      opts_en TEXT NOT NULL DEFAULT '[]',
      opts_mr TEXT NOT NULL DEFAULT '[]',
      ans INTEGER NOT NULL,
      exp_en TEXT NOT NULL DEFAULT '',
      exp_mr TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_by TEXT DEFAULT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject);
    CREATE INDEX IF NOT EXISTS idx_questions_diff ON questions(diff);
    CREATE INDEX IF NOT EXISTS idx_questions_exam ON questions(exam);

    CREATE TABLE IF NOT EXISTS flashcards (
      id TEXT PRIMARY KEY,
      deck TEXT NOT NULL,
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_by TEXT DEFAULT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE INDEX IF NOT EXISTS idx_flashcards_deck ON flashcards(deck);

    CREATE TABLE IF NOT EXISTS subjects (
      name TEXT PRIMARY KEY,
      mr TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'var(--chart-1)',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS study_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      tags TEXT NOT NULL DEFAULT '[]',
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_notes_user ON study_notes(user_id, pinned DESC, updated_at DESC);
  `);

  return {
    driver: "sqlite",
    info: resolved,

    async ping() {
      db.prepare("SELECT 1 AS ok").get();
      return true;
    },

    async close() {
      db.close();
    },

    // ---------- USERS ----------
    async findUserByEmail(email, { includeSecret = false } = {}) {
      const row = db
        .prepare("SELECT * FROM users WHERE lower(email) = lower(?) LIMIT 1")
        .get(String(email || "").trim());
      return formatUser(row, includeSecret);
    },

    async findUserById(id, { includeSecret = false } = {}) {
      const row = db.prepare("SELECT * FROM users WHERE id = ? LIMIT 1").get(id);
      return formatUser(row, includeSecret);
    },

    async createUser({ name, email, passwordHash, targetExam = "rajyaseva2027", role = "student", bio = "" }) {
      const id = makeId("usr");
      const ts = nowIso();
      db.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, bio, target_exam, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, name, email.toLowerCase(), passwordHash, role, bio, targetExam, ts, ts, ts);
      const today = ts.slice(0, 10);
      db.prepare(
        `INSERT OR IGNORE INTO progress (user_id, target_exam, last_study_date, updated_at)
         VALUES (?, ?, ?, ?)`
      ).run(id, targetExam, today, ts);
      return this.findUserById(id);
    },

    async updateUser(id, patch) {
      const sets = [];
      const vals = [];
      if (patch.name !== undefined) { sets.push("name = ?"); vals.push(patch.name); }
      if (patch.targetExam !== undefined) { sets.push("target_exam = ?"); vals.push(patch.targetExam); }
      if (patch.bio !== undefined) { sets.push("bio = ?"); vals.push(patch.bio); }
      if (patch.passwordHash !== undefined) { sets.push("password_hash = ?"); vals.push(patch.passwordHash); }
      if (patch.lastLoginAt !== undefined) {
        sets.push("last_login_at = ?");
        vals.push(patch.lastLoginAt instanceof Date ? patch.lastLoginAt.toISOString() : String(patch.lastLoginAt));
      }
      if (!sets.length) return this.findUserById(id);
      sets.push("updated_at = ?");
      vals.push(nowIso());
      vals.push(id);
      db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
      return this.findUserById(id);
    },

    async deleteUser(id) {
      const res = db.prepare("DELETE FROM users WHERE id = ?").run(id);
      return res.changes > 0;
    },

    // ---------- PROGRESS ----------
    async getOrCreateProgress(userId, defaultExam = "rajyaseva2027") {
      let row = db.prepare("SELECT * FROM progress WHERE user_id = ? LIMIT 1").get(userId);
      if (!row) {
        const ts = nowIso();
        db.prepare(
          `INSERT OR IGNORE INTO progress (user_id, target_exam, last_study_date, updated_at)
           VALUES (?, ?, ?, ?)`
        ).run(userId, defaultExam, ts.slice(0, 10), ts);
        row = db.prepare("SELECT * FROM progress WHERE user_id = ? LIMIT 1").get(userId);
      }
      return formatProgress(row);
    },

    async updateProgress(userId, patch) {
      await this.getOrCreateProgress(userId, patch.targetExam || "rajyaseva2027");
      const sets = [];
      const vals = [];
      if (patch.lang !== undefined) { sets.push("lang = ?"); vals.push(patch.lang); }
      if (patch.targetExam !== undefined) {
        sets.push("target_exam = ?");
        vals.push(patch.targetExam);
        db.prepare("UPDATE users SET target_exam = ?, updated_at = ? WHERE id = ?").run(patch.targetExam, nowIso(), userId);
      }
      if (patch.syllabusChecked !== undefined) { sets.push("syllabus_checked = ?"); vals.push(JSON.stringify(patch.syllabusChecked)); }
      if (patch.marathiRead !== undefined) { sets.push("marathi_read = ?"); vals.push(JSON.stringify(patch.marathiRead)); }
      if (patch.englishRead !== undefined) { sets.push("english_read = ?"); vals.push(JSON.stringify(patch.englishRead)); }
      if (patch.mcqHistory !== undefined) { sets.push("mcq_history = ?"); vals.push(JSON.stringify(patch.mcqHistory)); }
      if (patch.bookmarks !== undefined) { sets.push("bookmarks = ?"); vals.push(JSON.stringify(patch.bookmarks)); }
      if (patch.mockResults !== undefined) { sets.push("mock_results = ?"); vals.push(JSON.stringify(patch.mockResults)); }
      if (patch.streakDays !== undefined) { sets.push("streak_days = ?"); vals.push(patch.streakDays); }
      if (patch.lastStudyDate !== undefined) { sets.push("last_study_date = ?"); vals.push(patch.lastStudyDate); }

      sets.push("updated_at = ?");
      vals.push(nowIso());
      vals.push(userId);
      db.prepare(`UPDATE progress SET ${sets.join(", ")} WHERE user_id = ?`).run(...vals);
      return this.getOrCreateProgress(userId);
    },

    async resetProgress(userId) {
      const today = nowIso().slice(0, 10);
      return this.updateProgress(userId, {
        syllabusChecked: {},
        marathiRead: {},
        englishRead: {},
        mcqHistory: {},
        bookmarks: {},
        mockResults: [],
        streakDays: 1,
        lastStudyDate: today
      });
    },

    async getLeaderboard(limit = 20) {
      const rows = db
        .prepare(
          `SELECT u.id, u.name, u.target_exam, p.syllabus_checked, p.marathi_read, p.english_read,
                  p.mcq_history, p.mock_results, p.streak_days
           FROM users u
           LEFT JOIN progress p ON p.user_id = u.id`
        )
        .all();

      const scored = rows.map((r) => {
        const mcqHist = safeJsonParse(r.mcq_history, {});
        const mcqKeys = Object.keys(mcqHist);
        const solved = mcqKeys.length;
        const correct = mcqKeys.filter((k) => mcqHist[k]?.correct).length;
        const accuracy = solved ? Math.round((correct / solved) * 100) : 0;
        const syllDone = Object.values(safeJsonParse(r.syllabus_checked, {})).filter(Boolean).length;
        const theoryDone =
          Object.values(safeJsonParse(r.marathi_read, {})).filter(Boolean).length +
          Object.values(safeJsonParse(r.english_read, {})).filter(Boolean).length;
        const mocks = safeJsonParse(r.mock_results, []);
        const bestNet = mocks.reduce((m, x) => Math.max(m, Number(x?.net) || 0), 0);
        const streak = Number(r.streak_days) || 1;
        const points = correct * 5 + syllDone * 10 + theoryDone * 8 + mocks.length * 15 + streak * 3;
        return {
          userId: r.id,
          name: r.name,
          targetExam: r.target_exam,
          solved,
          correct,
          accuracy,
          syllabusDone: syllDone,
          theoryDone,
          mockCount: mocks.length,
          bestNet: Number(bestNet.toFixed(2)),
          streakDays: streak,
          points
        };
      });

      scored.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy || b.solved - a.solved);
      return scored.slice(0, limit).map((item, idx) => ({ rank: idx + 1, ...item }));
    },

    // ---------- CONTENT ----------
    async getExamPatterns() {
      const rows = db.prepare("SELECT * FROM exam_patterns ORDER BY sort_order ASC").all();
      const map = {};
      for (const r of rows) {
        map[r.key] = {
          title: r.title,
          badge: r.badge,
          summary: r.summary,
          rows: safeJsonParse(r.rows_json, [])
        };
      }
      return map;
    },

    async getSubjects() {
      const rows = db.prepare("SELECT name, mr, color FROM subjects ORDER BY sort_order ASC").all();
      return rows;
    },

    async getSyllabus({ track, search } = {}) {
      let rows = db.prepare("SELECT * FROM syllabus_sections ORDER BY sort_order ASC").all();
      let sections = rows.map((r) => ({
        id: r.id,
        track: r.track,
        title: r.title,
        mrTitle: r.mr_title,
        topics: safeJsonParse(r.topics_json, [])
      }));
      if (track && track !== "all") {
        sections = sections.filter((s) => s.track === track);
      }
      if (search) {
        const q = search.toLowerCase();
        sections = sections
          .map((s) => ({
            ...s,
            topics: s.topics.filter(
              (t) =>
                (t.name || "").toLowerCase().includes(q) ||
                (t.mr || "").toLowerCase().includes(q) ||
                (t.mcqSubject || "").toLowerCase().includes(q)
            )
          }))
          .filter((s) => s.topics.length > 0 || (s.title || "").toLowerCase().includes(q));
      }
      return sections;
    },

    async getTheoryChapters(lang) {
      const rows = db
        .prepare("SELECT * FROM theory_chapters WHERE lang = ? ORDER BY sort_order ASC")
        .all(lang);
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        enSubtitle: r.en_subtitle,
        highYield: Boolean(r.high_yield),
        body: r.body
      }));
    },

    async getTheoryChapterById(lang, id) {
      const r = db
        .prepare("SELECT * FROM theory_chapters WHERE lang = ? AND id = ? LIMIT 1")
        .get(lang, id);
      if (!r) return null;
      return {
        id: r.id,
        title: r.title,
        enSubtitle: r.en_subtitle,
        highYield: Boolean(r.high_yield),
        body: r.body
      };
    },

    async getMcqs({ subject, diff, exam, search, customOnly, limit, offset } = {}) {
      const where = [];
      const params = [];
      if (subject && subject !== "All") { where.push("subject = ?"); params.push(subject); }
      if (diff && diff !== "All") { where.push("diff = ?"); params.push(diff); }
      if (exam && exam !== "All") {
        if (exam === "Rajyaseva" || exam === "Combine") {
          where.push("(exam = ? OR exam = 'Both')");
          params.push(exam);
        } else {
          where.push("exam = ?");
          params.push(exam);
        }
      }
      if (customOnly) { where.push("is_custom = 1"); }
      if (search) {
        const like = `%${search.toLowerCase()}%`;
        where.push("(lower(q_en) LIKE ? OR lower(q_mr) LIKE ? OR lower(topic) LIKE ? OR lower(subject) LIKE ?)");
        params.push(like, like, like, like);
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM questions ${whereSql}`).get(...params);
      let sql = `SELECT * FROM questions ${whereSql} ORDER BY is_custom DESC, sort_order ASC, created_at DESC`;
      const queryParams = [...params];
      if (Number.isInteger(limit) && limit > 0) {
        sql += " LIMIT ? OFFSET ?";
        queryParams.push(limit, Number.isInteger(offset) && offset >= 0 ? offset : 0);
      }
      const rows = db.prepare(sql).all(...queryParams);
      return {
        total: totalRow.cnt,
        items: rows.map(formatQuestion)
      };
    },

    async getMcqById(id) {
      const row = db.prepare("SELECT * FROM questions WHERE id = ? LIMIT 1").get(id);
      return formatQuestion(row);
    },

    async createMcq(data, createdBy = null) {
      const id = data.id || makeId("C");
      const maxRow = db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM questions").get();
      db.prepare(
        `INSERT INTO questions (id, subject, topic, diff, exam, q_en, q_mr, opts_en, opts_mr, ans, exp_en, exp_mr, is_custom, created_by, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(
        id,
        data.subject,
        data.topic || "Custom Practice",
        data.diff || "Moderate",
        data.exam || "Both",
        data.q_en || "",
        data.q_mr || "",
        JSON.stringify(data.opts_en || []),
        JSON.stringify(data.opts_mr || []),
        data.ans,
        data.exp_en || "",
        data.exp_mr || "",
        createdBy,
        maxRow.m + 1,
        nowIso()
      );
      return this.getMcqById(id);
    },

    async updateMcq(id, patch) {
      const sets = [];
      const vals = [];
      if (patch.subject !== undefined) { sets.push("subject = ?"); vals.push(patch.subject); }
      if (patch.topic !== undefined) { sets.push("topic = ?"); vals.push(patch.topic); }
      if (patch.diff !== undefined) { sets.push("diff = ?"); vals.push(patch.diff); }
      if (patch.exam !== undefined) { sets.push("exam = ?"); vals.push(patch.exam); }
      if (patch.q_en !== undefined) { sets.push("q_en = ?"); vals.push(patch.q_en); }
      if (patch.q_mr !== undefined) { sets.push("q_mr = ?"); vals.push(patch.q_mr); }
      if (patch.opts_en !== undefined) { sets.push("opts_en = ?"); vals.push(JSON.stringify(patch.opts_en)); }
      if (patch.opts_mr !== undefined) { sets.push("opts_mr = ?"); vals.push(JSON.stringify(patch.opts_mr)); }
      if (patch.ans !== undefined) { sets.push("ans = ?"); vals.push(patch.ans); }
      if (patch.exp_en !== undefined) { sets.push("exp_en = ?"); vals.push(patch.exp_en); }
      if (patch.exp_mr !== undefined) { sets.push("exp_mr = ?"); vals.push(patch.exp_mr); }
      if (!sets.length) return this.getMcqById(id);
      vals.push(id);
      db.prepare(`UPDATE questions SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
      return this.getMcqById(id);
    },

    async deleteMcq(id) {
      const res = db.prepare("DELETE FROM questions WHERE id = ?").run(id);
      return res.changes > 0;
    },

    async getFlashcards({ deck } = {}) {
      const rows = deck && deck !== "All"
        ? db.prepare("SELECT * FROM flashcards WHERE deck = ? ORDER BY is_custom DESC, sort_order ASC").all(deck)
        : db.prepare("SELECT * FROM flashcards ORDER BY is_custom DESC, sort_order ASC").all();
      return rows.map(formatFlashcard);
    },

    async getFlashcardById(id) {
      const row = db.prepare("SELECT * FROM flashcards WHERE id = ? LIMIT 1").get(id);
      return formatFlashcard(row);
    },

    async createFlashcard(data, createdBy = null) {
      const id = data.id || makeId("fc");
      const maxRow = db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM flashcards").get();
      db.prepare(
        `INSERT INTO flashcards (id, deck, front, back, is_custom, created_by, sort_order, created_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?)`
      ).run(id, data.deck, data.front, data.back, createdBy, maxRow.m + 1, nowIso());
      return this.getFlashcardById(id);
    },

    async deleteFlashcard(id) {
      const res = db.prepare("DELETE FROM flashcards WHERE id = ?").run(id);
      return res.changes > 0;
    },

    async getContentCounts() {
      const syllabusRows = db.prepare("SELECT topics_json FROM syllabus_sections").all();
      const syllabusTopics = syllabusRows.reduce((acc, r) => acc + safeJsonParse(r.topics_json, []).length, 0);
      return {
        syllabusSections: syllabusRows.length,
        syllabusTopics,
        marathiChapters: db.prepare("SELECT COUNT(*) AS c FROM theory_chapters WHERE lang = 'marathi'").get().c,
        englishChapters: db.prepare("SELECT COUNT(*) AS c FROM theory_chapters WHERE lang = 'english'").get().c,
        mcqs: db.prepare("SELECT COUNT(*) AS c FROM questions").get().c,
        flashcards: db.prepare("SELECT COUNT(*) AS c FROM flashcards").get().c
      };
    },

    // ---------- STUDY NOTES ----------
    async listNotes(userId, { subject, search } = {}) {
      const where = ["user_id = ?"];
      const params = [userId];
      if (subject && subject !== "All") {
        where.push("subject = ?");
        params.push(subject);
      }
      if (search) {
        const like = `%${search.toLowerCase()}%`;
        where.push("(lower(title) LIKE ? OR lower(content) LIKE ? OR lower(tags) LIKE ?)");
        params.push(like, like, like);
      }
      const rows = db
        .prepare(`SELECT * FROM study_notes WHERE ${where.join(" AND ")} ORDER BY pinned DESC, updated_at DESC`)
        .all(...params);
      return rows.map(formatNote);
    },

    async getNoteById(id, userId) {
      const row = db
        .prepare("SELECT * FROM study_notes WHERE id = ? AND user_id = ? LIMIT 1")
        .get(id, userId);
      return formatNote(row);
    },

    async createNote(userId, data) {
      const id = makeId("note");
      const ts = nowIso();
      db.prepare(
        `INSERT INTO study_notes (id, user_id, title, content, subject, tags, pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        userId,
        data.title,
        data.content,
        data.subject || "General",
        JSON.stringify(Array.isArray(data.tags) ? data.tags : []),
        data.pinned ? 1 : 0,
        ts,
        ts
      );
      return this.getNoteById(id, userId);
    },

    async updateNote(id, userId, patch) {
      const sets = [];
      const vals = [];
      if (patch.title !== undefined) { sets.push("title = ?"); vals.push(patch.title); }
      if (patch.content !== undefined) { sets.push("content = ?"); vals.push(patch.content); }
      if (patch.subject !== undefined) { sets.push("subject = ?"); vals.push(patch.subject); }
      if (patch.tags !== undefined) { sets.push("tags = ?"); vals.push(JSON.stringify(patch.tags)); }
      if (patch.pinned !== undefined) { sets.push("pinned = ?"); vals.push(patch.pinned ? 1 : 0); }
      if (!sets.length) return this.getNoteById(id, userId);
      sets.push("updated_at = ?");
      vals.push(nowIso());
      vals.push(id, userId);
      const res = db.prepare(`UPDATE study_notes SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).run(...vals);
      if (res.changes === 0) return null;
      return this.getNoteById(id, userId);
    },

    async deleteNote(id, userId) {
      const res = db.prepare("DELETE FROM study_notes WHERE id = ? AND user_id = ?").run(id, userId);
      return res.changes > 0;
    },

    // ---------- SEEDING ----------
    async seedContent(seed, { force = false } = {}) {
      const existingMcqs = db.prepare("SELECT COUNT(*) AS c FROM questions WHERE is_custom = 0").get().c;
      const existingSyll = db.prepare("SELECT COUNT(*) AS c FROM syllabus_sections").get().c;
      if (!force && existingMcqs > 0 && existingSyll > 0) {
        return { seeded: false, reason: "already_populated" };
      }

      const ts = nowIso();
      db.exec("BEGIN TRANSACTION");
      try {
        // Exam Patterns
        const insPattern = db.prepare(
          `INSERT INTO exam_patterns (key, title, badge, summary, rows_json, sort_order)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET title=excluded.title, badge=excluded.badge, summary=excluded.summary, rows_json=excluded.rows_json, sort_order=excluded.sort_order`
        );
        Object.entries(seed.EXAM_PATTERNS || {}).forEach(([key, val], idx) => {
          insPattern.run(key, val.title, val.badge || "", val.summary || "", JSON.stringify(val.rows || []), idx);
        });

        // Subjects
        const insSubj = db.prepare(
          `INSERT INTO subjects (name, mr, color, sort_order)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(name) DO UPDATE SET mr=excluded.mr, color=excluded.color, sort_order=excluded.sort_order`
        );
        (seed.SUBJECT_META || []).forEach((s, idx) => {
          insSubj.run(s.name, s.mr || "", s.color || "var(--chart-1)", idx);
        });

        // Syllabus Sections
        const insSyll = db.prepare(
          `INSERT INTO syllabus_sections (id, track, title, mr_title, topics_json, sort_order)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET track=excluded.track, title=excluded.title, mr_title=excluded.mr_title, topics_json=excluded.topics_json, sort_order=excluded.sort_order`
        );
        (seed.SYLLABUS_SECTIONS || []).forEach((sec, idx) => {
          insSyll.run(sec.id, sec.track, sec.title, sec.mrTitle || "", JSON.stringify(sec.topics || []), idx);
        });

        // Theory Chapters
        const insTheory = db.prepare(
          `INSERT INTO theory_chapters (id, lang, title, en_subtitle, high_yield, body, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET lang=excluded.lang, title=excluded.title, en_subtitle=excluded.en_subtitle, high_yield=excluded.high_yield, body=excluded.body, sort_order=excluded.sort_order`
        );
        (seed.MARATHI_THEORY || []).forEach((ch, idx) => {
          insTheory.run(ch.id, "marathi", ch.title, ch.enSubtitle || "", ch.highYield ? 1 : 0, ch.body, idx);
        });
        (seed.ENGLISH_THEORY || []).forEach((ch, idx) => {
          insTheory.run(ch.id, "english", ch.title, ch.enSubtitle || "", ch.highYield ? 1 : 0, ch.body, idx);
        });

        // Questions (preserve custom user questions)
        const insQ = db.prepare(
          `INSERT INTO questions (id, subject, topic, diff, exam, q_en, q_mr, opts_en, opts_mr, ans, exp_en, exp_mr, is_custom, created_by, sort_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(id) DO UPDATE SET subject=excluded.subject, topic=excluded.topic, diff=excluded.diff, exam=excluded.exam,
             q_en=excluded.q_en, q_mr=excluded.q_mr, opts_en=excluded.opts_en, opts_mr=excluded.opts_mr,
             ans=excluded.ans, exp_en=excluded.exp_en, exp_mr=excluded.exp_mr, sort_order=excluded.sort_order`
        );
        (seed.MCQ_BANK || []).forEach((q, idx) => {
          insQ.run(
            q.id, q.subject, q.topic || "General", q.diff || "Moderate", q.exam || "Both",
            q.q_en || "", q.q_mr || "", JSON.stringify(q.opts_en || []), JSON.stringify(q.opts_mr || []),
            Number(q.ans), q.exp_en || "", q.exp_mr || "", idx, ts
          );
        });

        // Flashcards (preserve custom user flashcards)
        const insFc = db.prepare(
          `INSERT INTO flashcards (id, deck, front, back, is_custom, created_by, sort_order, created_at)
           VALUES (?, ?, ?, ?, 0, NULL, ?, ?)
           ON CONFLICT(id) DO UPDATE SET deck=excluded.deck, front=excluded.front, back=excluded.back, sort_order=excluded.sort_order`
        );
        (seed.FLASHCARDS || []).forEach((fc, idx) => {
          insFc.run(`fc-${String(idx + 1).padStart(3, "0")}`, fc.deck, fc.front, fc.back, idx, ts);
        });

        db.exec("COMMIT");
        return { seeded: true, counts: await this.getContentCounts() };
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
  };
}

module.exports = { createSqliteAdapter };
