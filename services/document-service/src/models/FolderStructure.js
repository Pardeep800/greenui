const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const folderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    path: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        "folder",
        "leed_category",
        "leed_subfolder",
        "standard_folder",
        "project_folder",
        "archive_folder",
      ],
      default: "folder",
    },
    category: {
      type: String,
      trim: true,
      // LEED categories: PI, IP, LT, SS, WE, EA, MR, IEQ, IN
    },
    size: {
      type: Number,
      default: 0,
    },
    documentCount: {
      type: Number,
      default: 0,
    },
    lastModified: {
      type: Date,
      default: Date.now,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const folderStructureSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: uuidv4,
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
    projectId: {
      type: String,
      index: true,
      default: null,
    },
    basePath: {
      type: String,
      required: true,
      trim: true,
    },
    structureType: {
      type: String,
      enum: [
        "basic",
        "leed_project_structure",
        "project_leed_structure",
        "company_root",
        "user_personal",
        "project_specific",
      ],
      required: true,
      index: true,
    },
    folders: [folderSchema],
    metadata: {
      organizationName: {
        type: String,
        trim: true,
      },
      projectName: {
        type: String,
        trim: true,
      },
      leedVersion: {
        type: String,
        enum: ["v4", "v4.1", "v5"],
        default: "v4",
      },
      createdFor: {
        type: String,
        enum: [
          "company_setup",
          "project_setup",
          "user_setup",
          "manual_creation",
          "migration",
        ],
      },
      totalFolders: {
        type: Number,
        default: 0,
      },
      totalSize: {
        type: Number,
        default: 0,
      },
      totalDocuments: {
        type: Number,
        default: 0,
      },
      lastSyncAt: {
        type: Date,
      },
      tags: [
        {
          type: String,
          trim: true,
        },
      ],
      createdAt: {
        type: String,
      },
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    archivedAt: {
      type: Date,
    },
    archivedBy: {
      type: String,
    },
    archivePath: {
      type: String,
      trim: true,
    },
    archiveReason: {
      type: String,
      enum: [
        "project_deleted",
        "company_deleted",
        "user_deleted",
        "manual_archive",
        "retention_policy",
        "data_migration",
      ],
    },
    permissions: {
      read: [
        {
          type: String, // userId
        },
      ],
      write: [
        {
          type: String, // userId
        },
      ],
      admin: [
        {
          type: String, // userId
        },
      ],
    },
    syncStatus: {
      type: String,
      enum: ["pending", "syncing", "synced", "failed", "partial"],
      default: "synced",
    },
    lastSyncError: {
      message: String,
      timestamp: Date,
      code: String,
    },
    version: {
      type: Number,
      default: 1,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
    createdBy: {
      type: String,
      required: true,
    },
    updatedBy: {
      type: String,
    },
  },
  {
    timestamps: true,
    collection: "folder_structures",
    toJSON: {
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform: function (doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Indexes for performance
folderStructureSchema.index({ organizationId: 1, structureType: 1 });
folderStructureSchema.index({ organizationId: 1, projectId: 1 });
folderStructureSchema.index({ organizationId: 1, isActive: 1 });
folderStructureSchema.index({ structureType: 1, isActive: 1 });
folderStructureSchema.index({ createdAt: -1 });
folderStructureSchema.index({ "folders.path": 1 });
folderStructureSchema.index({ "folders.type": 1 });

// Compound indexes
folderStructureSchema.index({
  organizationId: 1,
  structureType: 1,
  isActive: 1,
});
folderStructureSchema.index({
  organizationId: 1,
  projectId: 1,
  isActive: 1,
});

// Text search index
folderStructureSchema.index({
  "folders.name": "text",
  "folders.path": "text",
  "metadata.organizationName": "text",
  "metadata.projectName": "text",
});

// Virtual for total folder count
folderStructureSchema.virtual("totalFolders").get(function () {
  return this.folders ? this.folders.length : 0;
});

// Virtual for folder paths
folderStructureSchema.virtual("folderPaths").get(function () {
  return this.folders ? this.folders.map((f) => f.path) : [];
});

// Pre-save middleware
folderStructureSchema.pre("save", function (next) {
  this.updatedAt = new Date();

  if (this.folders && this.folders.length > 0) {
    this.metadata.totalFolders = this.folders.length;
  }

  // Set updatedBy if not provided
  if (this.isModified() && !this.updatedBy) {
    this.updatedBy = this.createdBy;
  }

  next();
});

// Pre-update middleware
folderStructureSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate"],
  function (next) {
    this.set({ updatedAt: new Date() });
    next();
  }
);

// Instance methods
folderStructureSchema.methods.addFolder = function (folder) {
  if (!this.folders) {
    this.folders = [];
  }

  // Check if folder already exists
  const existingFolder = this.folders.find((f) => f.path === folder.path);
  if (!existingFolder) {
    this.folders.push(folder);
    this.metadata.totalFolders = this.folders.length;
  }

  return this;
};

folderStructureSchema.methods.removeFolder = function (folderPath) {
  if (this.folders) {
    this.folders = this.folders.filter((f) => f.path !== folderPath);
    this.metadata.totalFolders = this.folders.length;
  }

  return this;
};

folderStructureSchema.methods.getFoldersByType = function (type) {
  return this.folders ? this.folders.filter((f) => f.type === type) : [];
};

folderStructureSchema.methods.getFoldersByCategory = function (category) {
  return this.folders
    ? this.folders.filter((f) => f.category === category)
    : [];
};

folderStructureSchema.methods.updateFolderStats = function (folderPath, stats) {
  const folder = this.folders
    ? this.folders.find((f) => f.path === folderPath)
    : null;
  if (folder) {
    folder.size = stats.size || folder.size;
    folder.documentCount = stats.documentCount || folder.documentCount;
    folder.lastModified = new Date();
  }

  return this;
};

folderStructureSchema.methods.archive = function (
  archivedBy,
  reason = "manual_archive"
) {
  this.isActive = false;
  this.isArchived = true;
  this.archivedAt = new Date();
  this.archivedBy = archivedBy;
  this.archiveReason = reason;

  return this;
};

folderStructureSchema.methods.restore = function () {
  this.isActive = true;
  this.isArchived = false;
  this.archivedAt = undefined;
  this.archivedBy = undefined;
  this.archiveReason = undefined;
  this.archivePath = undefined;

  return this;
};

// Static methods
folderStructureSchema.statics.findByCompany = function (
  organizationId,
  options = {}
) {
  const query = { organizationId, ...options };
  return this.find(query).sort({ createdAt: -1 });
};

folderStructureSchema.statics.findByProject = function (
  organizationId,
  projectId,
  options = {}
) {
  const query = { organizationId, projectId, ...options };
  return this.find(query).sort({ createdAt: -1 });
};

folderStructureSchema.statics.findLEEDStructures = function (
  organizationId,
  options = {}
) {
  const query = {
    organizationId,
    structureType: {
      $in: ["leed_project_structure", "project_leed_structure"],
    },
    ...options,
  };
  return this.find(query).sort({ createdAt: -1 });
};

folderStructureSchema.statics.getCompanyStats = function (organizationId) {
  return this.aggregate([
    { $match: { organizationId, isActive: true } },
    {
      $group: {
        _id: "$structureType",
        count: { $sum: 1 },
        totalFolders: { $sum: "$metadata.totalFolders" },
        totalSize: { $sum: "$metadata.totalSize" },
        totalDocuments: { $sum: "$metadata.totalDocuments" },
      },
    },
  ]);
};

const FolderStructure = mongoose.model(
  "FolderStructure",
  folderStructureSchema
);

module.exports = FolderStructure;
