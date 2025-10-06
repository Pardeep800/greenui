const mongoose = require("mongoose");

const templateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: String,
    type: {
      type: String,
      enum: ["email", "sms", "push"],
      default: "email",
    },
    category: {
      type: String,
      enum: ["auth", "project", "document", "system", "marketing"],
      required: true,
    },
    subject: {
      type: String,
      required: true,
    },
    htmlContent: {
      type: String,
      required: true,
    },
    textContent: String,
    variables: [
      {
        name: String,
        description: String,
        required: Boolean,
        defaultValue: String,
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    createdBy: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          return uuidRegex.test(value);
        },
        message: "Invalid UUID format for createdBy",
      },
    },
    lastModifiedBy: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          return uuidRegex.test(value);
        },
        message: "Invalid UUID format for lastModifiedBy",
      },
    },
  },
  {
    timestamps: true,
  }
);

templateSchema.index({ name: 1 });
templateSchema.index({ category: 1 });
templateSchema.index({ isActive: 1 });

module.exports = mongoose.model("Template", templateSchema);
