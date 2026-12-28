const express = require("express");
const router = express.Router();
const { protect, requireRole } = require("../middleware/authMiddleware");
const CollectionSchedule = require("../models/CollectionSchedule");
const WasteReport = require("../models/WasteReport");
const CollectionPoint = require("../models/CollectionPoint");

// GET all schedules
router.get("/", protect, async (req, res) => {
  try {
    const schedules = await CollectionSchedule.find();
    res.json(schedules);
  } catch (err) {
    console.log("FETCH ERROR:", err);
    res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

// POST a new schedule
router.post("/", protect, async (req, res) => {
  try {
    const {
      report_id,
      point_id,
      team_id,
      scheduled_date,
      scheduled_time,
      waste_category,
      schedule_status,
    } = req.body;

    const newSchedule = new CollectionSchedule({
      report_id: report_id || null,
      point_id,
      team_id,
      scheduled_date,
      scheduled_time,
      waste_category,
      schedule_status: schedule_status || "Assigned",
    });

    await newSchedule.save();
    res.status(201).json(newSchedule);
  } catch (err) {
    console.log("SCHEDULE SAVE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to create schedule" });
  }
});

// PATCH update schedule status (Assigned -> In Progress -> Completed)
router.patch("/:id/status", protect, async (req, res) => {
  try {
    const { schedule_status } = req.body;

    if (!["Assigned", "In Progress", "Completed"].includes(schedule_status)) {
      return res.status(400).json({ error: "Invalid schedule status" });
    }

    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = schedule_status;

    if (schedule_status === "Completed") {
      schedule.completed_at = new Date();
      schedule.completed_by = req.user ? req.user._id || req.user.id || "Admin" : "Admin";
    }

    await schedule.save();
    res.json(schedule);
  } catch (err) {
    console.log("SCHEDULE STATUS ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to update schedule status" });
  }
});

// PATCH complete a schedule (marks Completed, auto-resolves linked report, updates point status)
router.patch("/:id/complete", protect, async (req, res) => {
  try {
    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = "Completed";
    schedule.completed_at = new Date();
    schedule.completed_by = req.user ? req.user._id || req.user.id || "Admin" : "Admin";
    await schedule.save();

    // 1. Auto-resolve linked report if report_id exists
    if (schedule.report_id) {
      await WasteReport.findByIdAndUpdate(schedule.report_id, {
        status: "Resolved",
      });
    }

    // 2. Recalculate collection point status
    // Find all active (unresolved) reports for this point
    const activeReports = await WasteReport.countDocuments({
      point_id: schedule.point_id,
      status: { $in: ["Pending", "Assigned"] },
    });

    if (activeReports === 0) {
      await CollectionPoint.findByIdAndUpdate(schedule.point_id, {
        current_status: "Normal",
      });
    }

    res.json({
      message: "Schedule completed successfully",
      schedule,
    });
  } catch (err) {
    console.log("SCHEDULE COMPLETE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to complete schedule" });
  }
});

module.exports = router;