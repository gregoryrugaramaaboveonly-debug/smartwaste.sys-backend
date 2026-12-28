const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const { protect, requireRole } = require("../middleware/authMiddleware");
const WasteReport = require("../models/WasteReport");
const User = require("../models/User");

// Helper to get the current user name or id from auth middleware
const getActor = (req) => {
  if (!req.user) return "Admin";
  return req.user._id || req.user.id || req.user.name || "Admin";
};

// Helper to clean and normalize the issue type text
const cleanIssueType = (value) => {
  if (!value || typeof value !== "string") return "";
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  // Capitalize first letter of each word for consistency
  return trimmed
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
};

// Helper to clean the description text
const cleanDescription = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.trim();
};

// PUBLIC ROUTES

// Fetch reports for the public map
router.get("/public", async (req, res) => {
  try {
    const reports = await WasteReport.find();
    const publicReports = reports.map((r) => {
      const report = r.toObject();
      if (report.is_anonymous) {
        report.reporter_name = "Anonymous Citizen";
      }
      delete report.reporter_email;
      delete report.reporter_user_id;
      delete report.reporter_role;
      return report;
    });
    res.json(publicReports);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch public reports" });
  }
});

// Public submission
router.post("/public", async (req, res) => {
  try {
    const { point_id, issue_type, description, reporter_name, is_anonymous, lat, lng } = req.body;

    const normalizedIssueType = cleanIssueType(issue_type);
    const normalizedDescription = cleanDescription(description);

    if (!normalizedIssueType) {
      return res.status(400).json({ error: "Issue type is required" });
    }

    let reporterUserId = null;
    let reporterEmail = null;
    let reporterRole = null;
    let finalReporterName = is_anonymous ? "Anonymous Citizen" : (reporter_name || "Unknown Citizen");

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId);
        if (user) {
          reporterUserId = user._id;
          reporterEmail = user.email;
          reporterRole = user.role;
          if (!is_anonymous) {
            finalReporterName = user.name;
          }
        }
      } catch (tokenErr) {
        console.log("Optional token verification failed:", tokenErr.message);
      }
    }

    const count = await WasteReport.countDocuments();
    const newId = `RPT${100 + count + 1}`;

    const newReport = new WasteReport({
      _id: newId,
      point_id,
      issue_type: normalizedIssueType,
      description: normalizedDescription,
      reporter_name: finalReporterName,
      reporter_user_id: reporterUserId,
      reporter_email: reporterEmail,
      reporter_role: reporterRole,
      is_anonymous: is_anonymous || false,
      reported_at: new Date(),
      priority: "Medium",
      status: "Pending",
      upvotes: 0,
      status_note: "",
      location: {
        lat: typeof lat === "number" ? lat : (lat ? Number(lat) : null),
        lng: typeof lng === "number" ? lng : (lng ? Number(lng) : null),
      },
    });

    await newReport.save();
    res.status(201).json(newReport);
  } catch (err) {
    console.log("PUBLIC REPORT SUBMIT ERROR:", err);
    res.status(500).json({ error: "Failed to submit report" });
  }
});

// Public Upvote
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

// ADMIN ROUTES

// GET for Admin Dashboard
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
      issue_type: cleanIssueType(req.body.issue_type),
      description: cleanDescription(req.body.description),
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

// Admin Assign or Re-Assign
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
router.patch("/:id/status", protect, requireRole("admin"), async (req, res) => {
  try {
    const { status, status_note } = req.body;

    if (!["Pending", "Assigned", "Resolved"].includes(status)) {
      return res.status(400).json({ error: "Invalid report status" });
    }

    const updateData = { status };

    if (typeof status_note === "string") {
      updateData.status_note = status_note;
    }

    if (status === "Resolved") {
      updateData.resolved_at = new Date();
      updateData.resolved_by = getActor(req);
    } else {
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