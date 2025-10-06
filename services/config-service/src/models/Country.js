const mongoose = require("mongoose");

const countrySchema = new mongoose.Schema(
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
    iso2: {
      type: String,
      required: true,
      length: 2,
      uppercase: true,
    },
    iso3: {
      type: String,
      required: true,
      length: 3,
      uppercase: true,
    },
    numeric_code: {
      type: String,
      required: true,
    },
    phonecode: {
      type: String,
      required: true,
    },
    capital: {
      type: String,
      trim: true,
    },
    currency: {
      type: String,
      trim: true,
    },
    currency_name: {
      type: String,
      trim: true,
    },
    currency_symbol: {
      type: String,
      trim: true,
    },
    tld: {
      type: String,
      trim: true,
    },
    native: {
      type: String,
      trim: true,
    },
    region: {
      type: String,
      trim: true,
    },
    region_id: {
      type: Number,
    },
    subregion: {
      type: String,
      trim: true,
    },
    subregion_id: {
      type: Number,
    },
    nationality: {
      type: String,
      trim: true,
    },
    timezones: [
      {
        zoneName: String,
        gmtOffset: Number,
        gmtOffsetName: String,
        abbreviation: String,
        tzName: String,
      },
    ],
    translations: {
      type: mongoose.Schema.Types.Mixed,
    },
    latitude: {
      type: String,
    },
    longitude: {
      type: String,
    },
    emoji: {
      type: String,
    },
    emojiU: {
      type: String,
    },
    // Alias for backward compatibility
    phone_code: {
      type: String,
      get: function () {
        return this.phonecode;
      },
    },
  },
  {
    timestamps: true,
    collection: "countries",
    toJSON: { virtuals: true, getters: true },
    toObject: { virtuals: true, getters: true },
  }
);

countrySchema.index({ name: 1 });
countrySchema.index({ iso2: 1 });
countrySchema.index({ iso3: 1 });
countrySchema.index({ region: 1 });
countrySchema.index({ subregion: 1 });

module.exports = mongoose.model("Country", countrySchema);
