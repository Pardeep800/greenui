const Logger = require("@leed-ai/logger");
const storageSyncService = require("../services/storageSyncService");

const logger = new Logger("initial-storage-sync");

async function performInitialStorageSync(projectId, organizationId) {
  try {
    logger.info("Performing initial storage sync", {
      projectId,
      organizationId,
    });

    const syncResult = await storageSyncService.syncProjectStorage(
      projectId,
      organizationId
    );

    if (syncResult) {
      logger.info("Initial storage sync completed successfully", {
        projectId,
        totalFiles: syncResult.files.length,
        usedStorage: syncResult.usedStorage,
      });
      return syncResult;
    } else {
      logger.warn("No storage data found for initial sync", { projectId });
      return null;
    }
  } catch (error) {
    logger.error("Failed to perform initial storage sync:", error);
    throw error;
  }
}

module.exports = {
  performInitialStorageSync,
};
