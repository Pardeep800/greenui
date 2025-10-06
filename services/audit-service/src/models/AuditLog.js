const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const auditLogSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      index: true,
    },
    service: {
      type: String,
      required: true,
      index: true,
    },
    api: {
      type: String,
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    method: {
      type: String,
      required: true,
      enum: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"],
      index: true,
    },
    status: {
      type: Number,
      required: true,
      index: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    userId: {
      type: String,
      default: null,
      index: true,
    },
    userEmail: {
      type: String,
      default: null,
      index: true,
    },
    ip: {
      type: String,
      default: null,
      index: true,
    },
    success: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },
    duration: {
      type: Number,
      required: true,
      default: 0,
    },

    projectId: {
      type: String,
      default: null,
      index: true,
    },
    organizationId: {
      type: String,
      default: null,
      index: true,
    },
    organizationName: {
      type: String,
      default: null,
    },

    documentDetails: {
      category: {
        type: String,
        default: null,
      },
      folderType: {
        type: String,
        default: null,
      },
      fileCount: {
        type: Number,
        default: null,
      },
      totalSize: {
        type: Number,
        default: null,
      },
      fileTypes: [String],
      filenames: [String],
    },

    requestContext: {
      userAgent: {
        type: String,
        default: null,
      },
      referer: {
        type: String,
        default: null,
      },
      queryParams: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },
      requestBody: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
      },
    },

    responseDetails: {
      contentLength: {
        type: Number,
        default: null,
      },
      responseTime: {
        type: Number,
        default: null,
      },
      errorMessage: {
        type: String,
        default: null,
      },
      warningCount: {
        type: Number,
        default: null,
      },
      successCount: {
        type: Number,
        default: null,
      },
    },

    metadata: {
      batchOperation: {
        type: Boolean,
        default: false,
      },
      operationType: {
        type: String,
        enum: ["single", "batch", "bulk", "migration", "sync"],
        default: null,
      },
      tags: [String],
      severity: {
        type: String,
        enum: ["low", "medium", "high", "critical"],
        default: "low",
      },
    },
  },
  {
    timestamps: false,
    collection: "audit_logs",
    versionKey: false,
  }
);

auditLogSchema.index({ service: 1, timestamp: -1 });
auditLogSchema.index({ service: 1, api: 1, timestamp: -1 });
auditLogSchema.index({ service: 1, action: 1, timestamp: -1 });
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ success: 1, timestamp: -1 });
auditLogSchema.index({ status: 1, timestamp: -1 });

auditLogSchema.index({ projectId: 1, timestamp: -1 });
auditLogSchema.index({ organizationId: 1, timestamp: -1 });
auditLogSchema.index({ projectId: 1, service: 1, timestamp: -1 });
auditLogSchema.index({ organizationId: 1, service: 1, timestamp: -1 });
auditLogSchema.index({ projectId: 1, action: 1, timestamp: -1 });

auditLogSchema.index({ "documentDetails.category": 1, timestamp: -1 });
auditLogSchema.index({ "documentDetails.folderType": 1, timestamp: -1 });
auditLogSchema.index({ "metadata.operationType": 1, timestamp: -1 });
auditLogSchema.index({ "metadata.batchOperation": 1, timestamp: -1 });

auditLogSchema.index(
  { timestamp: 1 },
  { expireAfterSeconds: 90 * 24 * 60 * 60 }
);

auditLogSchema.plugin(mongoosePaginate);

auditLogSchema.statics.findSecurityEvents = function (options = {}) {
  const { startDate, endDate, limit = 50 } = options;

  const filter = {
    action: {
      $in: [
        "LOGIN_ATTEMPT",
        "LOGIN_SUCCESS",
        "LOGIN_FAILED",
        "LOGOUT",
        "ACCESS_DENIED",
        "SECURITY_ALERT",
        "SUSPICIOUS_ACTIVITY",
      ],
    },
  };

  if (startDate || endDate) {
    filter.timestamp = {};
    if (startDate) filter.timestamp.$gte = new Date(startDate);
    if (endDate) filter.timestamp.$lte = new Date(endDate);
  }

  return this.find(filter).sort({ timestamp: -1 }).limit(limit).lean();
};

auditLogSchema.statics.findProjectEvents = function (projectId, options = {}) {
  const { startDate, endDate, service, action, limit = 100 } = options;

  const filter = { projectId };

  if (service) filter.service = service;
  if (action) filter.action = action;

  if (startDate || endDate) {
    filter.timestamp = {};
    if (startDate) filter.timestamp.$gte = new Date(startDate);
    if (endDate) filter.timestamp.$lte = new Date(endDate);
  }

  return this.find(filter).sort({ timestamp: -1 }).limit(limit).lean();
};

auditLogSchema.statics.findOrganizationEvents = function (
  organizationId,
  options = {}
) {
  const { startDate, endDate, service, action, limit = 100 } = options;

  const filter = { organizationId };

  if (service) filter.service = service;
  if (action) filter.action = action;

  if (startDate || endDate) {
    filter.timestamp = {};
    if (startDate) filter.timestamp.$gte = new Date(startDate);
    if (endDate) filter.timestamp.$lte = new Date(endDate);
  }

  return this.find(filter).sort({ timestamp: -1 }).limit(limit).lean();
};

auditLogSchema.statics.getDocumentUploadStats = function (
  projectId,
  options = {}
) {
  const { startDate, endDate } = options;

  const matchStage = {
    projectId,
    service: "document-service",
    action: "CREATE",
    api: { $regex: /upload/ },
  };

  if (startDate || endDate) {
    matchStage.timestamp = {};
    if (startDate) matchStage.timestamp.$gte = new Date(startDate);
    if (endDate) matchStage.timestamp.$lte = new Date(endDate);
  }

  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalUploads: { $sum: 1 },
        totalFiles: { $sum: "$documentDetails.fileCount" },
        totalSize: { $sum: "$documentDetails.totalSize" },
        successfulUploads: { $sum: { $cond: ["$success", 1, 0] } },
        failedUploads: { $sum: { $cond: ["$success", 0, 1] } },
        avgDuration: { $avg: "$duration" },
        categoryBreakdown: { $push: "$documentDetails.category" },
      },
    },
  ]);
};

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

module.exports = AuditLog;
