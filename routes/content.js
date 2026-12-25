const express = require("express");
const { getDb } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const VALID_DIFFS = new Set(["Easy", "Moderate", "Hard"]);
const VALID_EXAMS = new Set(["Both", "Rajyaseva", "Combine"]);

// GET /api/content/bootstrap — single fast payload for frontend startup
router.get("/bootstrap", async (_req, res) => {
  try {
    const db = getDb();
    const [examPatterns, subjects, syllabus, marathiTheory, englishTheory, mcqs, flashcards] =
      await Promise.all([
        db.getExamPatterns(),
        db.getSubjects(),
        db.getSyllabus(),
        db.getTheoryChapters("marathi"),
        db.getTheoryChapters("english"),
        db.getMcqs({}),
        db.getFlashcards({})
      ]);

    return res.json({
      examPatterns,
      subjects,
      syllabus,
      marathiTheory,
      englishTheory,
      mcqs: mcqs.items,
      flashcards,
      counts: {
        syllabusSections: syllabus.length,
        syllabusTopics: syllabus.reduce((acc, s) => acc + (s.topics?.length || 0), 0),
        marathiChapters: marathiTheory.length,
        englishChapters: englishTheory.length,
        mcqs: mcqs.total,
        flashcards: flashcards.length
      }
    });
  } catch (err) {
    console.error("Bootstrap content error:", err);
    return res.status(500).json({ error: "Failed to load study content." });
  }
});

// GET /api/content/patterns
router.get("/patterns", async (_req, res) => {
  try {
    const examPatterns = await getDb().getExamPatterns();
    return res.json({ examPatterns });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load exam patterns." });
  }
});

// GET /api/content/subjects
router.get("/subjects", async (_req, res) => {
  try {
    const subjects = await getDb().getSubjects();
    return res.json({ subjects });
  } catch (err) {
    return res.status(500).json({ error: "Failed to load subjects." });
  }
});

// GET /api/content/syllabus?track=all&search=
router.get("/syllabus", async (req, res) => {
  try {
    const track = String(req.query.track || "all");
    const search = String(req.query.search || "").trim();
    const sections = await getDb().getSyllabus({ track, search });
    return res.json({ sections });
  } catch (err) {
    console.error("Syllabus error:", err);
    return res.status(500).json({ error: "Failed to load syllabus." });
  }
});

// GET /api/content/theory/:lang
router.get("/theory/:lang", async (req, res) => {
  try {
    const lang = req.params.lang === "mr" ? "marathi" : req.params.lang === "en" ? "english" : req.params.lang;
    if (lang !== "marathi" && lang !== "english") {
      return res.status(400).json({ error: "Invalid language. Use 'marathi' or 'english'." });
    }
    const chapters = await getDb().getTheoryChapters(lang);
    return res.json({ lang, chapters });
  } catch (err) {
    console.error("Theory error:", err);
    return res.status(500).json({ error: "Failed to load theory chapters." });
  }
});

// GET /api/content/theory/:lang/:id
router.get("/theory/:lang/:id", async (req, res) => {
  try {
    const lang = req.params.lang === "mr" ? "marathi" : req.params.lang === "en" ? "english" : req.params.lang;
    if (lang !== "marathi" && lang !== "english") {
      return res.status(400).json({ error: "Invalid language. Use 'marathi' or 'english'." });
    }
    const chapter = await getDb().getTheoryChapterById(lang, req.params.id);
    if (!chapter) {
      return res.status(404).json({ error: "Chapter not found." });
    }
    return res.json({ chapter });
  } catch (err) {
    console.error("Theory chapter error:", err);
    return res.status(500).json({ error: "Failed to load chapter." });
  }
});

// GET /api/content/mcqs?subject=&diff=&exam=&search=&customOnly=&limit=&offset=
router.get("/mcqs", async (req, res) => {
  try {
    const subject = String(req.query.subject || "All");
    const diff = String(req.query.diff || "All");
    const exam = String(req.query.exam || "All");
    const search = String(req.query.search || "").trim();
    const customOnly = req.query.customOnly === "true" || req.query.customOnly === "1";
    const limit = req.query.limit !== undefined ? parseInt(req.query.limit, 10) : undefined;
    const offset = req.query.offset !== undefined ? parseInt(req.query.offset, 10) : undefined;

    const result = await getDb().getMcqs({
      subject,
      diff,
      exam,
      search,
      customOnly,
      limit: Number.isFinite(limit) ? Math.max(1, Math.min(500, limit)) : undefined,
      offset: Number.isFinite(offset) ? Math.max(0, offset) : undefined
    });
    return res.json(result);
  } catch (err) {
    console.error("Get MCQs error:", err);
    return res.status(500).json({ error: "Failed to load MCQs." });
  }
});

// POST /api/content/mcqs — add custom MCQ (authenticated users)
router.post("/mcqs", requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const subject = String(body.subject || "").trim().slice(0, 60);
    const topic = String(body.topic || "Custom Practice").trim().slice(0, 80);
    const diff = VALID_DIFFS.has(body.diff) ? body.diff : "Moderate";
    const exam = VALID_EXAMS.has(body.exam) ? body.exam : "Both";
    const q_en = String(body.q_en || "").trim().slice(0, 1000);
    const q_mr = String(body.q_mr || "").trim().slice(0, 1000);
    const opts_en = Array.isArray(body.opts_en) ? body.opts_en.map((o) => String(o || "").trim().slice(0, 300)) : [];
    const opts_mr = Array.isArray(body.opts_mr) ? body.opts_mr.map((o) => String(o || "").trim().slice(0, 300)) : [];
    const ans = Number(body.ans);
    const exp_en = String(body.exp_en || "").trim().slice(0, 1500);
    const exp_mr = String(body.exp_mr || "").trim().slice(0, 1500);

    if (!subject) return res.status(400).json({ error: "Subject is required." });
    if (!q_en && !q_mr) return res.status(400).json({ error: "Provide question text in English or Marathi." });
    const hasEnOpts = opts_en.length === 4 && opts_en.every(Boolean);
    const hasMrOpts = opts_mr.length === 4 && opts_mr.every(Boolean);
    if (!hasEnOpts && !hasMrOpts) {
      return res.status(400).json({ error: "Provide all 4 answer options in English or Marathi." });
    }
    if (!Number.isInteger(ans) || ans < 0 || ans > 3) {
      return res.status(400).json({ error: "Correct answer index must be between 0 and 3." });
    }

    const question = await getDb().createMcq(
      {
        subject,
        topic,
        diff,
        exam,
        q_en,
        q_mr,
        opts_en: hasEnOpts ? opts_en : opts_mr,
        opts_mr: hasMrOpts ? opts_mr : [],
        ans,
        exp_en,
        exp_mr
      },
      req.user.id
    );

    return res.status(201).json({ message: "Custom MCQ added.", question });
  } catch (err) {
    console.error("Create MCQ error:", err);
    return res.status(500).json({ error: "Failed to save MCQ." });
  }
});

// PUT /api/content/mcqs/:id
router.put("/mcqs/:id", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const existing = await db.getMcqById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Question not found." });
    const isOwner = existing.createdBy && existing.createdBy === req.user.id;
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ error: "You can only edit questions you created." });
    }

    const body = req.body || {};
    const patch = {};
    if (body.subject !== undefined) patch.subject = String(body.subject).trim().slice(0, 60);
    if (body.topic !== undefined) patch.topic = String(body.topic).trim().slice(0, 80);
    if (VALID_DIFFS.has(body.diff)) patch.diff = body.diff;
    if (VALID_EXAMS.has(body.exam)) patch.exam = body.exam;
    if (body.q_en !== undefined) patch.q_en = String(body.q_en).trim().slice(0, 1000);
    if (body.q_mr !== undefined) patch.q_mr = String(body.q_mr).trim().slice(0, 1000);
    if (Array.isArray(body.opts_en) && body.opts_en.length === 4) {
      patch.opts_en = body.opts_en.map((o) => String(o || "").trim().slice(0, 300));
    }
    if (Array.isArray(body.opts_mr)) {
      patch.opts_mr = body.opts_mr.map((o) => String(o || "").trim().slice(0, 300));
    }
    if (body.ans !== undefined) {
      const ans = Number(body.ans);
      if (!Number.isInteger(ans) || ans < 0 || ans > 3) {
        return res.status(400).json({ error: "Correct answer index must be between 0 and 3." });
      }
      patch.ans = ans;
    }
    if (body.exp_en !== undefined) patch.exp_en = String(body.exp_en).trim().slice(0, 1500);
    if (body.exp_mr !== undefined) patch.exp_mr = String(body.exp_mr).trim().slice(0, 1500);

    const updated = await db.updateMcq(req.params.id, patch);
    return res.json({ message: "MCQ updated.", question: updated });
  } catch (err) {
    console.error("Update MCQ error:", err);
    return res.status(500).json({ error: "Failed to update MCQ." });
  }
});

// DELETE /api/content/mcqs/:id
router.delete("/mcqs/:id", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const existing = await db.getMcqById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Question not found." });
    const isOwner = existing.createdBy && existing.createdBy === req.user.id;
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ error: "You can only delete questions you created." });
    }
    await db.deleteMcq(req.params.id);
    return res.json({ message: "MCQ deleted." });
  } catch (err) {
    console.error("Delete MCQ error:", err);
    return res.status(500).json({ error: "Failed to delete MCQ." });
  }
});

// GET /api/content/flashcards?deck=
router.get("/flashcards", async (req, res) => {
  try {
    const deck = String(req.query.deck || "All");
    const flashcards = await getDb().getFlashcards({ deck });
    return res.json({ flashcards });
  } catch (err) {
    console.error("Get flashcards error:", err);
    return res.status(500).json({ error: "Failed to load flashcards." });
  }
});

// POST /api/content/flashcards
router.post("/flashcards", requireAuth, async (req, res) => {
  try {
    const deck = String(req.body?.deck || "Custom").trim().slice(0, 60);
    const front = String(req.body?.front || "").trim().slice(0, 500);
    const back = String(req.body?.back || "").trim().slice(0, 1500);
    if (!front || !back) {
      return res.status(400).json({ error: "Both front and back text are required." });
    }
    const flashcard = await getDb().createFlashcard({ deck, front, back }, req.user.id);
    return res.status(201).json({ message: "Flashcard added.", flashcard });
  } catch (err) {
    console.error("Create flashcard error:", err);
    return res.status(500).json({ error: "Failed to save flashcard." });
  }
});

// DELETE /api/content/flashcards/:id
router.delete("/flashcards/:id", requireAuth, async (req, res) => {
  try {
    const db = getDb();
    const existing = await db.getFlashcardById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Flashcard not found." });
    const isOwner = existing.createdBy && existing.createdBy === req.user.id;
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ error: "You can only delete flashcards you created." });
    }
    await db.deleteFlashcard(req.params.id);
    return res.json({ message: "Flashcard deleted." });
  } catch (err) {
    console.error("Delete flashcard error:", err);
    return res.status(500).json({ error: "Failed to delete flashcard." });
  }
});

module.exports = router;
