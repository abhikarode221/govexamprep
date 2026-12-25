const express = require("express");
const { getDb } = require("../db");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

const VALID_LANGS = new Set(["both", "en", "mr"]);
const VALID_EXAMS = new Set(["rajyaseva2027", "rajyaseva2026", "combine"]);

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

// Keep object maps safe and reject prototype-pollution keys
function sanitizePlainMap(obj, maxKeys = 500) {
  if (!isPlainObject(obj)) return {};
  const clean = {};
  const keys = Object.keys(obj).slice(0, maxKeys);
  for (const key of keys) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    clean[key] = obj[key];
  }
  return clean;
}

// GET /api/progress
router.get("/", requireAuth, async (req, res) => {
  try {
    const progress = await getDb().getOrCreateProgress(req.user.id, req.user.targetExam || "rajyaseva2027");
    return res.json({ progress });
  } catch (err) {
    console.error("Get progress error:", err);
    return res.status(500).json({ error: "Failed to load saved progress." });
  }
});

// PUT /api/progress
router.put("/", requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const update = {};

    if (VALID_LANGS.has(body.lang)) update.lang = body.lang;
    if (VALID_EXAMS.has(body.targetExam)) update.targetExam = body.targetExam;
    if (body.syllabusChecked !== undefined) update.syllabusChecked = sanitizePlainMap(body.syllabusChecked);
    if (body.marathiRead !== undefined) update.marathiRead = sanitizePlainMap(body.marathiRead);
    if (body.englishRead !== undefined) update.englishRead = sanitizePlainMap(body.englishRead);
    if (body.mcqHistory !== undefined) update.mcqHistory = sanitizePlainMap(body.mcqHistory, 1000);
    if (body.bookmarks !== undefined) update.bookmarks = sanitizePlainMap(body.bookmarks, 1000);
    if (Array.isArray(body.mockResults)) {
      update.mockResults = body.mockResults.slice(0, 50).map((r) => ({
        date: String(r?.date || new Date().toISOString().slice(0, 10)).slice(0, 20),
        subject: String(r?.subject || "Mixed").slice(0, 80),
        total: Number(r?.total) || 0,
        correct: Number(r?.correct) || 0,
        wrong: Number(r?.wrong) || 0,
        skipped: Number(r?.skipped) || 0,
        net: Number(r?.net) || 0,
        negMarking: Boolean(r?.negMarking)
      }));
    }
    if (typeof body.streakDays === "number" && Number.isFinite(body.streakDays)) {
      update.streakDays = Math.max(1, Math.min(3650, Math.round(body.streakDays)));
    }
    if (typeof body.lastStudyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.lastStudyDate)) {
      update.lastStudyDate = body.lastStudyDate;
    }

    const progress = await getDb().updateProgress(req.user.id, update);
    return res.json({ message: "Progress synced.", progress });
  } catch (err) {
    console.error("Update progress error:", err);
    return res.status(500).json({ error: "Failed to save progress." });
  }
});

// POST /api/progress/reset
router.post("/reset", requireAuth, async (req, res) => {
  try {
    const progress = await getDb().resetProgress(req.user.id);
    return res.json({ message: "Progress reset.", progress });
  } catch (err) {
    console.error("Reset progress error:", err);
    return res.status(500).json({ error: "Failed to reset progress." });
  }
});

// GET /api/progress/summary — server-computed readiness & subject analytics
router.get("/summary", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const [progress, counts, mcqRes, subjects] = await Promise.all([
      db.getOrCreateProgress(req.user.id, req.user.targetExam),
      db.getContentCounts(),
      db.getMcqs({}),
      db.getSubjects()
    ]);

    const syllDone = Object.values(progress.syllabusChecked || {}).filter(Boolean).length;
    const mrDone = Object.values(progress.marathiRead || {}).filter(Boolean).length;
    const enDone = Object.values(progress.englishRead || {}).filter(Boolean).length;
    const history = progress.mcqHistory || {};
    const attemptedIds = Object.keys(history);
    const correctCount = attemptedIds.filter((k) => history[k]?.correct).length;
    const wrongCount = attemptedIds.filter((k) => history[k] && !history[k].correct).length;
    const bookmarkCount = Object.values(progress.bookmarks || {}).filter(Boolean).length;

    const syllPct = counts.syllabusTopics ? syllDone / counts.syllabusTopics : 0;
    const theoryTotal = counts.marathiChapters + counts.englishChapters;
    const theoryPct = theoryTotal ? (mrDone + enDone) / theoryTotal : 0;
    const mcqPct = counts.mcqs ? attemptedIds.length / counts.mcqs : 0;
    const readiness = Math.round((syllPct * 0.4 + theoryPct * 0.25 + mcqPct * 0.35) * 100);

    const bySubjectMap = {};
    for (const s of subjects) {
      bySubjectMap[s.name] = { subject: s.name, mr: s.mr, total: 0, attempted: 0, correct: 0, accuracy: 0 };
    }
    for (const q of mcqRes.items) {
      if (!bySubjectMap[q.subject]) {
        bySubjectMap[q.subject] = { subject: q.subject, mr: "", total: 0, attempted: 0, correct: 0, accuracy: 0 };
      }
      bySubjectMap[q.subject].total += 1;
      const h = history[q.id];
      if (h) {
        bySubjectMap[q.subject].attempted += 1;
        if (h.correct) bySubjectMap[q.subject].correct += 1;
      }
    }
    const bySubject = Object.values(bySubjectMap).map((row) => ({
      ...row,
      accuracy: row.attempted ? Math.round((row.correct / row.attempted) * 100) : 0
    }));

    const mocks = Array.isArray(progress.mockResults) ? progress.mockResults : [];
    const avgNet = mocks.length
      ? Number((mocks.reduce((a, m) => a + (Number(m.net) || 0), 0) / mocks.length).toFixed(2))
      : 0;
    const bestNet = mocks.reduce((m, x) => Math.max(m, Number(x?.net) || 0), 0);

    return res.json({
      summary: {
        readiness,
        streakDays: progress.streakDays || 1,
        syllabus: { done: syllDone, total: counts.syllabusTopics, pct: Math.round(syllPct * 100) },
        theory: {
          marathiDone: mrDone,
          marathiTotal: counts.marathiChapters,
          englishDone: enDone,
          englishTotal: counts.englishChapters,
          pct: Math.round(theoryPct * 100)
        },
        mcqs: {
          attempted: attemptedIds.length,
          correct: correctCount,
          wrong: wrongCount,
          total: counts.mcqs,
          accuracy: attemptedIds.length ? Math.round((correctCount / attemptedIds.length) * 100) : 0
        },
        bookmarks: bookmarkCount,
        mocks: {
          count: mocks.length,
          avgNet,
          bestNet: Number(bestNet.toFixed(2))
        },
        bySubject
      }
    });
  } catch (err) {
    console.error("Summary error:", err);
    return res.status(500).json({ error: "Failed to compute progress summary." });
  }
});

// GET /api/progress/leaderboard
router.get("/leaderboard", optionalAuth, async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const entries = await getDb().getLeaderboard(limit);
    const currentUserId = req.user ? req.user.id : null;
    const sanitized = entries.map((e) => ({
      rank: e.rank,
      name: e.name,
      targetExam: e.targetExam,
      solved: e.solved,
      correct: e.correct,
      accuracy: e.accuracy,
      syllabusDone: e.syllabusDone,
      theoryDone: e.theoryDone,
      mockCount: e.mockCount,
      bestNet: e.bestNet,
      streakDays: e.streakDays,
      points: e.points,
      isCurrentUser: Boolean(currentUserId && e.userId === currentUserId)
    }));
    return res.json({ leaderboard: sanitized });
  } catch (err) {
    console.error("Leaderboard error:", err);
    return res.status(500).json({ error: "Failed to load leaderboard." });
  }
});

module.exports = router;
