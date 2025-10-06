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
    organizationId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    authToken: {
      type: String,
      required: false,
    },
    files: {
      type: Object,
      required: true,
      validate: {
        validator: function (v) {
          return v && typeof v === "object" && Object.keys(v).length > 0;
        },
        message: "Files object cannot be empty",
      },
    },
    credits: [
      {
        type: String,
        required: true,
      },
    ],
    options: {
      enable_summary: {
        type: Boolean,
        default: true,
      },
      fast_processing: {
        type: Boolean,
        default: false,
      },
      detailed_analysis: {
        type: Boolean,
        default: true,
      },
    },
    status: {
      type: String,
      enum: ["queued", "processing", "completed", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    stage: {
      type: String,
      default: "queued",
    },
    subText: {
      type: String,
      default: "Job queued for processing",
    },
    totalFiles: {
      type: Number,
      default: 0,
    },
    processedFiles: {
      type: Number,
      default: 0,
    },
    currentStep: {
      type: String,
      default: "Initializing...",
    },
    // Enhanced progress tracking for credits
    creditProgress: {
      type: Object,
      default: {},
      // Structure: { "EAc1": { status: "processing", progress: 45, startTime: Date, completedAt: Date }, ... }
    },
    currentCredit: {
      type: String,
      default: null,
    },
    processedCredits: {
      type: Number,
      default: 0,
    },
    totalCredits: {
      type: Number,
      default: 0,
    },
    results: {
      type: Object,
      default: null,
    },
    documents: {
      type: Object,
      default: null,
    },
    documents_generation_status: {
      type: String,
      enum: ["not_started", "processing", "completed", "failed"],
      default: "not_started",
    },
    error: {
      type: String,
      default: null,
    },
    estimatedCompletion: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    processingTime: {
      type: Number,
      default: null,
    },
    metadata: {
      totalFiles: {
        type: Number,
        default: 0,
      },
      totalCredits: {
        type: Number,
        default: 0,
      },
      tokensUsed: {
        type: Number,
        default: 0,
      },
      cost: {
        type: Number,
        default: 0,
      },
      aiModel: {
        type: String,
        default: "gpt-4o",
      },
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    // Enhanced fields for AP comments integration
    apProfessionalComments: {
      type: [
        {
          commentText: {
            type: String,
            required: true,
          },
          analysisStatus: {
            type: String,
            enum: [
              "failed",
              "points_not_achieved",
              "retry_needed",
              "enhancement",
            ],
            required: true,
          },
          userName: {
            type: String,
            required: true,
          },
          createdAt: {
            type: String,
            required: true,
          },
          files: {
            type: [
              {
                fileName: String,
                fileUrl: String,
              },
            ],
            default: [],
          },
        },
      ],
      default: [],
    },
    enhancementFlags: {
      useAPComments: {
        type: Boolean,
        default: false,
      },
      retryWithEnhancedPrompts: {
        type: Boolean,
        default: false,
      },
      focusOnFailedCriteria: {
        type: Boolean,
        default: false,
      },
    },
    originalJobId: {
      type: String,
      default: null,
      index: true,
    },
    // Image extraction tracking
    extractedImages: {
      type: Object,
      default: {},
      // Structure: { "IEQCR3": [{ imageId: "uuid", fileName: "image1.jpg", filePath: "/temp/...", azureUrl: "...", classification: "photo", confidence: 0.95, metadata: {...} }] }
    },
    imageExtractionStatus: {
      type: String,
      enum: ["not_started", "processing", "completed", "failed"],
      default: "not_started",
    },
    totalExtractedImages: {
      type: Number,
      default: 0,
    },
    imageClassificationStatus: {
      type: String,
      enum: ["not_started", "processing", "completed", "failed"],
      default: "not_started",
    },
    tempImagePaths: {
      type: [String],
      default: [],
    },
    imageCleanupStatus: {
      type: String,
      enum: ["not_started", "processing", "completed", "failed"],
      default: "not_started",
    },
  },
  {
    timestamps: true,
    collection: "ocr_jobs",
  }
);

ocrJobSchema.index({ organizationId: 1, projectId: 1 });
ocrJobSchema.index({ userId: 1, createdAt: -1 });
ocrJobSchema.index({ status: 1, createdAt: -1 });

ocrJobSchema.pre("save", function (next) {
  if (this.files && typeof this.files === "object") {
    this.metadata.totalFiles = Object.values(this.files).reduce(
      (count, creditFiles) => count + Object.keys(creditFiles).length,
      0
    );
  }

  if (this.credits) {
    this.metadata.totalCredits = this.credits.length;
  }

  if (this.status === "processing" && !this.startedAt) {
    this.startedAt = new Date();
  }

  if (
    ["completed", "failed", "cancelled"].includes(this.status) &&
    !this.completedAt
  ) {
    this.completedAt = new Date();

    if (this.startedAt) {
      this.processingTime = Math.floor(
        (this.completedAt - this.startedAt) / 1000
      );
    }
  }

  next();
});

ocrJobSchema.methods.updateProgress = function (progress, step = null) {
  this.progress = Math.max(0, Math.min(100, progress));
  if (step) {
    this.currentStep = step;
  }
  return this.save();
};

ocrJobSchema.methods.markAsCompleted = function (results) {
  this.status = "completed";
  this.progress = 100;
  this.results = results;
  this.currentStep = "Analysis completed successfully";
  return this.save();
};

ocrJobSchema.methods.markAsFailed = function (error) {
  this.status = "failed";
  this.error = error;
  this.currentStep = `Failed: ${error}`;
  return this.save();
};

ocrJobSchema.methods.canRetry = function () {
  return this.retryCount < this.maxRetries && this.status === "failed";
};

ocrJobSchema.methods.incrementRetry = function () {
  this.retryCount += 1;
  this.status = "queued";
  this.error = null;
  return this.save();
};

// Image management methods
ocrJobSchema.methods.addExtractedImage = function (credit, imageData) {
  if (!this.extractedImages[credit]) {
    this.extractedImages[credit] = [];
  }
  this.extractedImages[credit].push(imageData);
  this.totalExtractedImages = Object.values(this.extractedImages).reduce(
    (total, images) => total + images.length,
    0
  );
  return this.save();
};

ocrJobSchema.methods.updateImageExtractionStatus = function (status) {
  this.imageExtractionStatus = status;
  return this.save();
};

ocrJobSchema.methods.updateImageClassificationStatus = function (status) {
  this.imageClassificationStatus = status;
  return this.save();
};

ocrJobSchema.methods.addTempImagePath = function (path) {
  if (!this.tempImagePaths.includes(path)) {
    this.tempImagePaths.push(path);
  }
  return this.save();
};

ocrJobSchema.methods.markImageCleanup = function (status) {
  this.imageCleanupStatus = status;
  return this.save();
};

ocrJobSchema.statics.findByProject = function (
  projectId,
  organizationId,
  options = {}
) {
  const query = { projectId, organizationId };
  const {
    status,
    limit = 50,
    skip = 0,
    sortBy = "createdAt",
    sortOrder = -1,
  } = options;

  if (status) {
    query.status = status;
  }

  return this.find(query)
    .sort({ [sortBy]: sortOrder })
    .limit(limit)
    .skip(skip);
};

ocrJobSchema.statics.findRecentJobs = function (organizationId, hours = 24) {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000);

  return this.find({
    organizationId,
    createdAt: { $gte: since },
  }).sort({ createdAt: -1 });
};

ocrJobSchema.statics.getProcessingStats = function (organizationId, days = 30) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  return this.aggregate([
    {
      $match: {
        organizationId,
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgProcessingTime: { $avg: "$processingTime" },
        totalTokens: { $sum: "$metadata.tokensUsed" },
        totalCost: { $sum: "$metadata.cost" },
      },
    },
  ]);
};

ocrJobSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("OcrJob", ocrJobSchema);
