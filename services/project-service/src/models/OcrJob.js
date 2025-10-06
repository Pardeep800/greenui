const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const ocrJobSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    projectId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    organizationId: {
      type: String,
      required: true,
      index: true,
    },
    files: {
      type: Object,
      required: true,
    },
    categories: [
      {
        type: String,
      },
    ],
    credits: [
      {
        type: String,
      },
    ],
    options: {
      priority: {
        type: String,
        enum: ["low", "normal", "high"],
        default: "normal",
      },
      enableRealTimeUpdates: {
        type: Boolean,
        default: true,
      },
      extractionMode: {
        type: String,
        enum: ["full", "incremental"],
        default: "full",
      },
      qualityLevel: {
        type: String,
        enum: ["fast", "standard", "high"],
        default: "standard",
      },
    },
    status: {
      type: String,
      default: "pending",
      index: true,
    },
    documents_generation_status: {
      type: String,
      default: "not_started",
      index: true,
    },
    documents: {
      type: Object,
      default: {},
      index: true,
    },
    progress: {
      type: Object,
      default: {},
      index: true,
    },
    result: {
      extractedData: mongoose.Schema.Types.Mixed,
      processedFiles: [
        {
          filename: String,
          status: {
            type: String,
          },
          extractedText: String,
          confidence: Number,
          pages: Number,
          processingTime: Number,
          error: String,
        },
      ],
      summary: {
        totalFiles: Number,
        successfulFiles: Number,
        failedFiles: Number,
        skippedFiles: Number,
        totalProcessingTime: Number,
        averageConfidence: Number,
      },
      leedAnalysis: {
        categories: mongoose.Schema.Types.Mixed,
        credits: mongoose.Schema.Types.Mixed,
        overallScore: Number,
        completionPercentage: Number,
      },
    },
    error: {
      code: String,
      message: String,
      details: mongoose.Schema.Types.Mixed,
      timestamp: Date,
    },
    metadata: {
      userAgent: String,
      ipAddress: String,
      ocrServiceVersion: String,
      processingNode: String,
      correlationId: String,
      retryCount: {
        type: Number,
        default: 0,
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ocrJobSchema.index({ projectId: 1, createdAt: -1 });
ocrJobSchema.index({ userId: 1, createdAt: -1 });
ocrJobSchema.index({ organizationId: 1, createdAt: -1 });
ocrJobSchema.index({ status: 1, createdAt: -1 });
ocrJobSchema.index({ "options.priority": 1, createdAt: -1 });

ocrJobSchema.virtual("duration").get(function () {
  if (this.completedAt && this.createdAt) {
    return this.completedAt - this.createdAt;
  }
  return null;
});

ocrJobSchema.methods.updateProgress = function (progressData) {
  this.progress = {
    ...this.progress,
    ...progressData,
  };
  this.updatedAt = new Date();
  return this.save();
};

ocrJobSchema.methods.markCompleted = function (result) {
  this.status = "completed";
  this.result = result;
  this.completedAt = new Date();
  this.progress.percentage = 100;
  return this.save();
};

ocrJobSchema.methods.markFailed = function (error) {
  this.status = "failed";
  this.error = {
    ...error,
    timestamp: new Date(),
  };
  this.completedAt = new Date();
  return this.save();
};

ocrJobSchema.statics.findByProject = function (projectId, options = {}) {
  const query = { projectId };
  return this.find(query, null, {
    sort: { createdAt: -1 },
    ...options,
  });
};

ocrJobSchema.statics.findByUser = function (userId, options = {}) {
  const query = { userId };
  return this.find(query, null, {
    sort: { createdAt: -1 },
    ...options,
  });
};

ocrJobSchema.statics.findActiveJobs = function () {
  return this.find({
    status: { $in: ["pending", "processing"] },
  }).sort({ createdAt: 1 });
};

ocrJobSchema.statics.getJobStats = function (filter = {}) {
  return this.aggregate([
    { $match: filter },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgDuration: {
          $avg: {
            $cond: [
              { $ifNull: ["$completedAt", false] },
              { $subtract: ["$completedAt", "$createdAt"] },
              null,
            ],
          },
        },
      },
    },
  ]);
};

ocrJobSchema.pre("save", function (next) {
  if (this.isNew) {
    if (!this.progress) {
      this.progress = {
        percentage: 0,
        totalFiles: Object.keys(this.files).length,
        processedFiles: 0,
        stage: "initializing",
      };
    }
  }
  next();
});

ocrJobSchema.plugin(mongoosePaginate);

const OcrJob = mongoose.model("OcrJob", ocrJobSchema);

module.exports = OcrJob;
