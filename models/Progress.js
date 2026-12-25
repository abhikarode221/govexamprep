const mongoose = require("mongoose");

const mockResultSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    subject: { type: String, required: true },
    total: { type: Number, required: true },
    correct: { type: Number, required: true },
    wrong: { type: Number, required: true },
    skipped: { type: Number, required: true },
    net: { type: Number, required: true },
    negMarking: { type: Boolean, default: true }
  },
  { _id: false }
);

const progressSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true
    },
    lang: {
      type: String,
      enum: ["both", "en", "mr"],
      default: "both"
    },
    targetExam: {
      type: String,
      enum: ["rajyaseva2027", "rajyaseva2026", "combine"],
      default: "rajyaseva2027"
    },
    syllabusChecked: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    marathiRead: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    englishRead: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    mcqHistory: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    bookmarks: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    mockResults: { type: [mockResultSchema], default: [] },
    streakDays: { type: Number, default: 1, min: 1 },
    lastStudyDate: {
      type: String,
      default: () => new Date().toISOString().slice(0, 10)
    }
  },
  { timestamps: true, minimize: false }
);

progressSchema.methods.toClientJSON = function toClientJSON() {
  return {
    lang: this.lang || "both",
    targetExam: this.targetExam || "rajyaseva2027",
    syllabusChecked: this.syllabusChecked || {},
    marathiRead: this.marathiRead || {},
    englishRead: this.englishRead || {},
    mcqHistory: this.mcqHistory || {},
    bookmarks: this.bookmarks || {},
    mockResults: Array.isArray(this.mockResults) ? this.mockResults : [],
    streakDays: this.streakDays || 1,
    lastStudyDate: this.lastStudyDate || new Date().toISOString().slice(0, 10),
    updatedAt: this.updatedAt
  };
};

module.exports = mongoose.model("Progress", progressSchema);
