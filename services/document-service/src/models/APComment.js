const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");

const apCommentSchema = new mongoose.Schema(
  {
    commentId: {
      type: String,
      default: uuidv4,
      unique: true,
      index: true,
    },
    creditCode: {
      type: String,
      required: [true, "Credit code is required"],
      index: true,
    },
    categoryCode: {
      type: String,
      required: [true, "Category code is required"],
      index: true,
    },
    projectId: {
      type: String,
      required: [true, "Project ID is required"],
      index: true,
    },
    jobId: {
      type: String,
      required: [true, "Job ID is required"],
    },
    analysisStatus: {
      type: String,
      enum: ["failed", "points_not_achieved", "retry_needed", "enhancement"],
      required: [true, "Analysis status is required"],
    },
    commentText: {
      type: String,
      required: [true, "Comment text is required"],
      trim: true,
    },
    uploadedFiles: [
      {
        filename: String,
        originalName: String,
        url: String,
        size: Number,
        mimeType: String,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    originalAnalysisData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    submittedBy: {
      type: String,
      required: [true, "Submitted by user ID is required"],
    },
    userName: {
      type: String,
      default: "AP Professional",
    },
    userEmail: {
      type: String,
      default: "",
    },
    organizationId: {
      type: String,
      required: [true, "Organization ID is required"],
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "deleted"],
      default: "active",
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
apCommentSchema.index({ projectId: 1, creditCode: 1 });
apCommentSchema.index({ projectId: 1, categoryCode: 1 });
apCommentSchema.index({ projectId: 1, analysisStatus: 1 });
apCommentSchema.index({ submittedBy: 1, createdAt: -1 });

// Add pagination plugin
apCommentSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("APComment", apCommentSchema);
