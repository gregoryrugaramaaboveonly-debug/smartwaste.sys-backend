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

// POST a new team (THIS IS THE MISSING PIECE)
router.post("/", protect, async (req, res) => {
  try {
    const { team_name, district, team_status } = req.body;
    const newTeam = new CollectionTeam({
      team_name,
      district,
      team_status
    });
    await newTeam.save();
    res.status(201).json(newTeam);
  } catch (err) {
    console.log("TEAM SAVE ERROR:", err);
    res.status(500).json({ error: "Failed to create team" });
  }
});

module.exports = router;