const mongoose = require("mongoose");

const citySchema = new mongoose.Schema(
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
    state_id: {
      type: Number,
      required: true,
      ref: "State",
    },
    state_code: {
      type: String,
      required: false,
    },
    state_name: {
      type: String,
      required: true,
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
    latitude: {
      type: String,
    },
    longitude: {
      type: String,
    },
    wikiDataId: {
      type: String,
    },
  },
  {
    timestamps: true,
    collection: "cities",
  }
);

citySchema.index({ name: 1 });
citySchema.index({ state_id: 1 });
citySchema.index({ country_id: 1 });
citySchema.index({ country_code: 1 });
citySchema.index({ state_code: 1 });

module.exports = mongoose.model("City", citySchema);
