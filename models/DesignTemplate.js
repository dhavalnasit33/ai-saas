const mongoose = require("mongoose");

const designTemplateSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DesignCategory",
      required: false,
    },
    categorySlug: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    width: {
      type: Number,
      required: true,
      default: 1080,
    },
    height: {
      type: Number,
      required: true,
      default: 1080,
    },
    unit: {
      type: String,
      default: "px",
    },
    searchQuery: {
      type: String,
      default: "",
      trim: true,
    },
    thumbnailUrl: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    isPopular: {
      type: Boolean,
      default: false,
      index: true,
    },
    order: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("DesignTemplate", designTemplateSchema);
