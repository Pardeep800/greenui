const Logger = require("@leed-ai/logger");
const { ValidationError, NotFoundError } = require("@leed-ai/errors");
const azureBlobService = require("../services/azureBlobService");

const logger = new Logger("storage-controller");

async function getProjectStorage(req, res, next) {
  try {
    const { projectId } = req.params;
    const {
      extension,
      folderType,
      startDate,
      endDate,
      isDeleted = false,
    } = req.query;
    const organizationId = req.user.organizationId;

    logger.info("Getting project storage", {
      projectId,
      organizationId,
      filters: { extension, folderType, startDate, endDate, isDeleted },
    });

    const containerName =
      process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
    const basePath = `${organizationId}/${projectId}`;

    const storageDetails = await azureBlobService.getProjectStorageDetails({
      containerName,
      basePath,
      organizationId,
      projectId,
      filters: {
        extension: extension
          ? Array.isArray(extension)
            ? extension
            : extension.split(",")
          : null,
        folderType,
        startDate,
        endDate,
        isDeleted: isDeleted === "true",
      },
    });

    if (!storageDetails) {
      throw new NotFoundError("Project storage not found");
    }

    res.json({
      success: true,
      message: "Project storage retrieved successfully",
      data: storageDetails,
    });

    logger.info(`Project storage retrieved: ${projectId}`, {
      projectId,
      totalFiles: storageDetails.totalFiles,
      totalSize: storageDetails.totalSize,
    });
  } catch (error) {
    logger.error("Failed to get project storage:", error);
    next(error);
  }
}

async function generateSasToken(req, res, next) {
  try {
    const { projectId } = req.params;
    const { blobName, permissions = "r", expiresInMinutes = 60 } = req.body;
    const organizationId = req.user.organizationId;

    if (!blobName) {
      throw new ValidationError("Blob name is required");
    }

    logger.info("Generating SAS token", {
      projectId,
      organizationId,
      blobName,
      permissions,
      expiresInMinutes,
    });

    const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
    const fullBlobName = `${organizationId}/${projectId}/${blobName}`;

    const sasData = await azureBlobService.generateSasToken({
      containerName,
      blobName: fullBlobName,
      permissions,
      expiresInMinutes: parseInt(expiresInMinutes),
    });

    res.json({
      success: true,
      message: "SAS token generated successfully",
      data: {
        ...sasData,
        originalBlobName: blobName,
        fullBlobName,
        containerName,
      },
    });

    logger.info(`SAS token generated for blob: ${blobName}`, {
      projectId,
      blobName,
      expiresOn: sasData.expiresOn,
    });
  } catch (error) {
    logger.error("Failed to generate SAS token:", error);
    next(error);
  }
}

async function generateBulkSasTokens(req, res, next) {
  try {
    const { projectId } = req.params;
    const { blobNames, permissions = "r", expiresInMinutes = 60 } = req.body;
    const organizationId = req.user.organizationId;

    if (!Array.isArray(blobNames) || blobNames.length === 0) {
      throw new ValidationError("Blob names array is required and cannot be empty");
    }

    if (blobNames.length > 100) {
      throw new ValidationError("Maximum 100 blob names allowed per request");
    }

    logger.info("Generating bulk SAS tokens", {
      projectId,
      organizationId,
      blobCount: blobNames.length,
      permissions,
      expiresInMinutes,
    });

    const containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
    const fullBlobNames = blobNames.map(blobName => `${organizationId}/${projectId}/${blobName}`);

    const result = await azureBlobService.generateBulkSasTokens({
      containerName,
      blobNames: fullBlobNames,
      permissions,
      expiresInMinutes: parseInt(expiresInMinutes),
    });

    const responseData = {
      ...result,
      originalBlobNames: blobNames,
      fullBlobNames,
      containerName,
      results: result.results.map(item => ({
        ...item,
        originalBlobName: item.blobName.replace(`${organizationId}/${projectId}/`, ""),
      })),
    };

    res.json({
      success: true,
      message: "Bulk SAS tokens generated successfully",
      data: responseData,
    });

    logger.info(`Bulk SAS tokens generated: ${result.summary.successful}/${result.summary.total}`, {
      projectId,
      successful: result.summary.successful,
      failed: result.summary.failed,
    });
  } catch (error) {
    logger.error("Failed to generate bulk SAS tokens:", error);
    next(error);
  }
}

module.exports = {
  getProjectStorage,
  generateSasToken,
  generateBulkSasTokens,
};
