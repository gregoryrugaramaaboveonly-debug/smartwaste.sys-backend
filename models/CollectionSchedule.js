const mongoose = require("mongoose");

// Helper function to automatically generate an ID like "SCH902"
const generateScheduleId = () => {
  // Generates a random 3-digit number (100 - 999)
  const randomNum = Math.floor(100 + Math.random() * 900); 
  return `SCH${randomNum}`;
};

const collectionScheduleSchema = new mongoose.Schema({
  // The ID is generated automatically by this default function
  _id: { 
    type: String, 
    default: generateScheduleId 
  },
  point_id: { 
    type: String, 
    required: true 
  },
  team_id: { 
    type: String, 
    required: true 
  },
  scheduled_date: { 
    type: Date, 
    required: true 
  },
  scheduled_time: { 
    type: String 
  },
  waste_category: { 
    type: String 
  },
  schedule_status: { 
    type: String, 
    default: "Assigned" 
  }
}, {
  timestamps: true // This is optional, but good practice (adds createdAt and updatedAt)
});

module.exports = mongoose.model("CollectionSchedule", collectionScheduleSchema);