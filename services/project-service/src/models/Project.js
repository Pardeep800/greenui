const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");
const Logger = require("@leed-ai/logger");

const logger = new Logger("project-model");

const projectOwnerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Owner name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email address is required"],
      trim: true,
      lowercase: true,
    },
    contactNumber: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
    },
    state: {
      type: String,
      trim: true,
    },
    zipCode: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    teamId: {
      type: String,
      required: true,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const progressSchema = new mongoose.Schema(
  {
    completionPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    currentScore: {
      type: Number,
      default: 0,
    },
    targetScore: {
      type: Number,
      required: false,
    },
    lastAnalysisDate: Date,
    nextMilestone: String,
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    projectId: {
      type: String,
      unique: true,
      default: uuidv4,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Project name is required"],
      trim: true,
      maxLength: [200, "Project name cannot exceed 200 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxLength: [1000, "Description cannot exceed 1000 characters"],
    },
    organizationId: {
      type: String,
      required: [true, "Organization ID is required"],
      index: true,
    },

    storage: {
      usedStorage: {
        type: Number,
        default: 0,
      },
      maxStorage: {
        type: Number,
        default: process.env.PROJECT_MAX_STORAGE || 8000000000,
      },
      storagePath: {
        type: String,
        default: function () {
          return `${process.env.AZURE_STORAGE_ACCOUNT_NAME || "default-storage"}/${this.organizationId || "default-org"}/${this.projectId || "default-project"}`;
        },
      },
      files: [
        {
          fileName: String,
          fileSize: Number,
          mimeType: String,
          uploadedAt: Date,
          uploadedBy: String,
          blobPath: String,
          documentId: String,
          folderType: String,
        },
      ],
    },

    latitude: {
      type: Number,
      required: [true, "Latitude is required"],
      min: [-90, "Latitude must be between -90 and 90"],
      max: [90, "Latitude must be between -90 and 90"],
    },
    longitude: {
      type: Number,
      required: [true, "Longitude is required"],
      min: [-180, "Longitude must be between -180 and 180"],
      max: [180, "Longitude must be between -180 and 180"],
    },
    version: {
      type: String,
      required: [true, "Version is required"],
      enum: ["v4", "v4.1"],
      default: "v4.1",
    },
    guidelines: {
      type: String,
      required: [true, "Guidelines are required"],
    },
    targetLevel: {
      type: String,
      required: [true, "Target level is required"],
      enum: ["certified", "silver", "gold", "platinum"],
    },
    stage: {
      type: String,
      required: [true, "Project stage is required"],
      enum: [
        "planning",
        "design",
        "construction",
        "operation",
        "completed",
        "concept",
        "schematic",
        "detailed_design",
        "construction",
      ],
      default: "planning",
    },
    country: {
      type: Number,
    },
    city: {
      type: Number,
    },
    state: {
      type: Number,
    },
    numberOfBuildings: {
      type: Number,
      required: [true, "Number of buildings is required"],
      min: [1, "Number of buildings must be at least 1"],
    },
    typology: {
      type: String,
      required: [true, "Project typology is required"],
      enum: [
        "office",
        "retail",
        "residential",
        "schools",
        "data_centres",
        "warehouse_and_distribution_centre",
        "core_and_shell",
        "healthcare",
        "education",
        "hospitality",
        "industrial",
        "mixed_use",
        "existing_buildings",
      ],
    },
    strategy: {
      type: String,
      required: [true, "Project strategy is required"],
      enum: [
        "construction",
        "major_renovation",
        "core_shell",
        "campus",
        "construction",
        "tenant_improvement",
        "individual_project",
        "campus",
        "group",
        "city",
        "community",
      ],
    },
    builtUpArea: {
      type: Number,
      required: [true, "Built-up area is required"],
      min: [0, "Built-up area must be a positive number"],
    },
    assignedTeam: {
      type: String,
    },
    projectOwner: {
      type: projectOwnerSchema,
      required: [true, "Project owner details are required"],
    },
    leedCertificationEligible: {
      type: Boolean,
      required: [
        true,
        "LEED certification eligibility confirmation is required",
      ],
      default: false,
    },
    unitType: {
      type: String,
      require: false,
    },
    status: {
      type: String,
      enum: [
        "draft",
        "active",
        "on_hold",

        "completed",
        "cancelled",
        "archived",
      ],
      default: "active",
      index: true,
    },
    ratingSystem: {
      type: String,
      required: false,
    },
    progress: {
      type: progressSchema,
      default: () => ({}),
    },
    assignedTeams: [teamSchema],
    assignedUsers: [
      {
        userId: {
          type: String,
          required: true,
        },
        role: {
          type: String,
          enum: ["viewer", "contributor", "manager", "consultant", "admin"],
          default: "viewer",
        },
        permissions: [String],
        assignedAt: {
          type: Date,
          default: Date.now,
        },
        assignedBy: String,
      },
    ],
    timeline: {
      startDate: Date,
      endDate: Date,
      milestones: [
        {
          name: String,
          dueDate: Date,
          status: {
            type: String,
            enum: ["pending", "in_progress", "completed", "overdue"],
            default: "pending",
          },
        },
      ],
    },
    documentContainerPath: String,
    metadata: {
      grossFloorArea: Number,
      buildingType: String,
      certificationBody: String,
      projectValue: Number,
      sustainabilityGoals: [String],
    },
    tags: [String],
    analysisHistory: [
      {
        score: Number,
        analysisDate: {
          type: Date,
          default: Date.now,
        },
        analysisBy: String,
        data: mongoose.Schema.Types.Mixed,
      },
    ],
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: {
      type: String,
      required: [true, "Creator ID is required"],
      index: true,
    },
    updatedBy: String,
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

projectSchema.index({ organizationId: 1, status: 1 });
projectSchema.index({ createdBy: 1, status: 1 });
projectSchema.index({ "assignedUsers.userId": 1 });
projectSchema.index({ createdAt: -1 });
projectSchema.index({ updatedAt: -1 });
projectSchema.index({ latitude: 1, longitude: 1 });

projectSchema.plugin(mongoosePaginate);

projectSchema.virtual("projectAge").get(function () {
  return Math.floor((Date.now() - this.createdAt) / (1000 * 60 * 60 * 24));
});

projectSchema.virtual("isOverdue").get(function () {
  if (!this.timeline?.endDate) return false;
  return new Date() > this.timeline.endDate && this.status !== "completed";
});

projectSchema.virtual("coordinates").get(function () {
  return {
    latitude: this.latitude,
    longitude: this.longitude,
  };
});

projectSchema.pre("save", async function (next) {
  try {
    this.updatedAt = new Date();

    const minScores = {
      certified: 40,
      silver: 50,
      gold: 60,
      platinum: 80,
    };

    if (this.isModified("targetLevel") || this.isNew) {
      this.progress.targetScore = minScores[this.targetLevel];

      if (
        this.progress.currentScore > 0 &&
        this.progress.currentScore < minScores[this.targetLevel]
      ) {
        logger.warn(
          `Project ${this.projectId}: Current score ${this.progress.currentScore} is below minimum required ${minScores[this.targetLevel]} for ${this.targetLevel} certification`
        );
      }
    }

    if (!this.documentContainerPath) {
      this.documentContainerPath = `organizations/${this.organizationId}/projects/${this.projectId}`;
    }

    next();
  } catch (error) {
    logger.error("Error in project pre-save middleware:", error);
    next(error);
  }
});

projectSchema.post("save", async function (doc, next) {
  try {
    if (doc.isNew) {
      try {
        const { getEventBusIntegration } = require("@leed-ai/event-bus");
        const eventBus = getEventBusIntegration();

        await eventBus.publish("project.created", {
          projectId: doc.projectId,
          name: doc.name,
          organizationId: doc.organizationId,
          createdBy: doc.createdBy,
          targetLevel: doc.targetLevel,
          guidelines: doc.guidelines,
          createdAt: doc.createdAt,
          correlationId: uuidv4(),
        });

        logger.info(
          `Project created event published for project: ${doc.projectId}`
        );
      } catch (eventError) {
        logger.warn(
          "Failed to publish project created event:",
          eventError.message
        );
      }
    }
    next();
  } catch (error) {
    logger.error("Error in project post-save middleware:", error);
    next(error);
  }
});

projectSchema.methods.updateStatus = async function (
  newStatus,
  updatedBy,
  reason
) {
  const previousStatus = this.status;
  this.status = newStatus;
  this.updatedBy = updatedBy;

  try {
    const { getEventBusIntegration } = require("@leed-ai/event-bus");
    const eventBus = getEventBusIntegration();

    await eventBus.publish("project.status.changed", {
      projectId: this.projectId,
      previousStatus,
      newStatus,
      changedBy: updatedBy,
      reason,
      changedAt: new Date(),
      correlationId: uuidv4(),
    });
  } catch (eventError) {
    logger.warn(
      "Failed to emit project status changed event:",
      eventError.message
    );
  }

  return this;
};

projectSchema.methods.addAnalysis = function (analysisData) {
  this.analysisHistory.push(analysisData);
  this.progress.lastAnalysisDate = new Date();
  this.progress.currentScore = analysisData.score;
  return this.save();
};

projectSchema.methods.addUserToProject = function (
  userId,
  role = "viewer",
  permissions = [],
  assignedBy
) {
  // Check if user is already assigned
  const existingUser = this.assignedUsers.find(
    (user) => user.userId === userId
  );

  if (existingUser) {
    // Update existing assignment
    existingUser.role = role;
    existingUser.permissions = permissions;
    existingUser.assignedBy = assignedBy;
    existingUser.assignedAt = new Date();
  } else {
    // Add new user assignment
    this.assignedUsers.push({
      userId,
      role,
      permissions,
      assignedBy,
      assignedAt: new Date(),
    });
  }

  return this.save();
};

projectSchema.methods.removeUserFromProject = function (userId, removedBy) {
  this.assignedUsers = this.assignedUsers.filter(
    (user) => user.userId !== userId
  );
  this.updatedBy = removedBy;
  return this.save();
};

projectSchema.methods.calculateProgress = function () {
  const totalCredits = this.leedConfigurations?.selectedCredits?.length || 0;
  if (totalCredits === 0) return 0;

  const completedCredits = this.leedConfigurations.selectedCredits.filter(
    (credit) => credit.currentPoints > 0
  ).length;

  this.progress.completionPercentage = Math.round(
    (completedCredits / totalCredits) * 100
  );
  return this.progress.completionPercentage;
};

projectSchema.statics.findByCompany = function (
  organizationId,
  userId,
  options = {}
) {
  const query = { organizationId, isDeleted: false };

  if (userId) {
    query["$or"] = [
      { createdBy: userId },
      { "assignedUsers.userId": userId },
      { "assignedTeams.teamId": userId },
    ];
  }

  if (options.status) {
    query.status = options.status;
  }

  return this.find(query).sort({ createdAt: -1 });
};

projectSchema.statics.findByUser = function (userId, options = {}) {
  const query = {
    $or: [{ createdBy: userId }, { "assignedUsers.userId": userId }],
    isDeleted: false,
  };

  if (options.status) {
    query.status = options.status;
  }

  return this.find(query).sort({ updatedAt: -1 });
};

projectSchema.statics.getProjectStats = function (organizationId) {
  return this.aggregate([
    { $match: { organizationId, isDeleted: false } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgScore: { $avg: "$progress.currentScore" },
      },
    },
  ]);
};

projectSchema.statics.findByLocation = function (
  lat,
  lng,
  radius = parseInt(process.env.DEFAULT_RADIUS_KM) || 50
) {
  const radiusInRadians = radius / 6371;

  return this.find({
    latitude: {
      $gte: lat - radiusInRadians,
      $lte: lat + radiusInRadians,
    },
    longitude: {
      $gte: lng - radiusInRadians,
      $lte: lng + radiusInRadians,
    },
    isDeleted: false,
  });
};

projectSchema.methods.getStorageStats = function (filter = {}) {
  const files = this.storage.files || [];
  let filteredFiles = files;

  if (filter.extension) {
    const extensions = Array.isArray(filter.extension)
      ? filter.extension
      : [filter.extension];
    filteredFiles = files.filter((file) => {
      const fileExt = file.fileName.split(".").pop().toLowerCase();
      return extensions.includes(fileExt);
    });
  }

  if (filter.folderType) {
    filteredFiles = filteredFiles.filter(
      (file) => file.folderType === filter.folderType
    );
  }

  if (filter.dateRange) {
    const { startDate, endDate } = filter.dateRange;
    filteredFiles = filteredFiles.filter((file) => {
      const uploadDate = new Date(file.uploadedAt);
      return (
        uploadDate >= new Date(startDate) && uploadDate <= new Date(endDate)
      );
    });
  }

  const totalSize = filteredFiles.reduce(
    (sum, file) => sum + (file.fileSize || 0),
    0
  );
  const fileCount = filteredFiles.length;

  const extensionBreakdown = {};
  filteredFiles.forEach((file) => {
    const ext = file.fileName.split(".").pop().toLowerCase();
    if (!extensionBreakdown[ext]) {
      extensionBreakdown[ext] = { count: 0, size: 0 };
    }
    extensionBreakdown[ext].count++;
    extensionBreakdown[ext].size += file.fileSize || 0;
  });

  const folderBreakdown = {};
  filteredFiles.forEach((file) => {
    const folder = file.folderType || "unknown";
    if (!folderBreakdown[folder]) {
      folderBreakdown[folder] = { count: 0, size: 0 };
    }
    folderBreakdown[folder].count++;
    folderBreakdown[folder].size += file.fileSize || 0;
  });

  return {
    totalFiles: fileCount,
    totalSize: totalSize,
    maxStorage: this.storage.maxStorage,
    usedStorage: this.storage.usedStorage || 0,
    storageUtilization:
      ((this.storage.usedStorage || 0) / this.storage.maxStorage) * 100,
    extensionBreakdown,
    folderBreakdown,
    files: filteredFiles.map((file) => ({
      fileName: file.fileName,
      fileSize: file.fileSize,
      mimeType: file.mimeType,
      uploadedAt: file.uploadedAt,
      uploadedBy: file.uploadedBy,
      folderType: file.folderType,
      documentId: file.documentId,
    })),
  };
};

projectSchema.methods.addFileToStorage = function (fileData) {
  if (!this.storage.files) {
    this.storage.files = [];
  }

  this.storage.files.push({
    fileName: fileData.fileName,
    fileSize: fileData.fileSize,
    mimeType: fileData.mimeType,
    uploadedAt: fileData.uploadedAt || new Date(),
    uploadedBy: fileData.uploadedBy,
    blobPath: fileData.blobPath,
    documentId: fileData.documentId,
    folderType: fileData.folderType,
  });

  this.storage.usedStorage =
    (this.storage.usedStorage || 0) + fileData.fileSize;
  return this.save();
};

projectSchema.methods.removeFileFromStorage = function (documentId) {
  const fileIndex = this.storage.files.findIndex(
    (file) => file.documentId === documentId
  );
  if (fileIndex > -1) {
    const file = this.storage.files[fileIndex];
    this.storage.usedStorage = (this.storage.usedStorage || 0) - file.fileSize;
    this.storage.files.splice(fileIndex, 1);
  }
  return this.save();
};

const Project = mongoose.model("Project", projectSchema);

module.exports = Project;
