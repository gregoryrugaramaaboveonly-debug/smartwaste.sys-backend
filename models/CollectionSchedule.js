const mongoose = require("mongoose");

// Helper function to generate a unique schedule ID using the current timestamp
const generateScheduleId = () => {
  return `SCH${Date.now()}`;
};

const collectionScheduleSchema = new mongoose.Schema(
  {
    // Automatically generated unique ID
    _id: {
      type: String,
      default: generateScheduleId,
    },
    // Links this schedule to a specific WasteReport
    report_id: {
      type: String,
      default: null,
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
    // Schedule status flow: Assigned -> In Progress -> Completed
    schedule_status: {
      type: String,
      enum: ["Assigned", "In Progress", "Completed"],
      default: "Assigned",
    },
    // Editable explanation for the current status
    status_note: {
      type: String,
      default: "",
    },
    // Timestamp when the schedule was completed
    completed_at: {
      type: Date,
      default: null,
    },
    // Who completed the schedule
    completed_by: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("CollectionSchedule", collectionScheduleSchema);