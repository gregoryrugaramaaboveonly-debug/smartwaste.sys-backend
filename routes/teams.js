const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const CollectionTeam = require("../models/CollectionTeam");
const CollectionSchedule = require("../models/CollectionSchedule");

// GET all teams with active workload count
router.get("/", protect, async (req, res) => {
  try {
    const teams = await CollectionTeam.find();

    // Count active schedules (Assigned or In Progress) per team
    const activeSchedules = await CollectionSchedule.find({
      schedule_status: { $in: ["Assigned", "In Progress"] },
    });

    const workloadMap = {};
    activeSchedules.forEach((sch) => {
      workloadMap[sch.team_id] = (workloadMap[sch.team_id] || 0) + 1;
    });

    // Attach workload count to each team object
    const teamsWithWorkload = teams.map((team) => {
      const obj = team.toObject();
      obj.active_workload = workloadMap[team._id] || 0;
      return obj;
    });

    res.json(teamsWithWorkload);
  } catch (err) {
    console.log("FETCH TEAMS ERROR:", err);
    res.status(500).json({ error: "Failed to fetch teams" });
  }
});

// POST a new team
router.post("/", protect, async (req, res) => {
  try {
    const {
      team_name,
      service_provider,
      contact_number,
      operating_district,
      vehicle_registration,
    } = req.body;

    const newTeam = new CollectionTeam({
      _id: "TEAM" + Date.now(),
      team_name,
      service_provider,
      contact_number,
      operating_district,
      vehicle_registration,
      team_status: "Active",
      status_note: "",
    });

    await newTeam.save();
    res.status(201).json(newTeam);
  } catch (err) {
    console.log("TEAM SAVE ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to create team" });
  }
});

// PATCH update team status and explanation note
router.patch("/:id/status", protect, async (req, res) => {
  try {
    const { team_status, status_note } = req.body;

    if (!["Active", "Standby", "Maintenance"].includes(team_status)) {
      return res.status(400).json({ error: "Invalid team status" });
    }

    const updateData = { team_status };

    if (typeof status_note === "string") {
      updateData.status_note = status_note;
    }

    const updatedTeam = await CollectionTeam.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    );

    if (!updatedTeam) {
      return res.status(404).json({ error: "Team not found" });
    }

    res.json(updatedTeam);
  } catch (err) {
    console.log("TEAM STATUS ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to update team status" });
  }
});

// DELETE a team
router.delete("/:id", protect, async (req, res) => {
  try {
    const team = await CollectionTeam.findByIdAndDelete(req.params.id);
    if (!team) return res.status(404).json({ error: "Team not found" });
    res.json({ message: "Team deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete team" });
  }
});

module.exports = router;