const mongoose = require("mongoose");

const stateSchema = new mongoose.Schema(
  {
    id: {
      type: Number,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    country_id: {
      type: Number,
      required: true,
      ref: "Country",
    },
    country_code: {
      type: String,
      required: true,
      length: 2,
      uppercase: true,
    },
    country_name: {
      type: String,
      required: true,
    },
    state_code: {
      type: String,
      required: false,
    },
    type: {
      type: String,
      trim: true,
    },
    latitude: {
      type: String,
    },
    longitude: {
      type: String,
    },
  },
  {
    timestamps: true,
    collection: "states",
  }
);

stateSchema.index({ name: 1 });
stateSchema.index({ country_id: 1 });
stateSchema.index({ country_code: 1 });
stateSchema.index({ state_code: 1 });

module.exports = mongoose.model("State", stateSchema);
