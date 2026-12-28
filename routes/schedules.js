const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const CollectionSchedule = require("../models/CollectionSchedule");
const WasteReport = require("../models/WasteReport");
const CollectionPoint = require("../models/CollectionPoint");

// Helper to get the current user name/id from the auth middleware
const getActor = (req) => {
  if (!req.user) return "Admin";
  return req.user._id || req.user.id || req.user.name || "Admin";
};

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
      status_note,
    } = req.body;

    const newSchedule = new CollectionSchedule({
      report_id: report_id || null,
      point_id,
      team_id,
      scheduled_date,
      scheduled_time,
      waste_category,
      schedule_status: schedule_status || "Assigned",
      status_note: status_note || "",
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
    const { schedule_status, status_note } = req.body;

    if (!["Assigned", "In Progress", "Completed"].includes(schedule_status)) {
      return res.status(400).json({ error: "Invalid schedule status" });
    }

    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = schedule_status;

    // Save the editable explanation note if provided
    if (typeof status_note === "string") {
      schedule.status_note = status_note;
    }

    if (schedule_status === "Completed") {
      schedule.completed_at = new Date();
      schedule.completed_by = getActor(req);
    }

    await schedule.save();
    res.json(schedule);
  } catch (err) {
    console.log("SCHEDULE STATUS ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to update schedule status" });
  }
});

// PATCH complete a schedule (auto-resolves linked report and updates point status)
router.patch("/:id/complete", protect, async (req, res) => {
  try {
    const { status_note } = req.body;

    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = "Completed";
    schedule.completed_at = new Date();
    schedule.completed_by = getActor(req);
    if (typeof status_note === "string") {
      schedule.status_note = status_note;
    }
    await schedule.save();

    // 1. Auto-resolve linked report
    if (schedule.report_id) {
      await WasteReport.findByIdAndUpdate(schedule.report_id, {
        status: "Resolved",
        resolved_at: new Date(),
        resolved_by: getActor(req),
        status_note: status_note || schedule.status_note || "Resolved via schedule completion",
      });
    }

    // 2. Recalculate collection point status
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

// PATCH manual resolve schedule (for neglected jobs)
// Lets an admin manually complete a schedule and resolve its report with an explanation
router.patch("/:id/manual-resolve", protect, async (req, res) => {
  try {
    const { status_note } = req.body;

    if (!status_note) {
      return res.status(400).json({ error: "A status note is required for manual resolution" });
    }

    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = "Completed";
    schedule.completed_at = new Date();
    schedule.completed_by = getActor(req);
    schedule.status_note = status_note;
    await schedule.save();

    if (schedule.report_id) {
      await WasteReport.findByIdAndUpdate(schedule.report_id, {
        status: "Resolved",
        resolved_at: new Date(),
        resolved_by: getActor(req),
        status_note,
      });
    }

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
      message: "Schedule manually resolved",
      schedule,
    });
  } catch (err) {
    console.log("SCHEDULE MANUAL RESOLVE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to manually resolve schedule" });
  }
});

module.exports = router;