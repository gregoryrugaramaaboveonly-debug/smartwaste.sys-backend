const mongoose = require("mongoose");

// Helper function to automatically generate a collision-safe ID like "SCH1766789123456"
const generateScheduleId = () => {
  return `SCH${Date.now()}`;
};

const collectionScheduleSchema = new mongoose.Schema(
  {
    // The ID is generated automatically by this default function
    _id: {
      type: String,
      default: generateScheduleId,
    },
    report_id: {
      type: String,
      default: null, // Links this dispatch to a specific WasteReport (e.g., "RPT101")
    },
    point_id: {
      type: String,
      required: true,
    },
    team_id: {
      type: String,
      required: true,
    },
    scheduled_date: {
      type: Date,
      required: true,
    },
    scheduled_time: {
      type: String,
    },
    waste_category: {
      type: String,
    },
    schedule_status: {
      type: String,
      enum: ["Assigned", "In Progress", "Completed"],
      default: "Assigned",
    },
    completed_at: {
      type: Date,
      default: null,
    },
    completed_by: {
      type: String,
      default: null, // Can store the admin/user/team that marked it complete
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

module.exports = mongoose.model("CollectionSchedule", collectionScheduleSchema);