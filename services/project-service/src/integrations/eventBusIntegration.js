const {
  getEventBus,
  PROJECT_EVENTS,
  USER_EVENTS,
  DOCUMENT_EVENTS,
} = require("@leed-ai/event-bus");
const Logger = require("@leed-ai/logger");

const logger = new Logger("project-event-bus");

class ProjectEventBusIntegration {
  constructor() {
    this.eventBus = null;
    this.initialized = false;
  }

  async initialize() {
    try {
      if (this.initialized) {
        return this.eventBus;
      }

      this.eventBus = getEventBus();
      await this.eventBus.connect();

      // Subscribe to relevant events
      await this.setupSubscriptions();

      this.initialized = true;
      logger.info("Project service event bus initialized successfully");

      return this.eventBus;
    } catch (error) {
      logger.error("Failed to initialize event bus:", error);
      throw error;
    }
  }

  async setupSubscriptions() {
    try {
      // Subscribe to user-related events
      await this.eventBus.subscribe(
        "user.created",
        this.handleUserCreated.bind(this)
      );
      await this.eventBus.subscribe(
        "user.updated",
        this.handleUserUpdated.bind(this)
      );
      await this.eventBus.subscribe(
        "user.deleted",
        this.handleUserDeleted.bind(this)
      );

      // Subscribe to organization-related events
      await this.eventBus.subscribe(
        "organization.updated",
        this.handleOrganizationUpdated.bind(this)
      );
      await this.eventBus.subscribe(
        "organization.deleted",
        this.handleOrganizationDeleted.bind(this)
      );

      // Subscribe to team-related events
      await this.eventBus.subscribe(
        "team.created",
        this.handleTeamCreated.bind(this)
      );
      await this.eventBus.subscribe(
        "team.updated",
        this.handleTeamUpdated.bind(this)
      );
      await this.eventBus.subscribe(
        "team.deleted",
        this.handleTeamDeleted.bind(this)
      );

      // Subscribe to document-related events
      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_UPLOADED,
        this.handleDocumentUploaded.bind(this)
      );
      await this.eventBus.subscribe(
        "document.analyzed",
        this.handleDocumentAnalyzed.bind(this)
      );
      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATED,
        this.handleFolderStructureCreated.bind(this)
      );
      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_DELETED,
        this.handleDocumentDeleted.bind(this)
      );
      await this.eventBus.subscribe(
        DOCUMENT_EVENTS.STORAGE_UPDATED,
        this.handleStorageUpdated.bind(this)
      );

      // Subscribe to analysis-related events
      await this.eventBus.subscribe(
        "analysis.completed",
        this.handleAnalysisCompleted.bind(this)
      );
      await this.eventBus.subscribe(
        "scoring.updated",
        this.handleScoringUpdated.bind(this)
      );

      logger.info("Event subscriptions set up successfully");
    } catch (error) {
      logger.error("Failed to set up event subscriptions:", error);
      throw error;
    }
  }

  // Event handlers
  async handleUserCreated(eventData) {
    try {
      logger.info("Handling user created event", {
        userId: eventData.userId,
        organizationId: eventData.organizationId,
      });

      // Handle user creation logic if needed
      // For example, auto-assign user to certain projects based on role
    } catch (error) {
      logger.error("Error handling user created event:", error);
    }
  }

  async handleUserUpdated(eventData) {
    try {
      logger.info("Handling user updated event", {
        userId: eventData.userId,
        changes: eventData.changes,
      });

      // Update user references in projects if needed
      const Project = require("../models/Project");

      if (eventData.changes.organizationId) {
        // If user's organization changed, remove them from projects in old organization
        await Project.updateMany(
          { "assignedUsers.userId": eventData.userId },
          { $pull: { assignedUsers: { userId: eventData.userId } } }
        );
      }
    } catch (error) {
      logger.error("Error handling user updated event:", error);
    }
  }

  async handleUserDeleted(eventData) {
    try {
      logger.info("Handling user deleted event", {
        userId: eventData.userId,
      });

      // Remove user from all project assignments
      const Project = require("../models/Project");

      await Project.updateMany(
        { "assignedUsers.userId": eventData.userId },
        { $pull: { assignedUsers: { userId: eventData.userId } } }
      );

      logger.info("User removed from all project assignments", {
        userId: eventData.userId,
      });
    } catch (error) {
      logger.error("Error handling user deleted event:", error);
    }
  }

  async handleOrganizationUpdated(eventData) {
    try {
      logger.info("Handling organization updated event", {
        organizationId: eventData.organizationId,
        changes: eventData.changes,
      });

      // Handle organization updates that might affect projects
    } catch (error) {
      logger.error("Error handling organization updated event:", error);
    }
  }

  async handleOrganizationDeleted(eventData) {
    try {
      logger.info("Handling organization deleted event", {
        organizationId: eventData.organizationId,
      });

      // Archive or delete all projects belonging to the organization
      const Project = require("../models/Project");

      await Project.updateMany(
        { organizationId: eventData.organizationId },
        {
          status: "archived",
          isDeleted: true,
          updatedAt: new Date(),
        }
      );

      logger.info("All projects archived for deleted organization", {
        organizationId: eventData.organizationId,
      });
    } catch (error) {
      logger.error("Error handling organization deleted event:", error);
    }
  }

  async handleTeamCreated(eventData) {
    try {
      logger.info("Handling team created event", {
        teamId: eventData.teamId,
        organizationId: eventData.organizationId,
      });

      // Handle team creation logic if needed
    } catch (error) {
      logger.error("Error handling team created event:", error);
    }
  }

  async handleTeamUpdated(eventData) {
    try {
      logger.info("Handling team updated event", {
        teamId: eventData.teamId,
        changes: eventData.changes,
      });

      // Update team references in projects if needed
    } catch (error) {
      logger.error("Error handling team updated event:", error);
    }
  }

  async handleTeamDeleted(eventData) {
    try {
      logger.info("Handling team deleted event", {
        teamId: eventData.teamId,
      });

      // Remove team assignments from projects
      const Project = require("../models/Project");

      await Project.updateMany(
        { "assignedTeams.teamId": eventData.teamId },
        { $pull: { assignedTeams: { teamId: eventData.teamId } } }
      );

      logger.info("Team removed from all project assignments", {
        teamId: eventData.teamId,
      });
    } catch (error) {
      logger.error("Error handling team deleted event:", error);
    }
  }

  async handleDocumentUploaded(eventData) {
    try {
      logger.info("Handling document uploaded event", {
        documentId: eventData.documentId,
        projectId: eventData.projectId,
        fileSize: eventData.fileSize,
      });

      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: eventData.projectId,
        isDeleted: false,
      });

      if (project) {
        if (eventData.fileSize) {
          project.storage.usedStorage =
            (project.storage.usedStorage || 0) + eventData.fileSize;

          if (!project.storage.files) {
            project.storage.files = [];
          }

          project.storage.files.push({
            fileName: eventData.fileName,
            fileSize: eventData.fileSize,
            mimeType: eventData.mimeType,
            uploadedAt: eventData.uploadedAt,
            uploadedBy: eventData.uploadedBy,
            blobPath: eventData.blobPath,
            documentId: eventData.documentId,
          });

          await project.save();
        }

        await this.eventBus.emit("project.documentUploaded", {
          projectId: project.projectId,
          projectName: project.name,
          documentId: eventData.documentId,
          documentName: eventData.fileName,
          uploadedBy: eventData.uploadedBy,
          uploadedAt: eventData.uploadedAt,
          organizationId: project.organizationId,
          correlationId: eventData.correlationId,
        });
      }
    } catch (error) {
      logger.error("Error handling document uploaded event:", error);
    }
  }

  async handleFolderStructureCreated(eventData) {
    try {
      logger.info("Handling folder structure created event", {
        projectId: eventData.projectId,
        organizationId: eventData.organizationId,
      });

      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: eventData.projectId,
        isDeleted: false,
      });

      if (project) {
        const storagePath =
          eventData.storagePath ||
          `${process.env.AZURE_STORAGE_ACCOUNT_NAME}/${eventData.organizationId}/${eventData.projectId}`;
        project.storage.storagePath = storagePath;
        project.documentContainerPath = eventData.containerName;

        await project.save();

        logger.info("Project storage path updated", {
          projectId: eventData.projectId,
          storagePath: storagePath,
        });
      }
    } catch (error) {
      logger.error("Error handling folder structure created event:", error);
    }
  }

  async handleDocumentDeleted(eventData) {
    try {
      logger.info("Handling document deleted event", {
        documentId: eventData.documentId,
        projectId: eventData.projectId,
      });

      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: eventData.projectId,
        isDeleted: false,
      });

      if (project && eventData.documentId) {
        await project.removeFileFromStorage(eventData.documentId);

        logger.info("File removed from project storage tracking", {
          projectId: eventData.projectId,
          documentId: eventData.documentId,
        });
      }
    } catch (error) {
      logger.error("Error handling document deleted event:", error);
    }
  }

  async handleStorageUpdated(eventData) {
    try {
      logger.info("Handling storage updated event", {
        projectId: eventData.projectId,
        totalUsedStorage: eventData.totalUsedStorage,
        totalFiles: eventData.totalFiles,
        storageData: eventData.storageData ? "present" : "missing",
        fullEventData: eventData,
      });

      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: eventData.projectId,
        isDeleted: false,
      });

      if (!project) {
        logger.warn("Project not found for storage update", {
          projectId: eventData.projectId,
        });
        return;
      }

      // Update storage data
      const storageUpdate = {
        usedStorage: eventData.totalUsedStorage || eventData.usedStorage || 0,
        fileCount: eventData.totalFiles || eventData.fileCount || 0,
        lastUpdated: new Date(),
      };

      // Add files array if present
      if (eventData.storageData && eventData.storageData.files) {
        storageUpdate.files = eventData.storageData.files;
      } else if (eventData.files) {
        storageUpdate.files = eventData.files;
      }

      // Update project storage
      project.storage = {
        ...project.storage,
        ...storageUpdate,
      };

      await project.save();

      logger.info("Project storage updated successfully", {
        projectId: eventData.projectId,
        usedStorage: storageUpdate.usedStorage,
        fileCount: storageUpdate.fileCount,
      });
    } catch (error) {
      logger.error("Error handling storage updated event:", error);
    }
  }

  async handleDocumentAnalyzed(eventData) {
    try {
      logger.info("Handling document analyzed event", {
        documentId: eventData.documentId,
        projectId: eventData.projectId,
        analysisResults: eventData.analysisResults,
      });

      // Update project with analysis results
      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: eventData.projectId,
        isDeleted: false,
      });

      if (project && eventData.analysisResults) {
        // Add analysis to project history
        await project.addAnalysis({
          score: eventData.analysisResults.score,
          recommendations: eventData.analysisResults.recommendations,
          gapAnalysis: eventData.analysisResults.gapAnalysis,
          createdBy: "system",
        });

        // Emit project analysis updated event
        await this.eventBus.emit("project.analysisUpdated", {
          projectId: project.projectId,
          projectName: project.name,
          newScore: eventData.analysisResults.score,
          documentId: eventData.documentId,
          analyzedAt: new Date(),
          organizationId: project.organizationId,
          correlationId: eventData.correlationId,
        });
      }
    } catch (error) {
      logger.error("Error handling document analyzed event:", error);
    }
  }

  async handleAnalysisCompleted(eventData) {
    try {
      // Extract data from event structure
      const data = eventData.data || eventData;

      logger.info("Handling analysis completed event", {
        projectId: data.projectId,
        analysisId: data.analysisId,
        completionPercentage: data.completionPercentage,
        score: data.score,
      });

      // Update project progress based on analysis completion
      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: data.projectId,
        isDeleted: false,
      });

      if (project) {
        // Use completion percentage from event data if provided, otherwise calculate
        if (data.completionPercentage !== undefined) {
          project.progress.completionPercentage = data.completionPercentage;
          logger.info(
            `Set completion percentage from event data: ${data.completionPercentage}%`
          );
        } else {
          project.calculateProgress();
          logger.info(
            `Calculated completion percentage: ${project.progress.completionPercentage}%`
          );
        }

        // Update last analysis date
        project.progress.lastAnalysisDate = new Date();

        await project.save();

        logger.info(
          `Updated project ${data.projectId} completion to ${project.progress.completionPercentage}%`
        );

        // Emit project progress updated event
        await this.eventBus.emit("project.progressUpdated", {
          projectId: project.projectId,
          projectName: project.name,
          progress: project.progress,
          organizationId: project.organizationId,
          correlationId: eventData.correlationId,
        });
      } else {
        logger.warn(
          `Project not found for analysis completion: ${data.projectId}`
        );
      }
    } catch (error) {
      logger.error("Error handling analysis completed event:", error);
    }
  }

  async handleScoringUpdated(eventData) {
    try {
      // Extract data from event structure
      const data = eventData.data || eventData;

      logger.info("Handling scoring updated event", {
        projectId: data.projectId,
        newScore: data.newScore,
      });

      // Update project score and notify stakeholders
      const Project = require("../models/Project");

      const project = await Project.findOne({
        projectId: data.projectId,
        isDeleted: false,
      });

      if (project) {
        project.progress.currentScore = data.newScore;
        project.progress.lastAnalysisDate = new Date();
        await project.save();

        logger.info(
          `Updated project ${data.projectId} score to ${data.newScore}`
        );

        // Emit score notification event
        await this.eventBus.emit("notification.scoreUpdate", {
          projectId: project.projectId,
          projectName: project.name,
          newScore: data.newScore,
          targetScore: project.progress.targetScore,
          targetLevel: project.targetLevel,
          organizationId: project.organizationId,
          assignedUsers: project.assignedUsers,
          correlationId: eventData.correlationId,
        });
      } else {
        logger.warn(`Project not found for scoring update: ${data.projectId}`);
      }
    } catch (error) {
      logger.error("Error handling scoring updated event:", error);
    }
  }

  async emit(eventName, eventData) {
    try {
      if (!this.eventBus) {
        await this.initialize();
      }

      return await this.eventBus.emit(eventName, eventData);
    } catch (error) {
      logger.error("Error emitting event:", error);
      throw error;
    }
  }

  async disconnect() {
    try {
      if (this.eventBus) {
        await this.eventBus.disconnect();
        this.initialized = false;
        logger.info("Event bus disconnected successfully");
      }
    } catch (error) {
      logger.error("Error disconnecting event bus:", error);
      throw error;
    }
  }
}

// Create singleton instance
const projectEventBusIntegration = new ProjectEventBusIntegration();

// Export getter function to ensure initialization
const getEventBusIntegration = async () => {
  return await projectEventBusIntegration.initialize();
};

// Helper function to publish events
const publishEvent = async (eventType, data) => {
  try {
    const eventBus = await getEventBusIntegration();
    await eventBus.emit(eventType, data);

    logger.debug(`Event published: ${eventType}`, {
      eventType,
      dataKeys: Object.keys(data),
    });
  } catch (error) {
    logger.error(`Failed to publish event: ${eventType}`, error);
    throw error;
  }
};

module.exports = {
  getEventBusIntegration,
  ProjectEventBusIntegration,
  publishEvent,
};
