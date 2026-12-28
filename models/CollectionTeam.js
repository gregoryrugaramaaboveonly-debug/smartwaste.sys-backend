const mongoose = require("mongoose");

const teamSchema = new mongoose.Schema({
  _id: String,
  team_name: String,
  service_provider: String,
  contact_number: String,
  operating_district: String,
  vehicle_registration: String,

  // Only these three statuses are allowed
  team_status: {
    type: String,
    enum: ["Active", "Standby", "Maintenance"],
    default: "Active",
  },

  // Editable explanation for the current team status (e.g., maintenance issue)
  status_note: {
    type: String,
    default: "",
  },
});

module.exports = mongoose.model("CollectionTeam", teamSchema, "collection_teams");