const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const Design = require("../models/Design");
const DesignCategory = require("../models/DesignCategory");
const DesignTemplate = require("../models/DesignTemplate");
const DesignTemplateBookmark = require("../models/DesignTemplateBookmark");
const { protect } = require("../middleware/auth");

// --- Configuration ---
const BASE_DIR = path.join(process.cwd(), "uploads", "designs");

// --- Helper Functions ---
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function saveDesignPreview(buffer, userId) {
  const dir = path.join(BASE_DIR, "previews");
  ensureDir(dir);
  const filename = `${userId}_${Date.now()}.png`;
  const filepath = path.join(dir, filename);
  fs.writeFileSync(filepath, buffer);
  return {
    filename: filename,
    imageUrl: `/uploads/designs/previews/${filename}`,
    absolutePath: filepath,
  };
}

function deleteDesignPreview(previewUrl) {
  if (!previewUrl) return;
  try {
    const filename = previewUrl.split("/").pop();
    const filepath = path.join(BASE_DIR, "previews", filename);
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
  } catch (err) {
    console.error("Failed to delete local preview:", err);
  }
}

// --- Routes ---

// @route   POST /api/design/create
router.post("/create", protect, async (req, res) => {
  const { title, designJson, previewBase64 } = req.body;
  if (!title || !designJson || !previewBase64) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }

  try {
    const base64Data = previewBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");
    const savedImage = await saveDesignPreview(buffer, req.user.id);

    const design = await Design.create({
      userId: req.user.id,
      title,
      designJson,
      previewUrl: savedImage.imageUrl,
    });

    res.status(201).json({
      success: true,
      message: "Design created",
      designId: design._id,
      previewUrl: design.previewUrl,
    });
  } catch (err) {
    console.error("Create failed:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   PUT /api/design/update/:id
router.put("/update/:id", protect, async (req, res) => {
  const { title, designJson, previewBase64 } = req.body;

  try {
    const design = await Design.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });
    if (!design) return res.status(404).json({ message: "Design not found" });

    // Handle Image Update
    if (previewBase64) {
      if (design.previewUrl) deleteDesignPreview(design.previewUrl);

      const base64Data = previewBase64.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");
      const savedImage = await saveDesignPreview(buffer, req.user.id);
      design.previewUrl = savedImage.imageUrl;
    }

    if (title) design.title = title;
    if (designJson) design.designJson = designJson;

    await design.save();

    res.json({
      success: true,
      message: "Design updated",
      designId: design._id,
      previewUrl: design.previewUrl,
    });
  } catch (err) {
    console.error("Update failed:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   GET /api/design/list
router.get("/list", protect, async (req, res) => {
  try {
    const designs = await Design.find({ userId: req.user.id })
      .select("_id title previewUrl updatedAt")
      .sort({ updatedAt: -1 });
    res.json(designs);
  } catch (err) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
});



// @route   DELETE /api/design/:id
router.delete("/:id", protect, async (req, res) => {
  try {
    const design = await Design.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });
    if (!design) return res.status(404).json({ message: "Not found" });
    if (design.previewUrl) deleteDesignPreview(design.previewUrl);
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// Create a simple in-memory cache dictionary
const templatesCache = new Map();
// Set Cache Time-To-Live (TTL) to 24 hours (in milliseconds)
const CACHE_TTL = 1000 * 60 * 60 * 24;

// @route   GET /api/design/templates/polotno
router.get("/templates/polotno", async (req, res) => {
  try {
    const { query = "", page = "0" } = req.query;

    // 1. Create a unique cache key based on the search query and page number
    const cacheKey = `polotno_${query.toLowerCase()}_${page}`;

    // 2. Check if we already have this data saved in memory
    if (templatesCache.has(cacheKey)) {
      const cachedData = templatesCache.get(cacheKey);

      // If the cache hasn't expired yet, return it immediately without calling Polotno
      if (Date.now() - cachedData.timestamp < CACHE_TTL) {
        console.log(`[CACHE HIT] Returning templates for: ${cacheKey}`);
        return res.json({ success: true, ...cachedData.data });
      } else {
        // Clear expired cache
        templatesCache.delete(cacheKey);
      }
    }

    console.log(
      `[CACHE MISS] Fetching fresh templates from Polotno for: ${cacheKey}`,
    );

    // 3. If no cache exists, fetch from Polotno
    const key = process.env.POLOTNO_API_KEY;
    let url = `https://api.polotno.com/api/get-templates?key=${key}`;
    if (query) url += `&query=${encodeURIComponent(query)}`;
    if (page) url += `&page=${page}`;

    const response = await axios.get(url);
    
    let items = response.data.items || [];

    // 4. Run the deduplication logic (Commented out as requested)
    /*
    const seenBaseTemplates = new Set();
    const uniqueItems = items.filter((item) => {
      if (!item.json) return true;
      const baseName = item.json.replace(/-(story|square|banner|portrait|landscape)\.json$/i, "");
      if (seenBaseTemplates.has(baseName)) return false;
      seenBaseTemplates.add(baseName);
      return true;
    });
    */

    // Bypass the filter and use all items directly
    const uniqueItems = items;

    // 5. Format the final response payload
    const finalPayload = {
      ...response.data,
      items: uniqueItems,
    };

    // 6. Save the fresh data to our in-memory cache
    templatesCache.set(cacheKey, {
      timestamp: Date.now(),
      data: finalPayload,
    });

    // 7. Send the response
    res.json({ success: true, ...finalPayload });
  } catch (err) {
    console.error("Polotno templates proxy error:", err.message);
    res
      .status(500)
      .json({ success: false, error: "Failed to fetch templates" });
  }
});

// @route   POST /api/design/templates/clone
router.post("/templates/clone", protect, async (req, res) => {
  const { projectName, jsonUrl, previewUrl } = req.body;
  if (!projectName || !jsonUrl) {
    return res.status(400).json({ success: false, message: "Missing fields" });
  }

  try {
    const response = await axios.get(jsonUrl, { timeout: 10000 });
    const designJson = response.data || {};

    const design = await Design.create({
      userId: req.user.id,
      title: projectName,
      designJson,
      previewUrl: previewUrl || "/uploads/designs/previews/placeholder.png",
    });

    res.status(201).json({
      success: true,
      data: design,
    });
  } catch (err) {
    console.error("Polotno clone error:", err.message);
    res
      .status(500)
      .json({ success: false, message: "Failed to clone template" });
  }
});

// =========================================================================
// DESIGN CATEGORIES & TEMPLATES (EXPLORE & BOOKMARKS)
// =========================================================================

// @route   GET /api/design/categories
// @desc    Get all active design categories
router.get("/categories", async (req, res) => {
  try {
    const categories = await DesignCategory.find({ isActive: true }).sort({
      order: 1,
      createdAt: 1,
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    console.error("Get categories error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   GET /api/design/templates
// @desc    Get templates with pagination (page & limit)
router.get("/templates", async (req, res) => {
  try {
    const { category, popular, search, page = 1, limit = 100 } = req.query;
    const filter = { isActive: true };
    if (category && category !== "all" && category !== "popular") {
      filter.categorySlug = category.toLowerCase();
    }
    if (popular === "true" || category === "popular") {
      filter.isPopular = true;
    }
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { searchQuery: { $regex: search, $options: "i" } },
      ];
    }
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;
    const total = await DesignTemplate.countDocuments(filter);
    const templates = await DesignTemplate.find(filter)
      .populate("categoryId", "name slug icon")
      .sort({ order: 1, createdAt: 1 })
      .skip(skip)
      .limit(limitNum);
    res.json({
      success: true,
      total,
      page: pageNum,
      limit: limitNum,
      hasMore: skip + templates.length < total,
      count: templates.length,
      data: templates,
    });
  } catch (err) {
    console.error("Get templates error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});
// @route   GET /api/design/templates/grouped
// @desc    Get templates grouped by category for Explore tab
router.get("/templates/grouped", async (req, res) => {
  try {
    const categories = await DesignCategory.find({ isActive: true }).sort({
      order: 1,
    });
    const templates = await DesignTemplate.find({ isActive: true }).sort({
      order: 1,
    });
    const grouped = [];
    const popularTemplates = templates.filter((t) => t.isPopular);
    if (popularTemplates.length > 0) {
      grouped.push({
        category: { name: "Popular", slug: "popular", icon: "star" },
        totalCount: popularTemplates.length,
        templates: popularTemplates.slice(0, 10),
      });
    }
    for (const cat of categories) {
      const catTemplates = templates.filter(
        (t) =>
          t.categorySlug === cat.slug ||
          (t.categoryId && t.categoryId.toString() === cat._id.toString())
      );
      if (catTemplates.length > 0) {
        grouped.push({
          category: cat,
          totalCount: catTemplates.length,
          templates: catTemplates.slice(0, 10),
        });
      }
    }
    res.json({ success: true, data: grouped });
  } catch (err) {
    console.error("Get grouped templates error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   GET /api/design/bookmarks
// @desc    Get logged-in user's bookmarked templates
router.get("/bookmarks", protect, async (req, res) => {
  try {
    const bookmarks = await DesignTemplateBookmark.find({
      userId: req.user.id,
    })
      .populate("templateId")
      .sort({ createdAt: -1 });

    const templates = bookmarks
      .filter((b) => b.templateId && b.templateId.isActive)
      .map((b) => b.templateId);

    res.json({ success: true, count: templates.length, data: templates });
  } catch (err) {
    console.error("Get bookmarks error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   POST /api/design/bookmarks/toggle
// @desc    Add or remove bookmark for a template
router.post("/bookmarks/toggle", protect, async (req, res) => {
  const { templateId } = req.body;
  if (!templateId) {
    return res.status(400).json({ success: false, message: "Template ID is required" });
  }

  try {
    const existing = await DesignTemplateBookmark.findOne({
      userId: req.user.id,
      templateId,
    });

    if (existing) {
      await DesignTemplateBookmark.deleteOne({ _id: existing._id });
      return res.json({
        success: true,
        bookmarked: false,
        message: "Bookmark removed",
      });
    } else {
      await DesignTemplateBookmark.create({
        userId: req.user.id,
        templateId,
      });
      return res.json({
        success: true,
        bookmarked: true,
        message: "Bookmark added",
      });
    }
  } catch (err) {
    console.error("Toggle bookmark error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// @route   GET /api/design/bookmarks/ids
// @desc    Get only template IDs bookmarked by user (for fast sync/icons)
router.get("/bookmarks/ids", protect, async (req, res) => {
  try {
    const bookmarks = await DesignTemplateBookmark.find({
      userId: req.user.id,
    }).select("templateId");

    const ids = bookmarks.map((b) => b.templateId.toString());
    res.json({ success: true, data: ids });
  } catch (err) {
    console.error("Get bookmark IDs error:", err);
    res.status(500).json({ success: false, message: "Server Error" });
  }
});

// =========================================================================
// ADMIN CRUD ROUTES FOR CATEGORIES & TEMPLATES
// =========================================================================

// @route   POST /api/design/admin/categories
// @desc    Create new design category (Admin)
router.post("/admin/categories", protect, async (req, res) => {
  try {
    const { name, slug, icon, order, isActive } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: "Name is required" });
    }
    const finalSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const category = await DesignCategory.create({
      name,
      slug: finalSlug,
      icon: icon || "",
      order: order !== undefined ? order : 0,
      isActive: isActive !== undefined ? isActive : true,
    });
    res.status(201).json({ success: true, data: category });
  } catch (err) {
    console.error("Create category error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/design/admin/categories/:id
// @desc    Update design category (Admin)
router.put("/admin/categories/:id", protect, async (req, res) => {
  try {
    const category = await DesignCategory.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true }
    );
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, data: category });
  } catch (err) {
    console.error("Update category error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/design/admin/categories/:id
// @desc    Delete design category (Admin)
router.delete("/admin/categories/:id", protect, async (req, res) => {
  try {
    const category = await DesignCategory.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, message: "Category deleted" });
  } catch (err) {
    console.error("Delete category error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/design/admin/templates
// @desc    Get all templates with pagination and search (Admin)
router.get("/admin/templates", protect, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const search = req.query.search || "";
    const category = req.query.category || "";

    const query = {};
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { searchQuery: { $regex: search, $options: "i" } },
      ];
    }
    if (category && category !== "all") {
      query.categorySlug = category.toLowerCase();
    }

    const total = await DesignTemplate.countDocuments(query);
    const templates = await DesignTemplate.find(query)
      .populate("categoryId", "name slug icon")
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ order: 1, createdAt: -1 });

    res.json({
      success: true,
      data: templates,
      pagination: { current: page, pages: Math.ceil(total / limit), total },
    });
  } catch (err) {
    console.error("Admin get templates error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   POST /api/design/admin/templates
// @desc    Create new template (Admin)
router.post("/admin/templates", protect, async (req, res) => {
  try {
    const {
      title,
      categoryId,
      categorySlug,
      width,
      height,
      unit,
      searchQuery,
      thumbnailUrl,
      description,
      isPopular,
      order,
      isActive,
    } = req.body;

    if (!title || !categorySlug) {
      return res.status(400).json({
        success: false,
        message: "Title and Category are required",
      });
    }

    const template = await DesignTemplate.create({
      title,
      categoryId: categoryId || null,
      categorySlug: categorySlug.toLowerCase(),
      width: Number(width) || 1080,
      height: Number(height) || 1080,
      unit: unit || "px",
      searchQuery: searchQuery || title.toLowerCase(),
      thumbnailUrl: thumbnailUrl || "",
      description: description || "",
      isPopular: isPopular === true || isPopular === "true",
      order: order !== undefined ? Number(order) : 0,
      isActive: isActive !== undefined ? isActive : true,
    });

    res.status(201).json({ success: true, data: template });
  } catch (err) {
    console.error("Create template error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/design/admin/templates/:id
// @desc    Update template (Admin)
router.put("/admin/templates/:id", protect, async (req, res) => {
  try {
    const template = await DesignTemplate.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true }
    );
    if (!template) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }
    res.json({ success: true, data: template });
  } catch (err) {
    console.error("Update template error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   DELETE /api/design/admin/templates/:id
// @desc    Delete template (Admin)
router.delete("/admin/templates/:id", protect, async (req, res) => {
  try {
    const template = await DesignTemplate.findByIdAndDelete(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }
    res.json({ success: true, message: "Template deleted" });
  } catch (err) {
    console.error("Delete template error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});
// @route   GET /api/design/:id
router.get("/:id", protect, async (req, res) => {
  try {
    const design = await Design.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });
    if (!design) return res.status(404).json({ message: "Not found" });
    res.json(design.designJson);
  } catch (err) {
    res.status(500).json({ success: false, message: "Server Error" });
  }
});
module.exports = router;
