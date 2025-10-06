const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");

const inputFileSchema = new mongoose.Schema({
  fileId: {
    type: String,
    default: uuidv4,
  },
  fileName: {
    type: String,
  },
  originalName: {
    type: String,
  },
  filePath: {
    type: String,
  },
  fileUrl: {
    type: String,
  },
  mimeType: {
    type: String,
  },
  size: {
    type: Number,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
});

/**
 * Represents a simple sample object attached to a LEED prompt
 * Used to store example content that can guide users on how to craft prompts
 */
const sampleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
    },
    url: {
      type: String,
      default: null,
    },
    text: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const apCommentSchema = new mongoose.Schema(
  {
    commentId: {
      type: String,
      default: () => require("uuid").v4(),
    },
    userId: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    commentText: {
      type: String,
      required: true,
      trim: true,
    },
    commentFiles: [
      {
        fileId: {
          type: String,
          default: () => require("uuid").v4(),
        },
        fileName: String,
        originalName: String,
        filePath: String,
        fileUrl: String,
        mimeType: String,
        size: Number,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    jobId: {
      type: String,
      required: true,
    },
    projectId: {
      type: String,
      required: true,
    },
    analysisStatus: {
      type: String,
      enum: ["failed", "points_not_achieved", "retry_needed", "enhancement"],
      required: true,
    },
    originalAnalysisData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    retryAnalysisData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    isProcessed: {
      type: Boolean,
      default: false,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const leedPromptHistorySchema = new mongoose.Schema({
  promptContent: {
    type: String,
  },
  filePath: {
    type: String,
  },
  fileUrl: {
    type: String,
  },
  modifiedBy: {
    type: String,
  },
  modifiedAt: {
    type: Date,
    default: Date.now,
  },
});

const leedPromptSchema = new mongoose.Schema(
  {
    promptId: {
      type: String,
      default: uuidv4,
      unique: true,
      index: true,
    },
    userId: {
      type: String,

      index: true,
    },
    categoryCode: {
      type: String,

      trim: true,
      uppercase: true,
    },
    categoryName: {
      type: String,

      trim: true,
    },
    creditCode: {
      type: String,

      trim: true,
      uppercase: true,
    },
    creditName: {
      type: String,

      trim: true,
    },
    creditType: {
      type: String,
    },
    creditPoints: {
      type: Number,
      default: 0,
    },
    leedVersion: {
      type: String,
      trim: true,
      lowercase: true,
      default: "v4",
      enum: ["v4", "v4.1", "v5", "v5.1"],
      index: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    promptContent: {
      type: String,
    },
    filePath: {
      type: String,
    },
    fileUrl: {
      type: String,
    },
    fileName: {
      type: String,
    },
    inputFiles: [inputFileSchema],
    samples: {
      type: [sampleSchema],
      default: [],
    },
    apComments: {
      type: [apCommentSchema],
      default: [],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: String,
    },
    lastModifiedBy: {
      type: String,
    },
    history: [leedPromptHistorySchema],
    version: {
      type: Number,
      default: 1,
    },
    status: {
      type: String,
      enum: ["active", "inactive", "deleted"],
      default: "active",
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

leedPromptSchema.index({ userId: 1, categoryCode: 1, creditCode: 1 });
leedPromptSchema.index({ userId: 1, isDefault: 1 });
leedPromptSchema.index({ userId: 1, leedVersion: 1 });
leedPromptSchema.index({ leedVersion: 1, categoryCode: 1, creditCode: 1 });

leedPromptSchema.index(
  { categoryCode: 1, creditCode: 1, leedVersion: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } }
);

leedPromptSchema.index(
  { categoryCode: 1, creditCode: 1, leedVersion: 1, version: 1 },
  { unique: true, partialFilterExpression: { status: "active" } }
);

leedPromptSchema.plugin(mongoosePaginate);

leedPromptSchema.pre("findOneAndUpdate", function () {
  this.set({ version: this.getUpdate().$inc?.version || 1 });
});

module.exports = mongoose.model("LEEDPrompt", leedPromptSchema);
