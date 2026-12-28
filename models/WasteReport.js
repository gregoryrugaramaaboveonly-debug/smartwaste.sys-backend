const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema({
  _id: String,
  point_id: String,
  reporter_name: String,
  issue_type: String,
  description: String,
  reported_at: Date,
  priority: String,
  status: String,
  assigned_team_id: String,
  is_anonymous: { type: Boolean, default: false },
  upvotes: { type: Number, default: 0 },

  // Logged in citizen details for admin visibility
  reporter_user_id: {
    type: String,
    default: null,
  },
  reporter_email: {
    type: String,
    default: null,
  },
  reporter_role: {
    type: String,
    default: null,
  },

  // Citizen pinned location coordinates
  location: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
  },

  // Editable explanation for the current status
  status_note: {
    type: String,
    default: "",
  },

  // Timestamp when the report was resolved
  resolved_at: {
    type: Date,
    default: null,
  },

  // Who resolved the report
  resolved_by: {
    type: String,
    default: null,
  },
});

module.exports = mongoose.model("WasteReport", reportSchema, "waste_reports");