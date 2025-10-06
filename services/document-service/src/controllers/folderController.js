const Logger = require("@leed-ai/logger");
const { ValidationError, NotFoundError } = require("@leed-ai/errors");
const azureBlobService = require("../services/azureBlobService");
const { getEventBus, DOCUMENT_EVENTS } = require("@leed-ai/event-bus");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("folder-controller");

function sanitizeContainerName(organizationName, projectId) {
  let containerName = organizationName
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!/^[a-z0-9]/.test(containerName)) {
    containerName = "leed-" + containerName;
  }

  if (projectId) {
    const shortProjectId = projectId.replace(/-/g, "").substring(0, 8);
    containerName = `${containerName}-${shortProjectId}`;
  }

  if (containerName.length > 63) {
    containerName = containerName.substring(0, 63);
  }
  if (containerName.length < 3) {
    containerName = containerName.padEnd(3, "x");
  }

  return containerName;
}

/**
 * Create folder structure for a company/project
 */
async function createFolderStructure(req, res, next) {
  try {
    const { organizationName, userId, projectId, projectName, organizationId } =
      req.body;

    logger.info("Creating folder structure", {
      organizationName,
      organizationId,
      userId,
      projectId,
      projectName,
    });

    if (
      !organizationName ||
      !userId ||
      !projectName ||
      !projectId ||
      !organizationId
    ) {
      throw new ValidationError(
        "Missing required fields: organizationName, userId, projectId, projectName, organizationId"
      );
    }

    try {
      const eventBus = getEventBus();
      await eventBus.publish(
        DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATION_REQUESTED,
        {
          organizationName,
          organizationId,
          userId,
          projectId,
          projectName,
          correlationId: uuidv4(),
          requestedAt: new Date().toISOString(),
        }
      );

      logger.info("Folder structure creation event published", {
        organizationName,
        organizationId,
        userId,
        projectId,
        projectName,
      });
    } catch (eventError) {
      logger.warn(
        "Failed to publish folder structure creation event:",
        eventError.message
      );
    }

    const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME;

    const folderStructure = await azureBlobService.createProjectStructure({
      containerName,
      organizationName,
      userId,
      projectId,
      projectName,
    });

    logger.info("Folder structure created successfully", {
      containerName,
      organizationName,
      userId,
      projectId,
      projectName,
    });

    res.status(201).json({
      success: true,
      message: "Folder structure created successfully",
      data: {
        containerName,
        structure: {
          basicFolders: Object.keys(folderStructure.folders),
          leedCategories: folderStructure.leedStructure.length,
          totalSubfolders: folderStructure.leedStructure.reduce(
            (total, cat) => total + cat.subfolders.length,
            0
          ),
        },
        createdAt: new Date().toISOString(),
        createdBy: userId,
        containerUrl: `https://${process.env.AZURE_STORAGE_ACCOUNT_NAME || "your-storage-account"}.blob.core.windows.net/${containerName}`,
      },
    });
  } catch (error) {
    logger.error("Failed to create folder structure:", error);
    next(error);
  }
}

/**
 * Get folder structure for a container
 */
async function getFolderStructure(req, res, next) {
  try {
    const { containerId } = req.params;

    logger.info("Getting folder structure", { containerId });

    const structure = await azureBlobService.getFolderStructure(containerId);

    if (!structure) {
      throw new NotFoundError("Folder structure not found");
    }

    res.json({
      success: true,
      data: structure,
    });
  } catch (error) {
    logger.error("Failed to get folder structure:", error);
    next(error);
  }
}

/**
 * Delete folder structure
 */
async function deleteFolderStructure(req, res, next) {
  try {
    const { containerId } = req.params;

    logger.info("Deleting folder structure", { containerId });

    await azureBlobService.deleteContainer(containerId);

    logger.info("Folder structure deleted successfully", { containerId });

    res.json({
      success: true,
      message: "Folder structure deleted successfully",
    });
  } catch (error) {
    logger.error("Failed to delete folder structure:", error);
    next(error);
  }
}

module.exports = {
  createFolderStructure,
  getFolderStructure,
  deleteFolderStructure,
  sanitizeContainerName,
};
