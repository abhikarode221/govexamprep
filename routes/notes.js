const express = require("express");
const { getDb } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// All notes routes require authentication
router.use(requireAuth);

function parseTags(raw) {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim().slice(0, 30)).filter(Boolean).slice(0, 10);
  }
  if (typeof raw === "string") {
    return raw.split(",").map((t) => t.trim().slice(0, 30)).filter(Boolean).slice(0, 10);
  }
  return [];
}

// GET /api/notes?subject=&search=
router.get("/", async (req, res) => {
  try {
    const subject = String(req.query.subject || "All");
    const search = String(req.query.search || "").trim();
    const notes = await getDb().listNotes(req.user.id, { subject, search });
    return res.json({ notes });
  } catch (err) {
    console.error("List notes error:", err);
    return res.status(500).json({ error: "Failed to load notes." });
  }
});

// POST /api/notes
router.post("/", async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim().slice(0, 160);
    const content = String(req.body?.content || "").trim().slice(0, 10000);
    const subject = String(req.body?.subject || "General").trim().slice(0, 60);
    const tags = parseTags(req.body?.tags);
    const pinned = Boolean(req.body?.pinned);

    if (!title) return res.status(400).json({ error: "Note title is required." });
    if (!content) return res.status(400).json({ error: "Note content is required." });

    const note = await getDb().createNote(req.user.id, { title, content, subject, tags, pinned });
    return res.status(201).json({ message: "Note saved.", note });
  } catch (err) {
    console.error("Create note error:", err);
    return res.status(500).json({ error: "Failed to save note." });
  }
});

// PUT /api/notes/:id
router.put("/:id", async (req, res) => {
  try {
    const patch = {};
    if (req.body?.title !== undefined) {
      const title = String(req.body.title).trim().slice(0, 160);
      if (!title) return res.status(400).json({ error: "Note title cannot be empty." });
      patch.title = title;
    }
    if (req.body?.content !== undefined) {
      const content = String(req.body.content).trim().slice(0, 10000);
      if (!content) return res.status(400).json({ error: "Note content cannot be empty." });
      patch.content = content;
    }
    if (req.body?.subject !== undefined) patch.subject = String(req.body.subject).trim().slice(0, 60) || "General";
    if (req.body?.tags !== undefined) patch.tags = parseTags(req.body.tags);
    if (req.body?.pinned !== undefined) patch.pinned = Boolean(req.body.pinned);

    const updated = await getDb().updateNote(req.params.id, req.user.id, patch);
    if (!updated) return res.status(404).json({ error: "Note not found." });
    return res.json({ message: "Note updated.", note: updated });
  } catch (err) {
    console.error("Update note error:", err);
    return res.status(500).json({ error: "Failed to update note." });
  }
});

// DELETE /api/notes/:id
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await getDb().deleteNote(req.params.id, req.user.id);
    if (!deleted) return res.status(404).json({ error: "Note not found." });
    return res.json({ message: "Note deleted." });
  } catch (err) {
    console.error("Delete note error:", err);
    return res.status(500).json({ error: "Failed to delete note." });
  }
});

module.exports = router;
