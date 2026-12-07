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
    console.log("FETCH ERROR:", err);
    res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

// POST a new schedule
router.post("/", protect, async (req, res) => {
  try {
    // 1. Destructure ALL the fields your frontend is sending
    const { 
      point_id, 
      team_id, 
      scheduled_date, 
      scheduled_time, 
      waste_category, 
      schedule_status 
    } = req.body;

    // 2. Create the new document (The _id generates automatically now!)
    const newSchedule = new CollectionSchedule({
      point_id,
      team_id,
      scheduled_date,
      scheduled_time,
      waste_category,
      schedule_status
    });
    
    // 3. Save it
    await newSchedule.save();
    res.status(201).json(newSchedule);
    
  } catch (err) {
    console.log("SCHEDULE SAVE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to create schedule" });
  }
});

module.exports = router;