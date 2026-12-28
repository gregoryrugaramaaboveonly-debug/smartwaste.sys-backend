const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const { protect, requireRole } = require("../middleware/authMiddleware");
const WasteReport = require("../models/WasteReport");
const User = require("../models/User");

// Helper to get the current user name/id from auth middleware
const getActor = (req) => {
  if (!req.user) return "Admin";
  return req.user._id || req.user.id || req.user.name || "Admin";
};

// PUBLIC ROUTES (No login required, for the Citizen Map)

// Fetch reports for the public map (hides anonymous names and private contact info)
router.get("/public", async (req, res) => {
  try {
    const reports = await WasteReport.find();
    const publicReports = reports.map((r) => {
      const report = r.toObject();
      if (report.is_anonymous) {
        report.reporter_name = "Anonymous Citizen";
      }
      // Hide private citizen contact info from public view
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

// Public submission (Citizens reporting issues)
router.post("/public", async (req, res) => {
  try {
    const { point_id, issue_type, description, reporter_name, is_anonymous, lat, lng } = req.body;

    let reporterUserId = null;
    let reporterEmail = null;
    let reporterRole = null;
    let finalReporterName = is_anonymous ? "Anonymous Citizen" : (reporter_name || "Unknown Citizen");

    // Check if the citizen is logged in by looking at the Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Look up the user in the database for full details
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
        // If token is invalid or expired, fall back to non-logged-in behavior
        console.log("Optional token verification failed:", tokenErr.message);
      }
    }

    const count = await WasteReport.countDocuments();
    const newId = `RPT${100 + count + 1}`;

    const newReport = new WasteReport({
      _id: newId,
      point_id,
      issue_type,
      description,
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

// GET for Admin Dashboard (sees real names and full citizen details)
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