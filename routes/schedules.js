const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const CollectionSchedule = require("../models/CollectionSchedule");
const WasteReport = require("../models/WasteReport");
const CollectionPoint = require("../models/CollectionPoint");

// Helper to get the current user name or id from auth middleware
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

// GET active workload per team
// Returns a list of teams with how many active schedules they currently have
router.get("/workload", protect, async (req, res) => {
  try {
    const schedules = await CollectionSchedule.find({
      schedule_status: { $in: ["Assigned", "In Progress"] },
    });

    const counts = {};
    schedules.forEach((s) => {
      counts[s.team_id] = (counts[s.team_id] || 0) + 1;
    });

    res.json(counts);
  } catch (err) {
    console.log("WORKLOAD ERROR:", err);
    res.status(500).json({ error: "Failed to fetch workload" });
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

    // Prevent duplicate active schedules for the same report
    if (report_id) {
      const existing = await CollectionSchedule.findOne({
        report_id,
        schedule_status: { $in: ["Assigned", "In Progress"] },
      });
      if (existing) {
        return res.status(400).json({
          error: "An active schedule already exists for this report",
        });
      }
    }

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

// POST create a schedule directly from a report
// This connects the map Assign action to the schedule completion loop
router.post("/from-report/:reportId", protect, async (req, res) => {
  try {
    const { team_id, scheduled_date, scheduled_time, waste_category, status_note } = req.body;

    const report = await WasteReport.findById(req.params.reportId);
    if (!report) return res.status(404).json({ error: "Report not found" });

    // Check if there is already an active schedule for this report
    const existing = await CollectionSchedule.findOne({
      report_id: report._id,
      schedule_status: { $in: ["Assigned", "In Progress"] },
    });
    if (existing) {
      return res.status(400).json({
        error: "An active schedule already exists for this report",
      });
    }

    // Create the schedule linked to this report
    const newSchedule = new CollectionSchedule({
      report_id: report._id,
      point_id: report.point_id,
      team_id,
      scheduled_date: scheduled_date || new Date(),
      scheduled_time: scheduled_time || "09:00",
      waste_category: waste_category || report.issue_type,
      schedule_status: "Assigned",
      status_note: status_note || "",
    });

    await newSchedule.save();

    // Also update the report status and assigned team
    report.status = "Assigned";
    report.assigned_team_id = team_id;
    await report.save();

    res.status(201).json({
      message: "Schedule created from report",
      schedule: newSchedule,
      report,
    });
  } catch (err) {
    console.log("CREATE FROM REPORT ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to create schedule from report" });
  }
});

// PATCH update schedule status
router.patch("/:id/status", protect, async (req, res) => {
  try {
    const { schedule_status, status_note } = req.body;

    if (!["Assigned", "In Progress", "Completed"].includes(schedule_status)) {
      return res.status(400).json({ error: "Invalid schedule status" });
    }

    const schedule = await CollectionSchedule.findById(req.params.id);
    if (!schedule) return res.status(404).json({ error: "Schedule not found" });

    schedule.schedule_status = schedule_status;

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

// PATCH complete a schedule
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

    if (schedule.report_id) {
      await WasteReport.findByIdAndUpdate(schedule.report_id, {
        status: "Resolved",
        resolved_at: new Date(),
        resolved_by: getActor(req),
        status_note: status_note || schedule.status_note || "Resolved via schedule completion",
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
      message: "Schedule completed successfully",
      schedule,
    });
  } catch (err) {
    console.log("SCHEDULE COMPLETE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to complete schedule" });
  }
});

// PATCH manual resolve schedule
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