const express = require("express");
const router = express.Router();
const { protect, requireRole } = require("../middleware/authMiddleware");
const WasteReport = require("../models/WasteReport");

// Helper to get the current user name/id from auth middleware
const getActor = (req) => {
  if (!req.user) return "Admin";
  return req.user._id || req.user.id || req.user.name || "Admin";
};

// PUBLIC ROUTES (No login required, for the Citizen Map)

// Fetch reports for the public map (hides anonymous names)
router.get("/public", async (req, res) => {
  try {
    const reports = await WasteReport.find();
    const publicReports = reports.map((r) => {
      const report = r.toObject();
      if (report.is_anonymous) {
        report.reporter_name = "Anonymous Citizen";
      }
      return report;
    });
    res.json(publicReports);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch public reports" });
  }
});

// Public submission (Citizens reporting issues)
router.post("/public", async (req, res) => {
  try {
    const { point_id, issue_type, description, reporter_name, is_anonymous } = req.body;

    const count = await WasteReport.countDocuments();
    const newId = `RPT${100 + count + 1}`;

    const newReport = new WasteReport({
      _id: newId,
      point_id,
      issue_type,
      description,
      reporter_name: is_anonymous ? "Anonymous Citizen" : (reporter_name || "Unknown Citizen"),
      is_anonymous: is_anonymous || false,
      reported_at: new Date(),
      priority: "Medium",
      status: "Pending",
      upvotes: 0,
      status_note: "",
    });

    await newReport.save();
    res.status(201).json(newReport);
  } catch (err) {
    res.status(500).json({ error: "Failed to submit report" });
  }
});

// Public Upvote ("Me Too" Button)
router.patch("/public/:id/upvote", async (req, res) => {
  try {
    const report = await WasteReport.findById(req.params.id);
    if (!report) return res.status(404).json({ error: "Report not found" });

    report.upvotes = (report.upvotes || 0) + 1;
    await report.save();

    res.json(report);
  } catch (err) {
    res.status(500).json({ error: "Failed to upvote" });
  }
});

// ADMIN ROUTES (Login required)

// GET for Admin Dashboard (sees real names)
router.get("/", protect, async (req, res) => {
  try {
    const reports = await WasteReport.find();
    res.json(reports);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

// Admin Create
router.post("/", protect, requireRole("admin"), async (req, res) => {
  try {
    const count = await WasteReport.countDocuments();
    const newId = `RPT${100 + count + 1}`;

    const newReport = new WasteReport({
      _id: newId,
      ...req.body,
      reported_at: new Date(),
      status: "Pending",
      upvotes: 0,
      status_note: req.body.status_note || "",
    });
    await newReport.save();
    res.status(201).json(newReport);
  } catch (err) {
    res.status(500).json({ error: "Failed to create report" });
  }
});

// Admin Assign / Re-Assign
router.patch("/:id/assign", protect, requireRole("admin", "dispatcher"), async (req, res) => {
  try {
    const { team_id, status_note } = req.body;
    const updateData = {
      status: "Assigned",
      assigned_team_id: team_id,
    };

    if (typeof status_note === "string") {
      updateData.status_note = status_note;
    }

    const updatedReport = await WasteReport.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    );

    if (!updatedReport) return res.status(404).json({ error: "Report not found" });

    res.json(updatedReport);
  } catch (err) {
    res.status(500).json({ error: "Failed to assign team" });
  }
});

// Admin Manual Status Override
// Allows an admin to manually change status and add/edit the explanation note
router.patch("/:id/status", protect, requireRole("admin"), async (req, res) => {
  try {
    const { status, status_note } = req.body;

    if (!["Pending", "Assigned", "Resolved"].includes(status)) {
      return res.status(400).json({ error: "Invalid report status" });
    }

    const updateData = { status };

    // Save editable explanation note if provided
    if (typeof status_note === "string") {
      updateData.status_note = status_note;
    }

    // Record resolution timestamp and actor when resolving
    if (status === "Resolved") {
      updateData.resolved_at = new Date();
      updateData.resolved_by = getActor(req);
    } else {
      // Clear resolution info if moved back from Resolved
      updateData.resolved_at = null;
      updateData.resolved_by = null;
    }

    const updatedReport = await WasteReport.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    );

    if (!updatedReport) return res.status(404).json({ error: "Report not found" });

    res.json(updatedReport);
  } catch (err) {
    res.status(500).json({ error: "Failed to update report status" });
  }
});

// Admin Delete
router.delete("/:id", protect, requireRole("admin"), async (req, res) => {
  try {
    await WasteReport.findByIdAndDelete(req.params.id);
    res.json({ message: "Report deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete report" });
  }
});

module.exports = router;