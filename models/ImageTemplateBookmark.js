const mongoose = require("mongoose");

const imageTemplateBookmarkSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    templateId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate bookmarks for the same user and template
imageTemplateBookmarkSchema.index({ userId: 1, templateId: 1 }, { unique: true });

module.exports = mongoose.model("ImageTemplateBookmark", imageTemplateBookmarkSchema);

