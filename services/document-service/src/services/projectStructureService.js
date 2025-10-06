const Logger = require("@leed-ai/logger");
const { DatabaseError, ValidationError } = require("@leed-ai/errors");
const azureBlobService = require("./azureBlobService");
const FolderStructure = require("../models/FolderStructure");

const logger = new Logger("ProjectStructureService");

class ProjectStructureService {
  constructor() {
    this.initialized = false;
    this.containerName =
      process.env.AZURE_STORAGE_CONTAINER_NAME || "leed-documents";
  }

  async initialize() {
    try {
      this.initialized = true;
      logger.info("✅ Project Structure Service initialized");
    } catch (error) {
      logger.error("❌ Failed to initialize Project Structure Service:", error);
      throw error;
    }
  }

  async createFolderStructure(options) {
    try {
      const { organizationId, userId, projectId, basePath, folders } = options;

      if (!organizationId || !userId || !basePath || !folders) {
        throw new ValidationError(
          "Missing required parameters for folder structure creation"
        );
      }

      logger.info("Creating folder structure", {
        organizationId,
        projectId,
        basePath,
        folderCount: folders.length,
      });

      const createdFolders = [];

      for (const folder of folders) {
        const folderPath = `${basePath}/${folder}`;

        try {
          await azureBlobService.createFolder({
            containerName: this.containerName,
            folderPath,
            metadata: {
              organizationId,
              userId,
              projectId: projectId || null,
              createdAt: new Date().toISOString(),
              type: "standard_folder",
            },
          });

          createdFolders.push({
            name: folder,
            path: folderPath,
            type: "folder",
            createdAt: new Date(),
          });

          logger.debug("Folder created successfully", {
            folderPath,
            organizationId,
          });
        } catch (folderError) {
          logger.error(`Failed to create folder ${folderPath}:`, folderError);
        }
      }

      await this.saveFolderStructureMetadata({
        organizationId,
        userId,
        projectId,
        basePath,
        folders: createdFolders,
        structureType: "basic",
      });

      logger.info("✅ Folder structure created successfully", {
        organizationId,
        basePath,
        createdCount: createdFolders.length,
      });

      return {
        success: true,
        basePath,
        createdFolders,
        totalCreated: createdFolders.length,
      };
    } catch (error) {
      logger.error("❌ Failed to create folder structure:", error);
      throw error;
    }
  }

  async createLEEDStructure(options) {
    try {
      const { organizationId, organizationName, userId, basePath, structure } =
        options;

      if (!organizationId || !userId || !basePath || !structure) {
        throw new ValidationError(
          "Missing required parameters for LEED structure creation"
        );
      }

      logger.info("Creating LEED project structure", {
        organizationId,
        organizationName,
        basePath,
      });

      const createdFolders = [];

      await this.createLEEDFoldersRecursively({
        structure,
        basePath,
        organizationId,
        userId,
        createdFolders,
      });

      await this.saveFolderStructureMetadata({
        organizationId,
        userId,
        basePath,
        folders: createdFolders,
        structureType: "leed_project_structure",
        metadata: {
          organizationName,
          leedVersion: "v4",
          createdFor: "company_setup",
        },
      });

      logger.info("✅ LEED project structure created successfully", {
        organizationId,
        basePath,
        totalFolders: createdFolders.length,
      });

      return {
        success: true,
        basePath,
        createdFolders,
        totalCreated: createdFolders.length,
        structureType: "leed_project_structure",
      };
    } catch (error) {
      logger.error("❌ Failed to create LEED structure:", error);
      throw error;
    }
  }

  async createProjectLEEDStructure(options) {
    try {
      const { organizationId, projectId, basePath, structure } = options;

      logger.info("Creating project-specific LEED structure", {
        organizationId,
        projectId,
        basePath,
      });

      const createdFolders = [];

      await this.createLEEDFoldersRecursively({
        structure,
        basePath,
        organizationId,
        projectId,
        createdFolders,
      });

      await this.saveFolderStructureMetadata({
        organizationId,
        projectId,
        basePath,
        folders: createdFolders,
        structureType: "project_leed_structure",
        metadata: {
          leedVersion: "v4",
          createdFor: "project_setup",
        },
      });

      logger.info("✅ Project LEED structure created successfully", {
        organizationId,
        projectId,
        totalFolders: createdFolders.length,
      });

      return {
        success: true,
        basePath,
        createdFolders,
        totalCreated: createdFolders.length,
        structureType: "project_leed_structure",
      };
    } catch (error) {
      logger.error("❌ Failed to create project LEED structure:", error);
      throw error;
    }
  }

  async createLEEDFoldersRecursively(options) {
    const {
      structure,
      basePath,
      organizationId,
      userId,
      projectId,
      createdFolders,
    } = options;

    try {
      for (const [key, value] of Object.entries(structure)) {
        if (typeof value === "object" && value.name) {
          const categoryPath = `${basePath}/${value.name}`;

          await this.createSingleFolder({
            folderPath: categoryPath,
            organizationId,
            userId,
            projectId,
            type: "leed_category",
            category: key,
          });

          createdFolders.push({
            name: value.name,
            path: categoryPath,
            type: "leed_category",
            category: key,
            createdAt: new Date(),
          });

          if (value.subfolders) {
            await this.createLEEDFoldersRecursively({
              structure: value.subfolders,
              basePath: categoryPath,
              organizationId,
              userId,
              projectId,
              createdFolders,
            });
          }
        } else if (typeof value === "string") {
          const folderPath = `${basePath}/${value}`;

          await this.createSingleFolder({
            folderPath,
            organizationId,
            userId,
            projectId,
            type: "leed_subfolder",
            parentCategory: basePath.split("/").pop(),
          });

          createdFolders.push({
            name: value,
            path: folderPath,
            type: "leed_subfolder",
            createdAt: new Date(),
          });
        } else if (typeof value === "object") {
          await this.createLEEDFoldersRecursively({
            structure: value,
            basePath,
            organizationId,
            userId,
            projectId,
            createdFolders,
          });
        }
      }
    } catch (error) {
      logger.error("❌ Failed to create LEED folders recursively:", error);
      throw error;
    }
  }

  async createSingleFolder(options) {
    const { folderPath, organizationId, userId, projectId, type, category } =
      options;

    try {
      await azureBlobService.createFolder({
        containerName: this.containerName,
        folderPath,
        metadata: {
          organizationId,
          userId,
          projectId: projectId || null,
          type,
          category: category || null,
          createdAt: new Date().toISOString(),
          leedVersion: "v4",
        },
      });

      logger.debug("LEED folder created", {
        folderPath,
        type,
        category,
      });
    } catch (error) {
      logger.error(`Failed to create LEED folder ${folderPath}:`, error);
    }
  }

  async saveFolderStructureMetadata(options) {
    try {
      const {
        organizationId,
        userId,
        projectId,
        basePath,
        folders,
        structureType,
        metadata = {},
      } = options;

      const folderStructure = new FolderStructure({
        organizationId,
        userId,
        projectId,
        basePath,
        structureType,
        folders: folders.map((folder) => ({
          name: folder.name,
          path: folder.path,
          type: folder.type,
          category: folder.category,
          createdAt: folder.createdAt,
        })),
        metadata: {
          ...metadata,
          totalFolders: folders.length,
          createdAt: new Date().toISOString(),
        },
        isActive: true,
      });

      await folderStructure.save();

      logger.info("✅ Folder structure metadata saved", {
        organizationId,
        structureType,
        totalFolders: folders.length,
      });

      return folderStructure;
    } catch (error) {
      logger.error("❌ Failed to save folder structure metadata:", error);
      throw new DatabaseError("Failed to save folder structure metadata");
    }
  }

  async moveDocumentsToArchive(options) {
    try {
      const { sourcePath, archivePath, projectId, archivedBy, archivedAt } =
        options;

      logger.info("Moving documents to archive", {
        sourcePath,
        archivePath,
        projectId,
      });

      await azureBlobService.moveFolder({
        containerName: this.containerName,
        sourcePath,
        destinationPath: archivePath,
        metadata: {
          archivedBy,
          archivedAt,
          originalPath: sourcePath,
          reason: "project_deleted",
        },
      });

      await FolderStructure.updateMany(
        { projectId, isActive: true },
        {
          $set: {
            isActive: false,
            archivedAt: new Date(archivedAt),
            archivedBy,
            archivePath,
          },
        }
      );

      logger.info("✅ Documents moved to archive successfully", {
        projectId,
        archivePath,
      });

      return {
        success: true,
        sourcePath,
        archivePath,
        archivedAt,
      };
    } catch (error) {
      logger.error("❌ Failed to move documents to archive:", error);
      throw error;
    }
  }

  async getFolderStructure(
    organizationId,
    structureType = null,
    projectId = null
  ) {
    try {
      const query = { organizationId, isActive: true };

      if (structureType) {
        query.structureType = structureType;
      }

      if (projectId) {
        query.projectId = projectId;
      }

      const structures = await FolderStructure.find(query)
        .sort({ createdAt: -1 })
        .lean();

      return structures;
    } catch (error) {
      logger.error("❌ Failed to get folder structure:", error);
      throw new DatabaseError("Failed to retrieve folder structure");
    }
  }
}

module.exports = ProjectStructureService;
