const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Progress = require("../models/Progress");
const StudyNote = require("../models/StudyNote");
const {
  ExamPattern,
  SyllabusSection,
  TheoryChapter,
  Question,
  Flashcard,
  SubjectMeta
} = require("../models/Content");

function makeId(prefix = "") {
  const raw = crypto.randomBytes(10).toString("hex");
  return prefix ? `${prefix}_${raw}` : raw;
}

function formatUser(doc, includeSecret = false) {
  if (!doc) return null;
  const user = {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    role: doc.role || "student",
    bio: doc.bio || "",
    targetExam: doc.targetExam || "rajyaseva2027",
    createdAt: doc.createdAt,
    lastLoginAt: doc.lastLoginAt
  };
  if (includeSecret) {
    user.passwordHash = doc.passwordHash;
  }
  return user;
}

function formatQuestion(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    subject: doc.subject,
    topic: doc.topic || "General",
    diff: doc.diff || "Moderate",
    exam: doc.exam || "Both",
    q_en: doc.q_en || "",
    q_mr: doc.q_mr || "",
    opts_en: Array.isArray(doc.opts_en) ? doc.opts_en : [],
    opts_mr: Array.isArray(doc.opts_mr) ? doc.opts_mr : [],
    ans: Number(doc.ans),
    exp_en: doc.exp_en || "",
    exp_mr: doc.exp_mr || "",
    isCustom: Boolean(doc.isCustom),
    createdBy: doc.createdBy ? doc.createdBy.toString() : null,
    createdAt: doc.createdAt
  };
}

function formatFlashcard(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    deck: doc.deck,
    front: doc.front,
    back: doc.back,
    isCustom: Boolean(doc.isCustom),
    createdBy: doc.createdBy ? doc.createdBy.toString() : null,
    createdAt: doc.createdAt
  };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function createMongoAdapter(uri, { connectTimeoutMs = 4000 } = {}) {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: connectTimeoutMs,
    connectTimeoutMS: connectTimeoutMs
  });

  return {
    driver: "mongodb",
    info: uri.replace(/\/\/([^:]+):([^@]+)@/, "//$1:***@"),

    async ping() {
      return mongoose.connection.readyState === 1;
    },

    async close() {
      await mongoose.disconnect();
    },

    // ---------- USERS ----------
    async findUserByEmail(email, { includeSecret = false } = {}) {
      const q = User.findOne({ email: String(email || "").trim().toLowerCase() });
      if (includeSecret) q.select("+passwordHash");
      const doc = await q;
      return formatUser(doc, includeSecret);
    },

    async findUserById(id, { includeSecret = false } = {}) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const q = User.findById(id);
      if (includeSecret) q.select("+passwordHash");
      const doc = await q;
      return formatUser(doc, includeSecret);
    },

    async createUser({ name, email, passwordHash, targetExam = "rajyaseva2027", role = "student", bio = "" }) {
      const doc = await User.create({
        name,
        email: email.toLowerCase(),
        passwordHash,
        role,
        bio,
        targetExam,
        lastLoginAt: new Date()
      });
      await Progress.create({
        user: doc._id,
        targetExam,
        lastStudyDate: new Date().toISOString().slice(0, 10)
      });
      return formatUser(doc);
    },

    async updateUser(id, patch) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const update = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.targetExam !== undefined) update.targetExam = patch.targetExam;
      if (patch.bio !== undefined) update.bio = patch.bio;
      if (patch.passwordHash !== undefined) update.passwordHash = patch.passwordHash;
      if (patch.lastLoginAt !== undefined) update.lastLoginAt = patch.lastLoginAt;
      const doc = await User.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
      return formatUser(doc);
    },

    async deleteUser(id) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      await Progress.deleteOne({ user: id });
      await StudyNote.deleteMany({ user: id });
      const res = await User.deleteOne({ _id: id });
      return res.deletedCount > 0;
    },

    // ---------- PROGRESS ----------
    async getOrCreateProgress(userId, defaultExam = "rajyaseva2027") {
      let progress = await Progress.findOne({ user: userId });
      if (!progress) {
        progress = await Progress.create({
          user: userId,
          targetExam: defaultExam,
          lastStudyDate: new Date().toISOString().slice(0, 10)
        });
      }
      return progress.toClientJSON();
    },

    async updateProgress(userId, patch) {
      const update = { ...patch };
      if (patch.targetExam !== undefined) {
        await User.findByIdAndUpdate(userId, { targetExam: patch.targetExam });
      }
      const progress = await Progress.findOneAndUpdate(
        { user: userId },
        { $set: update, $setOnInsert: { user: userId } },
        { new: true, upsert: true, runValidators: true }
      );
      return progress.toClientJSON();
    },

    async resetProgress(userId) {
      const today = new Date().toISOString().slice(0, 10);
      const progress = await Progress.findOneAndUpdate(
        { user: userId },
        {
          $set: {
            syllabusChecked: {},
            marathiRead: {},
            englishRead: {},
            mcqHistory: {},
            bookmarks: {},
            mockResults: [],
            streakDays: 1,
            lastStudyDate: today
          }
        },
        { new: true, upsert: true }
      );
      return progress.toClientJSON();
    },

    async getLeaderboard(limit = 20) {
      const users = await User.find({}, { name: 1, targetExam: 1 }).lean();
      const progresses = await Progress.find({}).lean();
      const progMap = new Map(progresses.map((p) => [p.user.toString(), p]));

      const scored = users.map((u) => {
        const p = progMap.get(u._id.toString()) || {};
        const mcqHist = p.mcqHistory || {};
        const mcqKeys = Object.keys(mcqHist);
        const solved = mcqKeys.length;
        const correct = mcqKeys.filter((k) => mcqHist[k]?.correct).length;
        const accuracy = solved ? Math.round((correct / solved) * 100) : 0;
        const syllDone = Object.values(p.syllabusChecked || {}).filter(Boolean).length;
        const theoryDone =
          Object.values(p.marathiRead || {}).filter(Boolean).length +
          Object.values(p.englishRead || {}).filter(Boolean).length;
        const mocks = Array.isArray(p.mockResults) ? p.mockResults : [];
        const bestNet = mocks.reduce((m, x) => Math.max(m, Number(x?.net) || 0), 0);
        const streak = Number(p.streakDays) || 1;
        const points = correct * 5 + syllDone * 10 + theoryDone * 8 + mocks.length * 15 + streak * 3;
        return {
          userId: u._id.toString(),
          name: u.name,
          targetExam: u.targetExam,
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
      const docs = await ExamPattern.find({}).sort({ order: 1 }).lean();
      const map = {};
      for (const d of docs) {
        map[d.key] = {
          title: d.title,
          badge: d.badge,
          summary: d.summary,
          rows: d.rows || []
        };
      }
      return map;
    },

    async getSubjects() {
      const docs = await SubjectMeta.find({}, { _id: 0, name: 1, mr: 1, color: 1 }).sort({ order: 1 }).lean();
      return docs;
    },

    async getSyllabus({ track, search } = {}) {
      const filter = track && track !== "all" ? { track } : {};
      const docs = await SyllabusSection.find(filter).sort({ order: 1 }).lean();
      let sections = docs.map((d) => ({
        id: d.id,
        track: d.track,
        title: d.title,
        mrTitle: d.mrTitle,
        topics: d.topics || []
      }));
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
      const docs = await TheoryChapter.find({ lang }).sort({ order: 1 }).lean();
      return docs.map((d) => ({
        id: d.id,
        title: d.title,
        enSubtitle: d.enSubtitle,
        highYield: Boolean(d.highYield),
        body: d.body
      }));
    },

    async getTheoryChapterById(lang, id) {
      const d = await TheoryChapter.findOne({ lang, id }).lean();
      if (!d) return null;
      return {
        id: d.id,
        title: d.title,
        enSubtitle: d.enSubtitle,
        highYield: Boolean(d.highYield),
        body: d.body
      };
    },

    async getMcqs({ subject, diff, exam, search, customOnly, limit, offset } = {}) {
      const filter = {};
      if (subject && subject !== "All") filter.subject = subject;
      if (diff && diff !== "All") filter.diff = diff;
      if (exam && exam !== "All") {
        if (exam === "Rajyaseva" || exam === "Combine") {
          filter.exam = { $in: [exam, "Both"] };
        } else {
          filter.exam = exam;
        }
      }
      if (customOnly) filter.isCustom = true;
      if (search) {
        const rx = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ q_en: rx }, { q_mr: rx }, { topic: rx }, { subject: rx }];
      }
      const total = await Question.countDocuments(filter);
      let query = Question.find(filter).sort({ isCustom: -1, order: 1, createdAt: -1 });
      if (Number.isInteger(limit) && limit > 0) {
        query = query.skip(Number.isInteger(offset) && offset >= 0 ? offset : 0).limit(limit);
      }
      const docs = await query.lean();
      return { total, items: docs.map(formatQuestion) };
    },

    async getMcqById(id) {
      const doc = await Question.findOne({ id }).lean();
      return formatQuestion(doc);
    },

    async createMcq(data, createdBy = null) {
      const id = data.id || makeId("C");
      const last = await Question.findOne({}).sort({ order: -1 }).lean();
      const doc = await Question.create({
        id,
        subject: data.subject,
        topic: data.topic || "Custom Practice",
        diff: data.diff || "Moderate",
        exam: data.exam || "Both",
        q_en: data.q_en || "",
        q_mr: data.q_mr || "",
        opts_en: data.opts_en || [],
        opts_mr: data.opts_mr || [],
        ans: data.ans,
        exp_en: data.exp_en || "",
        exp_mr: data.exp_mr || "",
        isCustom: true,
        createdBy: createdBy && mongoose.Types.ObjectId.isValid(createdBy) ? createdBy : null,
        order: (last?.order || 0) + 1
      });
      return formatQuestion(doc);
    },

    async updateMcq(id, patch) {
      const doc = await Question.findOneAndUpdate({ id }, { $set: patch }, { new: true, runValidators: true }).lean();
      return formatQuestion(doc);
    },

    async deleteMcq(id) {
      const res = await Question.deleteOne({ id });
      return res.deletedCount > 0;
    },

    async getFlashcards({ deck } = {}) {
      const filter = deck && deck !== "All" ? { deck } : {};
      const docs = await Flashcard.find(filter).sort({ isCustom: -1, order: 1 }).lean();
      return docs.map(formatFlashcard);
    },

    async getFlashcardById(id) {
      const doc = await Flashcard.findOne({ id }).lean();
      return formatFlashcard(doc);
    },

    async createFlashcard(data, createdBy = null) {
      const id = data.id || makeId("fc");
      const last = await Flashcard.findOne({}).sort({ order: -1 }).lean();
      const doc = await Flashcard.create({
        id,
        deck: data.deck,
        front: data.front,
        back: data.back,
        isCustom: true,
        createdBy: createdBy && mongoose.Types.ObjectId.isValid(createdBy) ? createdBy : null,
        order: (last?.order || 0) + 1
      });
      return formatFlashcard(doc);
    },

    async deleteFlashcard(id) {
      const res = await Flashcard.deleteOne({ id });
      return res.deletedCount > 0;
    },

    async getContentCounts() {
      const sections = await SyllabusSection.find({}, { topics: 1 }).lean();
      const syllabusTopics = sections.reduce((acc, s) => acc + (Array.isArray(s.topics) ? s.topics.length : 0), 0);
      const [marathiChapters, englishChapters, mcqs, flashcards] = await Promise.all([
        TheoryChapter.countDocuments({ lang: "marathi" }),
        TheoryChapter.countDocuments({ lang: "english" }),
        Question.countDocuments({}),
        Flashcard.countDocuments({})
      ]);
      return {
        syllabusSections: sections.length,
        syllabusTopics,
        marathiChapters,
        englishChapters,
        mcqs,
        flashcards
      };
    },

    // ---------- STUDY NOTES ----------
    async listNotes(userId, { subject, search } = {}) {
      const filter = { user: userId };
      if (subject && subject !== "All") filter.subject = subject;
      if (search) {
        const rx = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ title: rx }, { content: rx }, { tags: rx }];
      }
      const docs = await StudyNote.find(filter).sort({ pinned: -1, updatedAt: -1 });
      return docs.map((d) => d.toClientJSON());
    },

    async getNoteById(id, userId) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await StudyNote.findOne({ _id: id, user: userId });
      return doc ? doc.toClientJSON() : null;
    },

    async createNote(userId, data) {
      const doc = await StudyNote.create({
        user: userId,
        title: data.title,
        content: data.content,
        subject: data.subject || "General",
        tags: Array.isArray(data.tags) ? data.tags : [],
        pinned: Boolean(data.pinned)
      });
      return doc.toClientJSON();
    },

    async updateNote(id, userId, patch) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await StudyNote.findOneAndUpdate(
        { _id: id, user: userId },
        { $set: patch },
        { new: true, runValidators: true }
      );
      return doc ? doc.toClientJSON() : null;
    },

    async deleteNote(id, userId) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await StudyNote.deleteOne({ _id: id, user: userId });
      return res.deletedCount > 0;
    },

    // ---------- SEEDING ----------
    async seedContent(seed, { force = false } = {}) {
      const existingMcqs = await Question.countDocuments({ isCustom: false });
      const existingSyll = await SyllabusSection.countDocuments({});
      if (!force && existingMcqs > 0 && existingSyll > 0) {
        return { seeded: false, reason: "already_populated" };
      }

      const patternOps = Object.entries(seed.EXAM_PATTERNS || {}).map(([key, val], order) => ({
        updateOne: {
          filter: { key },
          update: { $set: { key, title: val.title, badge: val.badge || "", summary: val.summary || "", rows: val.rows || [], order } },
          upsert: true
        }
      }));
      if (patternOps.length) await ExamPattern.bulkWrite(patternOps);

      const subjOps = (seed.SUBJECT_META || []).map((s, order) => ({
        updateOne: {
          filter: { name: s.name },
          update: { $set: { name: s.name, mr: s.mr || "", color: s.color || "var(--chart-1)", order } },
          upsert: true
        }
      }));
      if (subjOps.length) await SubjectMeta.bulkWrite(subjOps);

      const syllOps = (seed.SYLLABUS_SECTIONS || []).map((s, order) => ({
        updateOne: {
          filter: { id: s.id },
          update: { $set: { id: s.id, track: s.track, title: s.title, mrTitle: s.mrTitle || "", topics: s.topics || [], order } },
          upsert: true
        }
      }));
      if (syllOps.length) await SyllabusSection.bulkWrite(syllOps);

      const theoryOps = [
        ...(seed.MARATHI_THEORY || []).map((ch, order) => ({ ...ch, lang: "marathi", order })),
        ...(seed.ENGLISH_THEORY || []).map((ch, order) => ({ ...ch, lang: "english", order }))
      ].map((ch) => ({
        updateOne: {
          filter: { id: ch.id },
          update: { $set: { id: ch.id, lang: ch.lang, title: ch.title, enSubtitle: ch.enSubtitle || "", highYield: Boolean(ch.highYield), body: ch.body, order: ch.order } },
          upsert: true
        }
      }));
      if (theoryOps.length) await TheoryChapter.bulkWrite(theoryOps);

      const mcqOps = (seed.MCQ_BANK || []).map((q, order) => ({
        updateOne: {
          filter: { id: q.id },
          update: { $set: { ...q, isCustom: false, order } },
          upsert: true
        }
      }));
      if (mcqOps.length) await Question.bulkWrite(mcqOps);

      const fcOps = (seed.FLASHCARDS || []).map((fc, order) => {
        const id = `fc-${String(order + 1).padStart(3, "0")}`;
        return {
          updateOne: {
            filter: { id },
            update: { $set: { id, deck: fc.deck, front: fc.front, back: fc.back, isCustom: false, order } },
            upsert: true
          }
        };
      });
      if (fcOps.length) await Flashcard.bulkWrite(fcOps);

      return { seeded: true, counts: await this.getContentCounts() };
    }
  };
}

module.exports = { createMongoAdapter };
