const Logger = require("@leed-ai/logger");
const { getEventBus, DOCUMENT_EVENTS } = require("@leed-ai/event-bus");
const azureBlobService = require("../services/azureBlobService");

const logger = new Logger("folder-structure-listener");

class FolderStructureListener {
  constructor() {
    this.eventBus = null;
    this.containerName =
      process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      await this.setupListeners();
      logger.info("Folder structure event listener initialized");
    } catch (error) {
      logger.error("Failed to initialize folder structure listener:", error);
      throw error;
    }
  }

  async setupListeners() {
    // Listen for folder structure creation requests
    await this.eventBus.subscribe(
      DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATION_REQUESTED,
      this.handleFolderStructureCreationRequest.bind(this)
    );

    logger.info("Folder structure event listeners registered");
  }

  async handleFolderStructureCreationRequest(event) {
    try {
      // Extract data from the event envelope
      const eventData = event.data || event;

      const {
        organizationName,
        organizationId,
        userId,
        projectId,
        projectName,
        correlationId,
        requestedBy,
      } = eventData;

      logger.info("Handling folder structure creation request", {
        organizationName,
        organizationId,
        userId,
        requestedBy,
        projectId,
        projectName,
        correlationId,
      });

      // Validate required fields - use either userId or requestedBy
      const actualUserId = userId || requestedBy;
      if (!actualUserId) {
        throw new Error(
          "User ID (userId or requestedBy) is required for folder structure creation"
        );
      }
      if (!projectName) {
        throw new Error(
          "Project name is required for folder structure creation"
        );
      }

      // Create the folder structure
      const folderStructure = await azureBlobService.createProjectStructure({
        containerName: this.containerName,
        organizationId,
        organizationName: organizationName || "default-company",
        userId: actualUserId,
        projectId,
        projectName,
      });

      // Emit success event
      await this.eventBus.publish(DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATED, {
        organizationName,
        userId,
        projectId,
        projectName,
        organizationId,
        structure: {
          basicFolders: Object.keys(folderStructure.folders),
          leedCategories: folderStructure.leedStructure.length,
          totalSubfolders: folderStructure.leedStructure.reduce(
            (total, cat) => total + cat.subfolders.length,
            0
          ),
        },
        containerName: this.containerName,
        basePath: folderStructure.basePath,
        storagePath: `${process.env.AZURE_STORAGE_ACCOUNT_NAME || "default-storage"}/${organizationId}/${projectId}`,
        correlationId,
        createdAt: new Date().toISOString(),
      });

      logger.info("Folder structure created successfully via event", {
        organizationName,
        userId,
        projectId,
        projectName,
        correlationId,
      });
    } catch (error) {
      logger.error(
        "Failed to handle folder structure creation request:",
        error
      );

      // Emit failure event
      try {
        const eventData = event.data || event;
        await this.eventBus.publish(
          DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATION_FAILED,
          {
            organizationName: eventData.organizationName,
            organizationId: eventData.organizationId,
            userId: eventData.userId || eventData.requestedBy,
            projectId: eventData.projectId,
            projectName: eventData.projectName,
            correlationId: eventData.correlationId,
            error: error.message,
            failedAt: new Date().toISOString(),
          }
        );
      } catch (emitError) {
        logger.error("Failed to emit failure event:", emitError);
      }
    }
  }
}

module.exports = FolderStructureListener;
