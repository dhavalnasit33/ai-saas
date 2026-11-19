const express = require("express");
const router = express.Router();
const ImageTemplateBookmark = require("../models/ImageTemplateBookmark");
const { protect } = require("../middleware/auth");

// -------------------------------------------------------------
// GET /api/image-template-bookmarks
// Returns list of bookmarked templateIds for the logged-in user
// -------------------------------------------------------------
router.get("/", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const bookmarks = await ImageTemplateBookmark.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    const templateIds = bookmarks.map((b) => b.templateId);

    return res.status(200).json({
      success: true,
      data: templateIds,
      items: bookmarks,
    });
  } catch (error) {
    console.error("Error fetching image template bookmarks:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch image template bookmarks",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// POST /api/image-template-bookmarks/toggle
// Toggles bookmark status for a given templateId
// -------------------------------------------------------------
router.post("/toggle", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { templateId } = req.body;

    if (!templateId) {
      return res.status(400).json({
        success: false,
        message: "templateId is required",
      });
    }

    const existing = await ImageTemplateBookmark.findOne({
      userId,
      templateId,
    });

    if (existing) {
      await ImageTemplateBookmark.deleteOne({ _id: existing._id });
      return res.status(200).json({
        success: true,
        isBookmarked: false,
        templateId,
        message: "Bookmark removed",
      });
    } else {
      const created = await ImageTemplateBookmark.create({
        userId,
        templateId,
      });
      return res.status(201).json({
        success: true,
        isBookmarked: true,
        templateId,
        bookmark: created,
        message: "Bookmark added",
      });
    }
  } catch (error) {
    console.error("Error toggling image template bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to toggle image template bookmark",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// POST /api/image-template-bookmarks
// Explicit Add
// -------------------------------------------------------------
router.post("/", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { templateId } = req.body;

    if (!templateId) {
      return res.status(400).json({
        success: false,
        message: "templateId is required",
      });
    }

    const bookmark = await ImageTemplateBookmark.findOneAndUpdate(
      { userId, templateId },
      { userId, templateId },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(201).json({
      success: true,
      data: bookmark,
      message: "Image template bookmarked successfully",
    });
  } catch (error) {
    console.error("Error saving image template bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save image template bookmark",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// DELETE /api/image-template-bookmarks/:templateId
// Explicit Delete
// -------------------------------------------------------------
router.delete("/:templateId", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { templateId } = req.params;

    const result = await ImageTemplateBookmark.findOneAndDelete({
      userId,
      templateId,
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Bookmark not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Bookmark removed successfully",
    });
  } catch (error) {
    console.error("Error deleting image template bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete image template bookmark",
      error: error.message,
    });
  }
});

module.exports = router;

