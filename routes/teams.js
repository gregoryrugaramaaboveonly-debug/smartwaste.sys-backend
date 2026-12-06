const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const CollectionTeam = require("../models/CollectionTeam");

// GET all teams
router.get("/", protect, async (req, res) => {
  try {
    const teams = await CollectionTeam.find();
    res.json(teams);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch teams" });
  }
});

// POST a new team
router.post("/", protect, async (req, res) => {
  try {
    const { team_name, district, team_status } = req.body;
    const newTeam = new CollectionTeam({
      team_name,
      district,
      team_status: team_status || "Active"
    });
    await newTeam.save();
    res.status(201).json(newTeam);
  } catch (err) {
    console.log("TEAM SAVE ERROR:", err);
    // Send the ACTUAL error message to the frontend
    res.status(500).json({ error: err.message || "Failed to create team", fullError: err }); 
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