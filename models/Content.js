const mongoose = require("mongoose");

const examPatternSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    badge: { type: String, default: "" },
    summary: { type: String, default: "" },
    rows: { type: [mongoose.Schema.Types.Mixed], default: [] },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const syllabusSectionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    track: { type: String, required: true, index: true },
    title: { type: String, required: true },
    mrTitle: { type: String, default: "" },
    topics: { type: [mongoose.Schema.Types.Mixed], default: [] },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const theoryChapterSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    lang: { type: String, enum: ["marathi", "english"], required: true, index: true },
    title: { type: String, required: true },
    enSubtitle: { type: String, default: "" },
    highYield: { type: Boolean, default: false },
    body: { type: String, required: true },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const questionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    subject: { type: String, required: true, index: true },
    topic: { type: String, default: "General" },
    diff: { type: String, enum: ["Easy", "Moderate", "Hard"], default: "Moderate", index: true },
    exam: { type: String, enum: ["Both", "Rajyaseva", "Combine"], default: "Both", index: true },
    q_en: { type: String, default: "" },
    q_mr: { type: String, default: "" },
    opts_en: { type: [String], default: [] },
    opts_mr: { type: [String], default: [] },
    ans: { type: Number, required: true, min: 0, max: 3 },
    exp_en: { type: String, default: "" },
    exp_mr: { type: String, default: "" },
    isCustom: { type: Boolean, default: false, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const flashcardSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    deck: { type: String, required: true, index: true },
    front: { type: String, required: true },
    back: { type: String, required: true },
    isCustom: { type: Boolean, default: false, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const subjectMetaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    mr: { type: String, default: "" },
    color: { type: String, default: "var(--chart-1)" },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

module.exports = {
  ExamPattern: mongoose.model("ExamPattern", examPatternSchema),
  SyllabusSection: mongoose.model("SyllabusSection", syllabusSectionSchema),
  TheoryChapter: mongoose.model("TheoryChapter", theoryChapterSchema),
  Question: mongoose.model("Question", questionSchema),
  Flashcard: mongoose.model("Flashcard", flashcardSchema),
  SubjectMeta: mongoose.model("SubjectMeta", subjectMetaSchema)
};
