const mongoose = require("mongoose");

const studyNoteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, "Note title is required"],
      trim: true,
      maxlength: [160, "Title cannot exceed 160 characters"]
    },
    content: {
      type: String,
      required: [true, "Note content is required"],
      maxlength: [10000, "Note content cannot exceed 10,000 characters"]
    },
    subject: {
      type: String,
      trim: true,
      default: "General",
      maxlength: [60, "Subject cannot exceed 60 characters"]
    },
    tags: {
      type: [String],
      default: []
    },
    pinned: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

studyNoteSchema.methods.toClientJSON = function toClientJSON() {
  return {
    id: this._id.toString(),
    userId: this.user.toString(),
    title: this.title,
    content: this.content,
    subject: this.subject,
    tags: Array.isArray(this.tags) ? this.tags : [],
    pinned: Boolean(this.pinned),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

module.exports = mongoose.model("StudyNote", studyNoteSchema);
