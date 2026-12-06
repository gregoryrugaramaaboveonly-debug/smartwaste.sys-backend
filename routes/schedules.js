const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const CollectionSchedule = require("../models/CollectionSchedule");

// GET all schedules
router.get("/", protect, async (req, res) => {
  try {
    const schedules = await CollectionSchedule.find();
    res.json(schedules);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

// POST a new schedule (THE MISSING PIECE)
router.post("/", protect, async (req, res) => {
  try {
    const { point_id, team_id, schedule_date } = req.body;
    
    const newSchedule = new CollectionSchedule({
      point_id,
      team_id,
      schedule_date
    });
    
    await newSchedule.save();
    res.status(201).json(newSchedule);
  } catch (err) {
    console.log("SCHEDULE SAVE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to create schedule" });
  }
});

module.exports = router;