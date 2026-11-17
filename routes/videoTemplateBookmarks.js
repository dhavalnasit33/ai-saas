const express = require("express");
const router = express.Router();
const VideoTemplateBookmark = require("../models/VideoTemplateBookmark");
const { protect } = require("../middleware/auth");

// -------------------------------------------------------------
// GET /api/video-template-bookmarks
// Returns list of bookmarked templateIds for the logged-in user
// -------------------------------------------------------------
router.get("/", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const bookmarks = await VideoTemplateBookmark.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    const templateIds = bookmarks.map((b) => b.templateId);

    return res.status(200).json({
      success: true,
      data: templateIds,
      items: bookmarks,
    });
  } catch (error) {
    console.error("Error fetching video template bookmarks:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch video template bookmarks",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// POST /api/video-template-bookmarks/toggle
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

    const existing = await VideoTemplateBookmark.findOne({
      userId,
      templateId,
    });

    if (existing) {
      await VideoTemplateBookmark.deleteOne({ _id: existing._id });
      return res.status(200).json({
        success: true,
        isBookmarked: false,
        templateId,
        message: "Bookmark removed",
      });
    } else {
      const created = await VideoTemplateBookmark.create({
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
    console.error("Error toggling video template bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to toggle video template bookmark",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// POST /api/video-template-bookmarks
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

    const bookmark = await VideoTemplateBookmark.findOneAndUpdate(
      { userId, templateId },
      { userId, templateId },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      isBookmarked: true,
      data: bookmark,
    });
  } catch (error) {
    console.error("Error saving bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save bookmark",
      error: error.message,
    });
  }
});

// -------------------------------------------------------------
// DELETE /api/video-template-bookmarks/:templateId
// Explicit Delete
// -------------------------------------------------------------
router.delete("/:templateId", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { templateId } = req.params;

    await VideoTemplateBookmark.findOneAndDelete({
      userId,
      templateId,
    });

    return res.status(200).json({
      success: true,
      isBookmarked: false,
      message: "Bookmark deleted",
    });
  } catch (error) {
    console.error("Error deleting bookmark:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete bookmark",
      error: error.message,
    });
  }
});

module.exports = router;

