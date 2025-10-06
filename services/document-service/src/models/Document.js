const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");

const documentSchema = new mongoose.Schema(
  {
    documentId: {
      type: String,
      default: uuidv4,
      unique: true,
      index: true,
    },
    filename: {
      type: String,
      required: [true, "Filename is required"],
      trim: true,
    },
    commentText: {
      type: String,
      trim: true,
    },
    originalName: {
      type: String,
      required: [true, "Original filename is required"],
      trim: true,
    },
    mimeType: {
      type: String,
      required: [true, "MIME type is required"],
    },
    size: {
      type: Number,
      required: [true, "File size is required"],
    },
    fileHash: {
      type: String,
      index: true,
    },
    path: {
      type: String,
      required: function () {
        // Path is not required for AP comments that only store text
        return !(this.subFolder === "AP_Comments" && this.commentText);
      },
    },
    url: {
      type: String,
    },
    uploadedBy: {
      type: String,
      required: [true, "Uploader ID is required"],
    },
    projectId: {
      type: String,
      index: true,
    },
    organizationId: {
      type: String,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
      index: true,
    },
    hasArchivedVersion: {
      type: Boolean,
      default: false,
    },
    archivedVersions: [
      {
        version: Number,
        archivedAt: Date,
        path: String,
      },
    ],

    category: {
      type: String,
      default: "general",
      index: true,
    },
    credit: {
      type: String,
      index: true,
    },
    subFolder: {
      type: String,
      default: "Upload",
    },
    folderPath: {
      type: String,
      index: true,
    },
    folderType: {
      type: String,
      default: "Upload",
    },

    status: {
      type: String,
      enum: [
        "uploaded",
        "processing",
        "processed",
        "verified",
        "rejected",
        "archived",
        "deleted",
      ],
      default: "uploaded",
      index: true,
    },

    access: {
      visibility: {
        type: String,
        enum: ["public", "private", "restricted", "confidential"],
        default: "private",
      },
      allowedUsers: [
        {
          type: String,
          ref: "User",
        },
      ],
      allowedRoles: [String],
    },
    auditTrail: [
      {
        action: {
          type: String,
          enum: [
            "created",
            "updated",
            "processed",
            "verified",
            "rejected",
            "downloaded",
            "shared",
            "deleted",
          ],
        },
        performedBy: {
          type: String,
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
        details: String,
        ipAddress: String,
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    deletedAt: {
      type: Date,
    },
    deletedBy: {
      type: String,
    },
    versions: [
      {
        version: String,
        path: String,
        uploadedBy: {
          type: String,
          ref: "User",
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
        changeDescription: String,
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
documentSchema.index({ uploadedBy: 1, createdAt: -1 });
documentSchema.index({ projectId: 1, category: 1 });
documentSchema.index({ "verification.isEmailVerified": 1 });
documentSchema.index({ filename: 1 });
documentSchema.index({ projectId: 1, fileHash: 1 });
documentSchema.index({ projectId: 1, originalName: 1, status: 1 });

// Virtual fields
documentSchema.virtual("fileExtension").get(function () {
  return this.originalName.split(".").pop().toLowerCase();
});

documentSchema.virtual("sizeFormatted").get(function () {
  const bytes = this.size;
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
});

// Methods
documentSchema.methods.addAuditEntry = function (
  action,
  performedBy,
  details,
  ipAddress
) {
  this.auditTrail.push({
    action,
    performedBy,
    details,
    ipAddress,
    timestamp: new Date(),
  });
  return this.save();
};

documentSchema.methods.updateProcessingStatus = function (
  status,
  extractedData = {},
  errors = []
) {
  if (Object.keys(extractedData).length > 0) {
    this.processing.extractedData = {
      ...this.processing.extractedData,
      ...extractedData,
    };
  }
  if (errors.length > 0) {
    this.processing.processingErrors = [
      ...this.processing.processingErrors,
      ...errors,
    ];
  }
  if (status === "completed") {
    this.processing.metadataExtracted = true;
    this.status = "processed";
  } else if (status === "failed") {
    this.status = "uploaded"; // Reset to allow reprocessing
  }
  return this.save();
};

documentSchema.methods.verify = function (verifiedBy, score, notes) {
  this.verification.isEmailVerified = true;
  this.verification.verifiedBy = verifiedBy;
  this.verification.verifiedAt = new Date();
  this.verification.verificationScore = score;
  this.verification.verificationNotes = notes;
  this.status = "verified";
  return this.save();
};

documentSchema.methods.reject = function (rejectedBy, reason) {
  this.verification.isEmailVerified = false;
  this.verification.verificationNotes = reason;
  this.status = "rejected";
  return this.addAuditEntry("rejected", rejectedBy, reason);
};

documentSchema.statics.getProjectDocumentStats = function (projectId) {
  return this.aggregate([
    {
      $match: {
        projectId: new String(projectId),
        isActive: true,
      },
    },
    {
      $group: {
        _id: {
          status: "$status",
        },
        count: { $sum: 1 },
        totalSize: { $sum: "$size" },
      },
    },
  ]);
};

// Pre-save middleware
documentSchema.pre("save", function (next) {
  if (this.isModified("status") && this.status === "verified") {
    this.verification.verifiedAt = new Date();
  }
  next();
});

// Add pagination plugin
documentSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("Document", documentSchema);
