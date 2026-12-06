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
    const { 
      team_name, 
      service_provider, 
      contact_number, 
      operating_district, 
      vehicle_registration 
    } = req.body;
    
    const newTeam = new CollectionTeam({
      _id: "TEAM" + Date.now(), // Automatically generate an ID
      team_name,
      service_provider,
      contact_number,
      operating_district,
      vehicle_registration,
      team_status: "Active"
    });
    
    await newTeam.save();
    res.status(201).json(newTeam);
  } catch (err) {
    console.log("TEAM SAVE ERROR:", err);
    // Send the exact error message back to the frontend for debugging
    res.status(500).json({ error: err.message || "Failed to create team" }); 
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