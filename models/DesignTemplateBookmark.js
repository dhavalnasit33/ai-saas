const mongoose = require("mongoose");

const designTemplateBookmarkSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DesignTemplate",
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate bookmarks for the same user and template
designTemplateBookmarkSchema.index({ userId: 1, templateId: 1 }, { unique: true });

module.exports = mongoose.model(
  "DesignTemplateBookmark",
  designTemplateBookmarkSchema
);
