const Logger = require("@leed-ai/logger");
const { ValidationError, CustomError } = require("@leed-ai/errors");
const { getEventBus, DOCUMENT_EVENTS } = require("@leed-ai/event-bus");
const { LEED_PROJECT_STRUCTURE } = require("@leed-ai/utils");
const storageFactory = require("../services/storageFactory");
const Document = require("../models/Document");
const APComment = require("../models/APComment");

const logger = new Logger("document-service-controller");

class DocumentController {
  constructor() {
    this.uploadDocument = this.uploadDocument.bind(this);
    this.updateDocument = this.updateDocument.bind(this);
    this.checkDeletePermission = this.checkDeletePermission.bind(this);
    this.uploadMultipleDocuments = this.uploadMultipleDocuments.bind(this);
    this.uploadSystemMultipleDocuments =
      this.uploadSystemMultipleDocuments.bind(this);
    this.getDocument = this.getDocument.bind(this);
    this.getDocumentVersions = this.getDocumentVersions.bind(this);
    this.downloadDocument = this.downloadDocument.bind(this);
    this.deleteDocument = this.deleteDocument.bind(this);
    this.deleteMultipleDocuments = this.deleteMultipleDocuments.bind(this);
    this.listProjectDocuments = this.listProjectDocuments.bind(this);
    this.listUserDocuments = this.listUserDocuments.bind(this);
    this.archiveProjectDocuments = this.archiveProjectDocuments.bind(this);
    this.getStorageStatistics = this.getStorageStatistics.bind(this);
    this.getArchivalStatistics = this.getArchivalStatistics.bind(this);
    this.checkDocumentAccess = this.checkDocumentAccess.bind(this);
    this.checkArchivePermission = this.checkArchivePermission.bind(this);
    this.hasProjectAccess = this.hasProjectAccess.bind(this);
    this.checkDeletePermission = this.checkDeletePermission.bind(this);
    this.checkDocumentAccess = this.checkDocumentAccess.bind(this);
    this.checkArchivePermission = this.checkArchivePermission.bind(this);
    this.hasProjectAccess = this.hasProjectAccess.bind(this);
    this.getLeedStructure = this.getLeedStructure.bind(this);
    this.getProjectFolderStructure = this.getProjectFolderStructure.bind(this);
    this.generateFolderPath = this.generateFolderPath.bind(this);
    this.submitAPComment = this.submitAPComment.bind(this);
    this.getAPComments = this.getAPComments.bind(this);
  }

  async uploadDocument(req, res, next) {
    try {
      if (!req.file) {
        throw new ValidationError("No file uploaded");
      }

      const {
        category,
        credit,
        subFolder,
        projectId,
        visibility = "private",
        folderType = "input",
        overrideExisting = false,
      } = req.body;

      if (!projectId) {
        throw new ValidationError("Project ID is required");
      }

      if (!category || !credit) {
        throw new ValidationError(
          "Category and credit are required for folder-based uploads"
        );
      }

      const folderPath = this.generateFolderPath(category, credit, subFolder);

      await storageFactory.createProjectContainer(projectId);

      const fileInfo = await storageFactory.storeFile(req.file, {
        category,
        credit,
        subFolder,
        folderPath,
        projectId,
        organizationId: req.user.organizationId,
        userId: req.user.userId,
        userContext: req.user,
        preserveOriginalName: true,
        folderType: "Upload",
      });

      const existingDocument = await Document.findOne({
        projectId,
        $or: [
          { fileHash: fileInfo.hash },
          { originalName: fileInfo.originalName },
        ],
        status: { $ne: "deleted" },
      });

      if (existingDocument && !overrideExisting) {
        try {
          await storageFactory.deleteFile(
            fileInfo.blobPath || fileInfo.relativePath,
            projectId
          );
        } catch (cleanupError) {
          logger.error("Failed to cleanup duplicate file:", cleanupError);
        }

        const isDuplicateContent = existingDocument.fileHash === fileInfo.hash;
        const isDuplicateName =
          existingDocument.originalName === fileInfo.originalName;

        return res.status(409).json({
          success: false,
          message: "Document already exists",
          warning: {
            type: isDuplicateContent ? "duplicate_content" : "duplicate_name",
            message: isDuplicateContent
              ? "A document with identical content already exists in this project"
              : "A document with the same name already exists in this project",
            existingDocument: {
              documentId: existingDocument.documentId,
              originalName: existingDocument.originalName,
              filename: existingDocument.filename,
              uploadedBy: existingDocument.uploadedBy,
              createdAt: existingDocument.createdAt,
              version: existingDocument.version,
            },
            action:
              "Send the same request with 'overrideExisting: true' to replace the existing document",
          },
          data: {
            existingDocument: {
              documentId: existingDocument.documentId,
              originalName: existingDocument.originalName,
              filename: existingDocument.filename,
              size: existingDocument.size,
              version: existingDocument.version,
            },
          },
        });
      }

      if (existingDocument && overrideExisting) {
        const archiveVersion = {
          version: existingDocument.version,
          path: existingDocument.path,
          originalName: existingDocument.originalName,
          filename: existingDocument.filename,
          archivedAt: new Date(),
          size: existingDocument.size,
          mimeType: existingDocument.mimeType,
        };

        existingDocument.archivedVersions.push(archiveVersion);
        existingDocument.hasArchivedVersion = true;

        existingDocument.filename = fileInfo.filename;
        existingDocument.originalName = fileInfo.originalName;
        existingDocument.path = fileInfo.blobPath || fileInfo.relativePath;
        existingDocument.url = fileInfo.url;
        existingDocument.size = fileInfo.size;
        existingDocument.mimeType = fileInfo.mimeType;
        existingDocument.fileHash = fileInfo.hash;
        existingDocument.version = (existingDocument.version || 1) + 1;
        existingDocument.status = "uploaded";
        existingDocument.category = category || existingDocument.category;
        existingDocument.access.visibility = visibility;
        existingDocument.folderType = "Upload";

        await existingDocument.save();

        await existingDocument.addAuditEntry(
          "updated",
          req.user.userId,
          `Document replaced with new file (override). Previous version: ${archiveVersion.version}`,
          req.ip
        );

        await getEventBus().publish("document.updated", {
          documentId: existingDocument.documentId,
          projectId,
          filename: fileInfo.filename,
          originalName: fileInfo.originalName,
          previousVersion: archiveVersion,
          newVersion: existingDocument.version,
          uploadedBy: req.user.userId,
          isOverride: true,
          timestamp: new Date(),
        });

        logger.info(`Document overridden: ${existingDocument.documentId}`, {
          filename: fileInfo.originalName,
          previousVersion: archiveVersion.version,
          newVersion: existingDocument.version,
          projectId,
          user: req.user.email,
        });

        return res.status(200).json({
          success: true,
          message: "Document updated successfully (override)",
          data: {
            document: existingDocument,
            archivedVersion: archiveVersion,
          },
        });
      }

      const document = new Document({
        filename: fileInfo.filename,
        originalName: fileInfo.originalName,
        path: fileInfo.blobPath || fileInfo.relativePath,
        url: fileInfo.url,
        size: fileInfo.size,
        mimeType: fileInfo.mimeType,
        fileHash: fileInfo.hash,
        category: category || "general",
        credit: credit,
        subFolder: subFolder || "Upload",
        folderPath: folderPath,
        projectId,
        organizationId: req.user.organizationId,
        uploadedBy: req.user.userId,
        visibility,
        folderType: "Upload",
        status: "uploaded",
        version: fileInfo.version || 1,
        hasArchivedVersion: fileInfo.archivedVersion ? true : false,
      });

      await document.save();

      await document.addAuditEntry(
        "created",
        req.user.userId,
        "Document uploaded",
        req.ip
      );

      await getEventBus().publish(DOCUMENT_EVENTS.DOCUMENT_UPLOADED, {
        documentId: document.documentId,
        projectId,
        fileName: fileInfo.filename,
        originalName: fileInfo.originalName,
        fileSize: fileInfo.size,
        mimeType: fileInfo.mimeType,
        category,
        folderType,
        blobPath: fileInfo.blobPath,
        uploadedBy: req.user.userId,
        uploadedAt: new Date(),
        organizationId: req.user.organizationId,
        correlationId: document.documentId,
      });

      logger.info(`Document uploaded successfully: ${document.documentId}`, {
        filename: fileInfo.originalName,
        size: fileInfo.size,
        category,
        projectId,
        folderType,
        user: req.user.email,
        storageType: storageFactory.getStorageInfo().storageType,
      });

      res.status(201).json({
        success: true,
        message: "Document uploaded successfully",
        data: { document },
      });
    } catch (error) {
      if (req.file && req.file.path) {
        try {
          const fs = require("fs").promises;
          await fs.unlink(req.file.path);
        } catch (cleanupError) {
          logger.error("Failed to cleanup file after error:", cleanupError);
        }
      }
      next(error);
    }
  }

  async uploadMultipleDocuments(req, res, next) {
    try {
      if (!req.files || req.files.length === 0) {
        throw new ValidationError("No files uploaded");
      }

      const {
        category,
        credit,
        subFolder,
        projectId,
        visibility = "private",
        folderType = "input",
        overrideExisting = false,
      } = req.body;

      if (!projectId) {
        throw new ValidationError("Project ID is required");
      }

      if (!category || !credit) {
        throw new ValidationError(
          "Category and credit are required for folder-based uploads"
        );
      }

      const folderPath = this.generateFolderPath(category, credit, subFolder);

      await storageFactory.createProjectContainer(projectId);

      const uploadedDocuments = [];
      const errors = [];
      const warnings = [];

      for (let i = 0; i < req.files.length; i++) {
        const file = req.files[i];
        try {
          const fileInfo = await storageFactory.storeFile(file, {
            category,
            credit,
            subFolder,
            folderPath,
            projectId,
            organizationId: req.user.organizationId,
            userId: req.user.userId,
            userContext: req.user,
            preserveOriginalName: true,
            folderType: "Upload",
          });

          const existingDocument = await Document.findOne({
            projectId,
            credit,
            $or: [
              { fileHash: fileInfo.hash },
              { originalName: fileInfo.originalName },
            ],
            status: { $ne: "deleted" },
          });

          if (existingDocument && !overrideExisting) {
            try {
              await storageFactory.deleteFile(
                fileInfo.blobPath || fileInfo.relativePath,
                projectId
              );
            } catch (cleanupError) {
              logger.error("Failed to cleanup duplicate file:", cleanupError);
            }

            const isDuplicateContent =
              existingDocument.fileHash === fileInfo.hash;
            warnings.push({
              filename: file.originalname,
              type: isDuplicateContent ? "duplicate_content" : "duplicate_name",
              message: isDuplicateContent
                ? "Document with identical content already exists"
                : "Document with same name already exists",
              existingDocumentId: existingDocument.documentId,
              action: "Skipped upload - use overrideExisting: true to replace",
            });
            continue;
          }

          if (existingDocument && overrideExisting) {
            const archiveVersion = {
              version: existingDocument.version,
              path: existingDocument.path,
              originalName: existingDocument.originalName,
              filename: existingDocument.filename,
              archivedAt: new Date(),
              size: existingDocument.size,
              mimeType: existingDocument.mimeType,
            };

            existingDocument.archivedVersions.push(archiveVersion);
            existingDocument.hasArchivedVersion = true;

            existingDocument.filename = fileInfo.filename;
            existingDocument.originalName = fileInfo.originalName;
            existingDocument.path = fileInfo.blobPath || fileInfo.relativePath;
            existingDocument.url = fileInfo.url;
            existingDocument.size = fileInfo.size;
            existingDocument.mimeType = fileInfo.mimeType;
            existingDocument.fileHash = fileInfo.hash;
            existingDocument.version = (existingDocument.version || 1) + 1;
            existingDocument.status = "uploaded";

            await existingDocument.save();

            await existingDocument.addAuditEntry(
              "updated",
              req.user.userId,
              `Document replaced (batch ${i + 1}/${req.files.length}, override)`,
              req.ip
            );

            uploadedDocuments.push(existingDocument);

            await getEventBus().publish("document.updated", {
              documentId: existingDocument.documentId,
              projectId,
              filename: fileInfo.filename,
              size: fileInfo.size,
              category,
              folderType,
              uploadedBy: req.user.userId,
              batchIndex: i,
              batchTotal: req.files.length,
              isOverride: true,
              timestamp: new Date(),
            });
          } else {
            const document = new Document({
              filename: fileInfo.filename,
              originalName: fileInfo.originalName,
              path: fileInfo.blobPath || fileInfo.relativePath,
              url: fileInfo.url,
              size: fileInfo.size,
              mimeType: fileInfo.mimeType,
              fileHash: fileInfo.hash,
              category: category || "general",
              credit: credit,
              subFolder: subFolder || "Upload",
              folderPath: folderPath,
              projectId,
              organizationId: req.user.organizationId,
              uploadedBy: req.user.userId,
              visibility,
              folderType: "Upload",
              status: "uploaded",
              version: fileInfo.version || 1,
              hasArchivedVersion: fileInfo.archivedVersion ? true : false,
            });

            await document.save();

            await document.addAuditEntry(
              "created",
              req.user.userId,
              `Document uploaded (batch ${i + 1}/${req.files.length})`,
              req.ip
            );

            uploadedDocuments.push(document);

            await getEventBus().publish(DOCUMENT_EVENTS.DOCUMENT_UPLOADED, {
              documentId: document.documentId,
              projectId,
              fileName: fileInfo.filename,
              originalName: fileInfo.originalName,
              fileSize: fileInfo.size,
              mimeType: fileInfo.mimeType,
              category,
              folderType,
              blobPath: fileInfo.blobPath,
              uploadedBy: req.user.userId,
              uploadedAt: new Date(),
              organizationId: req.user.organizationId,
              correlationId: document.documentId,
              batchIndex: i,
              batchTotal: req.files.length,
            });
          }
        } catch (fileError) {
          errors.push({
            filename: file.originalname,
            error: fileError.message,
          });
          logger.error(
            `Failed to upload file ${file.originalname}:`,
            fileError
          );
        }
      }

      await getEventBus().publish(DOCUMENT_EVENTS.DOCUMENT_UPLOADED, {
        projectId,
        totalFiles: req.files.length,
        successfulUploads: uploadedDocuments.length,
        failedUploads: errors.length,
        duplicateWarnings: warnings.length,
        uploadedBy: req.user.userId,
        errors,
        warnings,
        timestamp: new Date(),
      });

      logger.info(
        `Batch upload completed: ${uploadedDocuments.length}/${req.files.length} successful, ${warnings.length} duplicates`,
        {
          projectId,
          successCount: uploadedDocuments.length,
          errorCount: errors.length,
          warningCount: warnings.length,
          user: req.user.email,
        }
      );

      res.status(201).json({
        success: true,
        message: `Processed ${req.files.length} files: ${uploadedDocuments.length} uploaded, ${warnings.length} duplicates skipped, ${errors.length} failed`,
        data: {
          uploadedDocuments,
          errors,
          warnings,
          summary: {
            total: req.files.length,
            successful: uploadedDocuments.length,
            failed: errors.length,
            duplicates: warnings.length,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async uploadSystemMultipleDocuments(req, res, next) {
    try {
      if (!req.files || req.files.length === 0) {
        throw new ValidationError("No files uploaded");
      }

      // Parse metadata if provided, fallback to req.body
      let metadata = {};
      if (req.body.metadata) {
        try {
          metadata =
            typeof req.body.metadata === "string"
              ? JSON.parse(req.body.metadata)
              : req.body.metadata;
        } catch (parseError) {
          logger.error("Failed to parse metadata:", parseError);
        }
      }

      const {
        category,
        credit,
        subFolder,
        projectId,
        visibility = "private",
        folderType = "output",
        overrideExisting = false,
      } = { ...req.body, ...metadata };

      if (!projectId) {
        throw new ValidationError("Project ID is required");
      }

      if (!category || !credit) {
        throw new ValidationError(
          "Category and credit are required for folder-based uploads"
        );
      }

      const folderPath = this.generateFolderPath(category, credit, subFolder);

      await storageFactory.createProjectContainer(projectId);

      const uploadedDocuments = [];
      const errors = [];
      const warnings = [];

      for (let i = 0; i < req.files.length; i++) {
        const file = req.files[i];
        try {
          const fileInfo = await storageFactory.storeFile(file, {
            category,
            credit,
            subFolder,
            folderPath,
            projectId,
            organizationId: req.user.organizationId,
            userId: req.user.userId,
            userContext: req.user,
            preserveOriginalName: true,
            folderType: folderType,
          });

          const existingDocument = await Document.findOne({
            projectId,
            $or: [
              { fileHash: fileInfo.hash },
              { originalName: fileInfo.originalName },
            ],
            status: { $ne: "deleted" },
          });

          if (existingDocument && !overrideExisting) {
            try {
              await storageFactory.deleteFile(
                fileInfo.blobPath || fileInfo.relativePath,
                projectId
              );
            } catch (cleanupError) {
              logger.error("Failed to cleanup duplicate file:", cleanupError);
            }

            const isDuplicateContent =
              existingDocument.fileHash === fileInfo.hash;
            warnings.push({
              filename: file.originalname,
              type: isDuplicateContent ? "duplicate_content" : "duplicate_name",
              message: isDuplicateContent
                ? "Document with identical content already exists"
                : "Document with same name already exists",
              existingDocumentId: existingDocument.documentId,
              action: "Skipped upload - use overrideExisting: true to replace",
            });
            continue;
          }

          if (existingDocument && overrideExisting) {
            const archiveVersion = {
              version: existingDocument.version,
              path: existingDocument.path,
              originalName: existingDocument.originalName,
              filename: existingDocument.filename,
              archivedAt: new Date(),
              size: existingDocument.size,
              mimeType: existingDocument.mimeType,
            };

            existingDocument.archivedVersions.push(archiveVersion);
            existingDocument.hasArchivedVersion = true;

            existingDocument.filename = fileInfo.filename;
            existingDocument.originalName = fileInfo.originalName;
            existingDocument.path = fileInfo.blobPath || fileInfo.relativePath;
            existingDocument.url = fileInfo.url;
            existingDocument.size = fileInfo.size;
            existingDocument.mimeType = fileInfo.mimeType;
            existingDocument.fileHash = fileInfo.hash;
            existingDocument.version = (existingDocument.version || 1) + 1;
            existingDocument.status = "uploaded";

            await existingDocument.save();

            await existingDocument.addAuditEntry(
              "updated",
              req.user.userId,
              `Document replaced (batch ${i + 1}/${req.files.length}, override)`,
              req.ip
            );

            uploadedDocuments.push(existingDocument);

            await getEventBus().publish("document.updated", {
              documentId: existingDocument.documentId,
              projectId,
              filename: fileInfo.filename,
              size: fileInfo.size,
              category,
              folderType,
              uploadedBy: req.user.userId,
              batchIndex: i,
              batchTotal: req.files.length,
              isOverride: true,
              timestamp: new Date(),
            });
          } else {
            const document = new Document({
              filename: fileInfo.filename,
              originalName: fileInfo.originalName,
              path: fileInfo.blobPath || fileInfo.relativePath,
              url: fileInfo.url,
              size: fileInfo.size,
              mimeType: fileInfo.mimeType,
              fileHash: fileInfo.hash,
              category: category || "general",
              credit: credit,
              subFolder: subFolder || "Output",
              folderPath: folderPath,
              projectId,
              organizationId: req.user.organizationId,
              uploadedBy: req.user.userId,
              visibility,
              folderType: folderType,
              status: "uploaded",
              version: fileInfo.version || 1,
              hasArchivedVersion: fileInfo.archivedVersion ? true : false,
            });

            await document.save();

            await document.addAuditEntry(
              "created",
              req.user.userId,
              `Document uploaded (batch ${i + 1}/${req.files.length})`,
              req.ip
            );

            uploadedDocuments.push(document);

            await getEventBus().publish(DOCUMENT_EVENTS.DOCUMENT_UPLOADED, {
              documentId: document.documentId,
              projectId,
              fileName: fileInfo.filename,
              originalName: fileInfo.originalName,
              fileSize: fileInfo.size,
              mimeType: fileInfo.mimeType,
              category,
              folderType,
              blobPath: fileInfo.blobPath,
              uploadedBy: req.user.userId,
              uploadedAt: new Date(),
              organizationId: req.user.organizationId,
              correlationId: document.documentId,
              batchIndex: i,
              batchTotal: req.files.length,
            });
          }
        } catch (fileError) {
          errors.push({
            filename: file.originalname,
            error: fileError.message,
          });
          logger.error(
            `Failed to upload file ${file.originalname}:`,
            fileError
          );
        }
      }

      await getEventBus().publish(DOCUMENT_EVENTS.DOCUMENT_UPLOADED, {
        projectId,
        totalFiles: req.files.length,
        successfulUploads: uploadedDocuments.length,
        failedUploads: errors.length,
        duplicateWarnings: warnings.length,
        uploadedBy: req.user.userId,
        errors,
        warnings,
        timestamp: new Date(),
      });

      logger.info(
        `Batch upload completed: ${uploadedDocuments.length}/${req.files.length} successful, ${warnings.length} duplicates`,
        {
          projectId,
          successCount: uploadedDocuments.length,
          errorCount: errors.length,
          warningCount: warnings.length,
          user: req.user.email,
        }
      );

      res.status(201).json({
        success: true,
        message: `Processed ${req.files.length} files: ${uploadedDocuments.length} uploaded, ${warnings.length} duplicates skipped, ${errors.length} failed`,
        data: {
          uploadedDocuments,
          errors,
          warnings,
          summary: {
            total: req.files.length,
            successful: uploadedDocuments.length,
            failed: errors.length,
            duplicates: warnings.length,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getDocument(req, res, next) {
    try {
      const { documentId } = req.params;

      const document = await Document.findOne({ documentId });

      if (!document) {
        throw new CustomError("Document not found", 404);
      }

      if (!this.checkDocumentAccess(document, req.user)) {
        throw new CustomError("Access denied to document", 403);
      }

      res.json({
        success: true,
        data: { document },
      });
    } catch (error) {
      next(error);
    }
  }

  async downloadDocument(req, res, next) {
    try {
      const { documentId } = req.params;

      const document = await Document.findOne({ documentId });
      if (!document) {
        throw new CustomError("Document not found", 404);
      }

      if (!this.checkDocumentAccess(document, req.user)) {
        throw new CustomError("Access denied to document", 403);
      }

      const fileData = await storageFactory.retrieveFile(
        document.path,
        document.projectId
      );

      await document.addAuditEntry(
        "downloaded",
        req.user.userId,
        "Document downloaded",
        req.ip
      );

      await getEventBus().publish("document.accessed", {
        documentId: document.documentId,
        projectId: document.projectId,
        accessedBy: req.user.userId,
        accessType: "download",
        timestamp: new Date(),
      });

      res.set({
        "Content-Type": fileData.properties.contentType || document.mimeType,
        "Content-Length":
          fileData.properties.contentLength || document.fileSize,
        "Content-Disposition": `attachment; filename="${document.originalName}"`,
        "Last-Modified": fileData.properties.lastModified || document.createdAt,
      });

      res.send(fileData.buffer);
    } catch (error) {
      next(error);
    }
  }

  async deleteDocument(req, res, next) {
    try {
      const { documentId } = req.params;

      if (!documentId) {
        throw new CustomError("Document ID is required", 400);
      }

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(documentId)) {
        throw new CustomError("Invalid document ID format", 400);
      }

      const document = await Document.findOne({ documentId });
      if (!document) {
        throw new CustomError("Document not found", 404);
      }

      if (document.status === "deleted") {
        throw new CustomError("Document has already been deleted", 404);
      }

      if (!this.checkDeletePermission(document, req.user)) {
        throw new CustomError(
          "Insufficient permissions to delete document",
          403
        );
      }

      const isUploadFolder =
        document.subFolder === "Upload" || document.folderType === "Upload";

      if (isUploadFolder) {
        await document.addAuditEntry(
          "deleted",
          req.user.userId,
          "Document soft deleted (upload folder)",
          req.ip
        );
      } else {
        await storageFactory.deleteFile(document.path, document.projectId);

        await document.addAuditEntry(
          "deleted",
          req.user.userId,
          "Document hard deleted",
          req.ip
        );
      }

      document.status = "deleted";
      document.deletedAt = new Date();
      document.deletedBy = req.user.userId;
      await document.save();

      await getEventBus().publish("document.deleted", {
        documentId: document.documentId,
        projectId: document.projectId,
        filename: document.filename,
        deletedBy: req.user.userId,
        isUploadFolder,
        timestamp: new Date(),
      });

      logger.info(
        `Document ${isUploadFolder ? "soft" : "hard"} deleted: ${document.documentId}`,
        {
          filename: document.originalName,
          projectId: document.projectId,
          deletedBy: req.user.email,
          subFolder: document.subFolder,
          folderType: document.folderType,
          isUploadFolder,
        }
      );

      res.json({
        success: true,
        message: "Document deleted successfully",
      });
    } catch (error) {
      next(error);
    }
  }

  // delete Multiple Documents
  async deleteMultipleDocuments(req, res, next) {
    try {
      const { documentIds } = req.body;

      if (
        !documentIds ||
        !Array.isArray(documentIds) ||
        documentIds.length === 0
      ) {
        throw new ValidationError("No document IDs provided for deletion");
      }

      const results = {
        deleted: [],
        notFound: [],
        accessDenied: [],
        errors: [],
      };

      for (const documentId of documentIds) {
        try {
          const document = await Document.findOne({ documentId });
          if (!document) {
            results.notFound.push(documentId);
            continue;
          }

          if (document.status === "deleted") {
            results.notFound.push(documentId);
            continue;
          }

          if (!this.checkDeletePermission(document, req.user)) {
            results.accessDenied.push(documentId);
            continue;
          }

          const isUploadFolder =
            document.subFolder === "Upload" || document.folderType === "Upload";

          if (isUploadFolder) {
            await document.addAuditEntry(
              "deleted",
              req.user.userId,
              "Document soft deleted (upload folder)",
              req.ip
            );
          } else {
            await storageFactory.deleteFile(document.path, document.projectId);

            await document.addAuditEntry(
              "deleted",
              req.user.userId,
              "Document hard deleted",
              req.ip
            );
          }

          document.status = "deleted";
          document.deletedAt = new Date();
          document.deletedBy = req.user.userId;
          await document.save();

          await getEventBus().publish("document.deleted", {
            documentId: document.documentId,
            projectId: document.projectId,
            filename: document.filename,
            deletedBy: req.user.userId,
            isUploadFolder,
            timestamp: new Date(),
          });

          results.deleted.push(documentId);

          logger.info(
            `Document ${isUploadFolder ? "soft" : "hard"} deleted: ${document.documentId}`,
            {
              filename: document.originalName,
              projectId: document.projectId,
              deletedBy: req.user.email,
              subFolder: document.subFolder,
              folderType: document.folderType,
              isUploadFolder,
            }
          );
        } catch (docError) {
          logger.error(`Failed to delete document ${documentId}:`, docError);
          results.errors.push({ documentId, error: docError.message });
        }
      }

      res.json({
        success: true,
        message: "Batch deletion completed",
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }

  async listProjectDocuments(req, res, next) {
    try {
      const { projectId } = req.params;
      const {
        page = 1,
        limit = 20,
        category,
        credit,
        subFolder,
        folderPath,
        folderType,
        status = "uploaded",
        sortBy = "createdAt",
        sortOrder = "desc",
        includeVersions = false,
        viewType = "table",
      } = req.query;

      // If requesting folder view, use the folder structure endpoint logic
      if (viewType === "folder") {
        return this.getProjectFolderStructure(req, res, next);
      }

      const query = {
        projectId,
        status: { $ne: "deleted" },
      };

      if (category) query.category = category;
      if (credit) query.credit = credit;
      if (subFolder) query.subFolder = subFolder;
      if (folderPath) query.folderPath = folderPath;
      if (folderType) query.folderType = folderType;
      if (status !== "all") query.status = status;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === "desc" ? -1 : 1 };

      let documents, totalCount;

      if (includeVersions === "true") {
        [documents, totalCount] = await Promise.all([
          Document.find(query)
            .populate("uploadedBy", "name email")
            .sort(sortOptions)
            .skip(skip)
            .limit(parseInt(limit)),
          Document.countDocuments(query),
        ]);
      } else {
        const aggregationPipeline = [
          { $match: query },
          {
            $sort: {
              originalName: 1,
              version: -1,
              createdAt: -1,
            },
          },
          {
            $group: {
              _id: {
                originalName: "$originalName",
                fileHash: "$fileHash",
              },
              latestDocument: { $first: "$$ROOT" },
            },
          },
          {
            $replaceRoot: { newRoot: "$latestDocument" },
          },
          { $sort: sortOptions },
          { $skip: skip },
          { $limit: parseInt(limit) },
        ];

        const countPipeline = [
          { $match: query },
          {
            $group: {
              _id: {
                originalName: "$originalName",
                fileHash: "$fileHash",
              },
            },
          },
          { $count: "total" },
        ];

        const [documentsResult, countResult] = await Promise.all([
          Document.aggregate(aggregationPipeline),
          Document.aggregate(countPipeline),
        ]);

        documents = documentsResult;
        totalCount = countResult.length > 0 ? countResult[0].total : 0;

        if (documents.length > 0) {
          const populatedDocs = await Document.populate(documents, {
            path: "uploadedBy",
            select: "name email",
          });
          documents = populatedDocs;
        }
      }

      res.json({
        success: true,
        data: {
          documents,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit)),
            totalCount,
            hasNext: skip + documents.length < totalCount,
            hasPrev: parseInt(page) > 1,
          },
          meta: {
            includeVersions: includeVersions === "true",
            filtered:
              includeVersions !== "true"
                ? "Only latest versions shown"
                : "All versions shown",
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async listArchivedDocuments(req, res, next) {
    try {
      const { projectId } = req.params;
      const {
        page = 1,
        limit = 20,
        category,
        folderType,
        status = "archived",
        sortBy = "archivedAt",
        sortOrder = "desc",
      } = req.query;
      const query = {
        projectId,
        status: "archived",
      };
      if (category) query.category = category;
      if (folderType) query.folderType = folderType;
      if (status !== "all") query.status = status;
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === "desc" ? -1 : 1 };
      const [documents, totalCount] = await Promise.all([
        Document.find(query)
          .populate("uploadedBy", "name email")
          .sort(sortOptions)
          .skip(skip)
          .limit(parseInt(limit)),
        Document.countDocuments(query),
      ]);
      res.json({
        success: true,
        data: {
          documents,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit)),
            totalCount,
            hasNext: skip + documents.length < totalCount,
            hasPrev: parseInt(page) > 1,
          },
          meta: {
            includeVersions: false,
            filtered: "Only archived documents shown",
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async archiveProjectDocuments(req, res, next) {
    try {
      const { projectId } = req.params;
      const { force = false } = req.body;

      if (!this.checkArchivePermission(req.user)) {
        throw new CustomError(
          "Insufficient permissions to archive documents",
          403
        );
      }

      const archivalResult = {
        projectId,
        archivedDocuments: 0,
        totalSize: 0,
        force,
        archivedAt: new Date(),
        triggeredBy: req.user.userId,
      };

      logger.info(`Manual archival completed for project: ${projectId}`, {
        result: archivalResult,
        triggeredBy: req.user.email,
      });

      res.json({
        success: true,
        message: "Project documents archived successfully",
        data: archivalResult,
      });
    } catch (error) {
      next(error);
    }
  }

  async getStorageStatistics(req, res, next) {
    try {
      const { projectId } = req.params;

      const stats = await storageFactory.getStorageStats(projectId);
      const storageInfo = storageFactory.getStorageInfo();

      res.json({
        success: true,
        data: {
          statistics: stats,
          storageInfo,
          generatedAt: new Date(),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getArchivalStatistics(req, res, next) {
    try {
      const { timeframe = "30d" } = req.query;

      const stats = {
        timeframe,
        totalArchived: 0,
        archivedSize: 0,
        lastArchival: null,
        nextScheduledArchival: null,
      };

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      next(error);
    }
  }

  async listUserDocuments(req, res, next) {
    try {
      const {
        page = 1,
        limit = 20,
        category,
        folderType,
        status = "uploaded",
        sortBy = "createdAt",
        sortOrder = "desc",
        projectId,
        search,
        organizationId,
        includeVersions = false,
        view = "list",
        selection = "false",
      } = req.query;

      const query = {
        status: { $ne: "deleted" },
      };

      if (
        !req.user.roles?.includes("admin") &&
        !req.user.role === "admin" &&
        !req.user.role === "super_admin"
      ) {
        query.organizationId = req.user.organizationId;
      }

      if (category) query.category = category;
      if (folderType) query.folderType = folderType;
      if (status !== "all") query.status = status;
      if (projectId) query.projectId = projectId;
      if (
        organizationId &&
        (req.user.roles?.includes("admin") ||
          req.user.role === "admin" ||
          req.user.role === "super_admin")
      ) {
        query.organizationId = organizationId;
      }

      if (search) {
        query.$or = [
          { originalName: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
        ];
      }

      // If selection is true, only return documents from "Upload" subfolders
      // This is used in file selection modals where only uploaded files should be available for assignment
      if (selection === "true") {
        query.subFolder = "Upload";
      }

      // Handle folder view
      if (view === "folder") {
        if (!projectId) {
          throw new ValidationError("projectId is required for folder view");
        }

        const folderStructure = await this.generateFolderStructure(
          query,
          projectId
        );
        return res.json({
          success: true,
          data: folderStructure,
        });
      }

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const sortOptions = { [sortBy]: sortOrder === "desc" ? -1 : 1 };

      let documents, totalCount;

      if (includeVersions === "true") {
        [documents, totalCount] = await Promise.all([
          Document.find(query)
            .sort(sortOptions)
            .skip(skip)
            .limit(parseInt(limit)),
          Document.countDocuments(query),
        ]);
      } else {
        const aggregationPipeline = [
          { $match: query },
          {
            $sort: {
              originalName: 1,
              version: -1,
              createdAt: -1,
            },
          },
          {
            $group: {
              _id: {
                originalName: "$originalName",
                fileHash: "$fileHash",
                projectId: "$projectId",
              },
              latestDocument: { $first: "$$ROOT" },
            },
          },
          {
            $replaceRoot: { newRoot: "$latestDocument" },
          },
          { $sort: sortOptions },
          { $skip: skip },
          { $limit: parseInt(limit) },
        ];

        const countPipeline = [
          { $match: query },
          {
            $group: {
              _id: {
                originalName: "$originalName",
                fileHash: "$fileHash",
                projectId: "$projectId",
              },
            },
          },
          { $count: "total" },
        ];

        const [documentsResult, countResult] = await Promise.all([
          Document.aggregate(aggregationPipeline),
          Document.aggregate(countPipeline),
        ]);

        documents = documentsResult;
        totalCount = countResult.length > 0 ? countResult[0].total : 0;
      }

      res.json({
        success: true,
        data: {
          documents,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            totalPages: Math.ceil(totalCount / parseInt(limit)),
            totalCount,
            hasNext: skip + documents.length < totalCount,
            hasPrev: parseInt(page) > 1,
          },
          meta: {
            includeVersions: includeVersions === "true",
            filtered:
              includeVersions !== "true"
                ? "Only latest versions shown"
                : "All versions shown",
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateDocument(req, res, next) {
    try {
      const { documentId } = req.params;
      const { confirmNameChange = false } = req.body;

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(documentId)) {
        throw new CustomError("Invalid document ID format", 400);
      }

      const existingDocument = await Document.findOne({ documentId });
      if (!existingDocument) {
        throw new CustomError("Document not found", 404);
      }

      if (existingDocument.status === "deleted") {
        throw new CustomError("Document has already been deleted", 404);
      }

      if (!this.checkDocumentAccess(existingDocument, req.user)) {
        throw new CustomError("Access denied to document", 403);
      }

      if (
        existingDocument.uploadedBy !== req.user.userId &&
        !["admin", "super_admin"].includes(req.user.role) &&
        !(req.user.roles && req.user.roles.includes("admin"))
      ) {
        throw new CustomError(
          "You don't have permission to update this document",
          403
        );
      }

      if (req.file) {
        const originalNameChanged =
          req.file.originalname !== existingDocument.originalName;

        if (originalNameChanged && !confirmNameChange) {
          return res.status(400).json({
            success: false,
            message: "Document name has changed",
            warning: {
              originalName: existingDocument.originalName,
              newName: req.file.originalname,
              message:
                "The document name is different from the original. Do you want to proceed?",
              action:
                "Please send the same request with 'confirmNameChange: true' to proceed",
            },
            data: {
              currentDocument: {
                documentId: existingDocument.documentId,
                originalName: existingDocument.originalName,
                filename: existingDocument.filename,
              },
            },
          });
        }

        const archiveVersion = {
          version: existingDocument.version,
          path: existingDocument.path,
          originalName: existingDocument.originalName,
          filename: existingDocument.filename,
          archivedAt: new Date(),
          size: existingDocument.size,
          mimeType: existingDocument.mimeType,
        };

        existingDocument.archivedVersions.push(archiveVersion);
        existingDocument.hasArchivedVersion = true;

        const fileInfo = await storageFactory.storeFile(req.file, {
          category: req.body.category || existingDocument.category,
          projectId: existingDocument.projectId,
          organizationId: req.user.organizationId,
          userId: req.user.userId,
          userContext: req.user,
          preserveOriginalName: true,
          folderType: req.body.folderType || "Upload",
        });

        existingDocument.filename = fileInfo.filename;
        existingDocument.originalName = fileInfo.originalName;
        existingDocument.path = fileInfo.blobPath || fileInfo.relativePath;
        existingDocument.url = fileInfo.url;
        existingDocument.size = fileInfo.size;
        existingDocument.mimeType = fileInfo.mimeType;
        existingDocument.fileHash = fileInfo.hash;
        existingDocument.version = (existingDocument.version || 1) + 1;
        existingDocument.status = "uploaded";

        if (req.body.visibility) {
          existingDocument.access.visibility = req.body.visibility;
        }
        if (req.body.allowedUsers) {
          existingDocument.access.allowedUsers = req.body.allowedUsers;
        }
        if (req.body.category) {
          existingDocument.category = req.body.category;
        }

        await existingDocument.save();

        await existingDocument.addAuditEntry(
          "updated",
          req.user.userId,
          originalNameChanged
            ? `Document replaced with new file. Original: ${archiveVersion.originalName}, New: ${fileInfo.originalName}`
            : "Document file replaced",
          req.ip
        );

        await getEventBus().publish("document.updated", {
          documentId: existingDocument.documentId,
          projectId: existingDocument.projectId,
          filename: fileInfo.filename,
          originalName: fileInfo.originalName,
          previousVersion: archiveVersion,
          newVersion: existingDocument.version,
          nameChanged: originalNameChanged,
          updatedBy: req.user.userId,
          timestamp: new Date(),
        });

        logger.info(`Document updated: ${existingDocument.documentId}`, {
          filename: fileInfo.originalName,
          previousName: archiveVersion.originalName,
          nameChanged: originalNameChanged,
          version: existingDocument.version,
          projectId: existingDocument.projectId,
          updatedBy: req.user.email,
        });

        res.json({
          success: true,
          message: "Document updated successfully",
          warning: originalNameChanged
            ? {
                message: "Document name was changed during update",
                originalName: archiveVersion.originalName,
                newName: fileInfo.originalName,
              }
            : undefined,
          data: {
            document: existingDocument,
            archivedVersion: archiveVersion,
          },
        });
      } else {
        let updated = false;
        const changes = [];

        if (
          req.body.visibility &&
          req.body.visibility !== existingDocument.access.visibility
        ) {
          existingDocument.access.visibility = req.body.visibility;
          changes.push(`visibility: ${req.body.visibility}`);
          updated = true;
        }

        if (req.body.allowedUsers) {
          existingDocument.access.allowedUsers = req.body.allowedUsers;
          changes.push(`allowedUsers updated`);
          updated = true;
        }

        if (
          req.body.category &&
          req.body.category !== existingDocument.category
        ) {
          existingDocument.category = req.body.category;
          changes.push(`category: ${req.body.category}`);
          updated = true;
        }

        if (!updated) {
          return res.status(400).json({
            success: false,
            message: "No changes provided for update",
          });
        }

        await existingDocument.save();

        await existingDocument.addAuditEntry(
          "updated",
          req.user.userId,
          `Metadata updated: ${changes.join(", ")}`,
          req.ip
        );

        await getEventBus().publish("document.metadata.updated", {
          documentId: existingDocument.documentId,
          projectId: existingDocument.projectId,
          changes,
          updatedBy: req.user.userId,
          timestamp: new Date(),
        });

        logger.info(
          `Document metadata updated: ${existingDocument.documentId}`,
          {
            changes,
            updatedBy: req.user.email,
          }
        );

        res.json({
          success: true,
          message: "Document metadata updated successfully",
          data: { document: existingDocument },
        });
      }
    } catch (error) {
      if (req.file && req.file.path) {
        try {
          await storageFactory.deleteFile(req.file.path);
        } catch (cleanupError) {
          logger.error("Failed to cleanup uploaded file after error", {
            error: cleanupError.message,
            filePath: req.file.path,
          });
        }
      }
      next(error);
    }
  }

  async getDocumentVersions(req, res, next) {
    try {
      const { documentId } = req.params;

      const document = await Document.findOne({ documentId });
      if (!document) {
        throw new CustomError("Document not found", 404);
      }

      if (!this.checkDocumentAccess(document, req.user)) {
        throw new CustomError("Access denied to document", 403);
      }

      const allVersions = await Document.find({
        projectId: document.projectId,
        $or: [
          { originalName: document.originalName },
          { fileHash: document.fileHash },
        ],
        status: { $ne: "deleted" },
      })
        .populate("uploadedBy", "name email")
        .sort({ version: -1, createdAt: -1 });

      res.json({
        success: true,
        data: {
          currentDocument: document,
          allVersions,
          totalVersions: allVersions.length,
          latestVersion: Math.max(...allVersions.map((v) => v.version || 1)),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  checkDocumentAccess(document, user) {
    if (!user) {
      return document.access?.visibility === "public";
    }

    return (
      document.access?.visibility === "public" ||
      document.uploadedBy === user.userId ||
      this.hasProjectAccess(user, document.projectId)
    );
  }

  checkDeletePermission(document, user) {
    return (
      document.uploadedBy === user.userId ||
      user.role === "admin" ||
      user.role === "super_admin" ||
      (user.roles && user.roles.includes("admin"))
    );
  }

  checkArchivePermission(user) {
    return (
      user.role === "admin" ||
      user.role === "super_admin" ||
      user.role === "project_manager"
    );
  }

  hasProjectAccess(user, projectId) {
    return (
      user.projects?.includes(projectId) ||
      user.role === "admin" ||
      user.role === "super_admin"
    );
  }

  generateFolderPath(category, credit, subFolder = null) {
    const categoryData = LEED_PROJECT_STRUCTURE[category];
    if (!categoryData) {
      throw new ValidationError(`Invalid category: ${category}`);
    }

    const creditData = categoryData.subfolders[credit];
    if (!creditData) {
      throw new ValidationError(
        `Invalid credit: ${credit} for category: ${category}`
      );
    }

    let basePath;
    if (typeof creditData === "string") {
      basePath = `${categoryData.name}/${creditData}`;
    } else {
      basePath = `${categoryData.name}/${creditData.name}`;
    }

    if (
      subFolder &&
      typeof creditData === "object" &&
      creditData.subfolders &&
      creditData.subfolders[subFolder]
    ) {
      const subFolderData = creditData.subfolders[subFolder];
      if (typeof subFolderData === "string") {
        basePath += `/${subFolderData}`;
      } else {
        basePath += `/${subFolderData.name}`;
      }
    } else if (subFolder) {
      basePath += `/${subFolder}`;
    } else {
      basePath += "/Upload";
    }

    return basePath;
  }

  async getLeedStructure(req, res, next) {
    try {
      const formatStructureForResponse = (structure) => {
        const categories = [];

        for (const [key, value] of Object.entries(structure)) {
          if (typeof value === "object" && value !== null && value.name) {
            const category = {
              id: key,
              name: value.name,
              credits: [],
            };

            if (value.subfolders && typeof value.subfolders === "object") {
              category.credits = this.extractCredits(value.subfolders);
            }

            categories.push(category);
          }
        }

        return categories;
      };

      const leedStructure = formatStructureForResponse(LEED_PROJECT_STRUCTURE);

      res.status(200).json({
        success: true,
        data: {
          structure: leedStructure,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  extractCredits(subfolders) {
    const credits = [];

    for (const [key, value] of Object.entries(subfolders)) {
      if (typeof value === "string") {
        credits.push({
          id: key,
          name: value,
          subFolders: ["Upload"],
        });
      } else if (typeof value === "object" && value !== null) {
        const credit = {
          id: key,
          name: value.name || key,
          subFolders: value.subfolders
            ? this.extractSubFolderNames(value.subfolders)
            : ["Upload"],
        };
        credits.push(credit);
      }
    }

    return credits;
  }

  extractSubFolderNames(subfolders) {
    const folderNames = [];

    for (const [key, value] of Object.entries(subfolders)) {
      if (typeof value === "string") {
        folderNames.push(key);
      } else if (typeof value === "object" && value !== null) {
        folderNames.push(key);
        // Don't recursively add nested subfolders to avoid flattening the structure
        // Each top-level key represents a meaningful folder/category
      }
    }

    return folderNames;
  }

  async getProjectFolderStructure(req, res, next) {
    try {
      const { projectId } = req.params;
      const { category, credit } = req.query;

      // Base aggregation pipeline
      let pipeline = [
        {
          $match: {
            projectId: projectId,
            status: { $ne: "deleted" },
          },
        },
        {
          $group: {
            _id: {
              category: "$category",
              credit: "$credit",
              subFolder: "$subFolder",
              folderPath: "$folderPath",
            },
            documents: {
              $push: {
                documentId: "$documentId",
                filename: "$filename",
                originalName: "$originalName",
                size: "$size",
                mimeType: "$mimeType",
                createdAt: "$createdAt",
                uploadedBy: "$uploadedBy",
                version: "$version",
                status: "$status",
                url: "$url",
              },
            },
            documentCount: { $sum: 1 },
            totalSize: { $sum: "$size" },
          },
        },
        {
          $sort: { "_id.category": 1, "_id.credit": 1, "_id.subFolder": 1 },
        },
      ];

      // Add category filter if specified
      if (category) {
        pipeline[0].$match.category = category;
      }

      // Add credit filter if specified
      if (credit) {
        pipeline[0].$match.credit = credit;
      }

      const results = await Document.aggregate(pipeline);

      // Format the results into a hierarchical structure
      const folderStructure = this.formatFolderStructure(results);

      res.status(200).json({
        success: true,
        data: {
          projectId,
          folderStructure,
          totalFolders: results.length,
          totalDocuments: results.reduce(
            (sum, item) => sum + item.documentCount,
            0
          ),
          totalSize: results.reduce((sum, item) => sum + item.totalSize, 0),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  formatFolderStructure(aggregatedResults) {
    const structure = {};

    for (const item of aggregatedResults) {
      const { category, credit, subFolder, folderPath } = item._id;

      if (!structure[category]) {
        structure[category] = {
          name: LEED_PROJECT_STRUCTURE[category]?.name || category,
          credits: {},
        };
      }

      if (!structure[category].credits[credit]) {
        structure[category].credits[credit] = {
          name: this.getCreditName(category, credit),
          subFolders: {},
        };
      }

      structure[category].credits[credit].subFolders[subFolder] = {
        name: subFolder,
        folderPath: folderPath,
        documents: item.documents,
        documentCount: item.documentCount,
        totalSize: item.totalSize,
      };
    }

    return structure;
  }

  getCreditName(category, credit) {
    const categoryData = LEED_PROJECT_STRUCTURE[category];
    if (!categoryData || !categoryData.subfolders) return credit;

    const creditData = categoryData.subfolders[credit];
    if (typeof creditData === "string") {
      return creditData;
    } else if (typeof creditData === "object" && creditData.name) {
      return creditData.name;
    }

    return credit;
  }

  async generateFolderStructure(query, projectId) {
    // Base aggregation pipeline adapted from getProjectFolderStructure
    let pipeline = [
      {
        $match: {
          ...query,
          projectId: projectId,
          status: { $ne: "deleted" },
        },
      },
      {
        $group: {
          _id: {
            category: "$category",
            credit: "$credit",
            subFolder: "$subFolder",
            folderPath: "$folderPath",
          },
          documents: {
            $push: {
              documentId: "$documentId",
              filename: "$filename",
              originalName: "$originalName",
              size: "$size",
              mimeType: "$mimeType",
              createdAt: "$createdAt",
              uploadedBy: "$uploadedBy",
              version: "$version",
              status: "$status",
              url: "$url",
            },
          },
          documentCount: { $sum: 1 },
          totalSize: { $sum: "$size" },
        },
      },
      {
        $sort: { "_id.category": 1, "_id.credit": 1, "_id.subFolder": 1 },
      },
    ];

    const results = await Document.aggregate(pipeline);
    return this.formatFolderStructure(results);
  }

  // Helper function to normalize credit codes
  normalizeCreditCode(creditCode) {
    // Normalize credit codes to match LEED_PROJECT_STRUCTURE format
    // Examples: IEQPR3 -> IEQpr3, IEQCR3 -> IEQc3, IEQCR4 -> IEQc4

    // Handle IEQ prerequisites (IEQPR -> IEQpr)
    let normalized = creditCode.replace(/^IEQ[Pp][Rr](\d+)$/i, "IEQpr$1");

    // Handle IEQ credits (IEQCR -> IEQc)
    normalized = normalized.replace(/^IEQ[Cc][Rr](\d+)$/i, "IEQc$1");

    // Handle other category prerequisites (e.g., SSPR -> SSpr, WEPR -> WEpr)
    normalized = normalized.replace(/^([A-Z]{2,3})[Pp][Rr](\d+)$/i, "$1pr$2");

    // Handle other category credits (e.g., SSCR -> SSc, WECR -> WEc)
    normalized = normalized.replace(/^([A-Z]{2,3})[Cc][Rr](\d+)$/i, "$1c$2");

    // Handle prerequisite variations (PREQ -> preq)
    normalized = normalized.replace(
      /^([A-Z]{2,3})[Pp][Rr][Ee][Qq](\d+)$/i,
      "$1preq$2"
    );

    // If no transformation applied, return original
    return normalized;
  }

  async submitAPComment(req, res, next) {
    try {
      const {
        creditCode,
        categoryCode,
        jobId,
        projectId,
        analysisStatus,
        commentText,
        originalAnalysisData,
      } = req.body;

      const userId = req.user.userId;
      const commentFiles = req.files || [];

      // Normalize credit code to match LEED structure
      const normalizedCreditCode = this.normalizeCreditCode(creditCode);

      // Validate files if any are provided
      if (commentFiles.length > 0) {
        const maxSize =
          parseInt(process.env.MAX_FILE_SIZE) * 1024 * 1024 || 50 * 1024 * 1024;
        const allowedTypes = [
          "pdf",
          "doc",
          "docx",
          "xlsx",
          "xls",
          "xlsm",
          "jpg",
          "jpeg",
          "png",
          "txt",
          "csv",
        ];

        for (const file of commentFiles) {
          if (file.size > maxSize) {
            throw new ValidationError(
              `File "${file.originalname}" exceeds maximum size`
            );
          }

          const fileExtension = file.originalname
            .split(".")
            .pop()
            .toLowerCase();
          if (!allowedTypes.includes(fileExtension)) {
            throw new ValidationError(
              `File type "${fileExtension}" is not allowed`
            );
          }
        }
      }

      logger.info("Submitting AP professional comment", {
        creditCode,
        normalizedCreditCode,
        categoryCode,
        jobId,
        projectId,
        analysisStatus,
        userId,
        fileCount: commentFiles.length,
      });

      // Upload files to Azure if provided
      const uploadedFiles = [];
      if (commentFiles.length > 0) {
        for (const file of commentFiles) {
          try {
            const fileInfo = await storageFactory.storeFile(file, {
              projectId,
              folderType: "Upload",
              category: categoryCode,
              credit: normalizedCreditCode,
              subFolder: "AP_Comments",
            });

            uploadedFiles.push({
              filename: fileInfo.filename,
              originalName: file.originalname,
              url: fileInfo.url,
              size: file.size,
              mimeType: file.mimetype,
              uploadedAt: new Date(),
            });

            logger.info(
              `AP comment file uploaded to Azure: ${fileInfo.filename}`,
              {
                originalName: file.originalname,
                size: file.size,
                url: fileInfo.url,
                creditCode: normalizedCreditCode,
                userId,
              }
            );
          } catch (fileError) {
            logger.error(
              `Failed to upload AP comment file: ${file.originalname}`,
              fileError
            );
            throw new ValidationError(
              `Failed to upload file: ${file.originalname}`
            );
          }
        }
      }

      // Create AP Comment record
      const apComment = new APComment({
        creditCode: normalizedCreditCode,
        categoryCode,
        projectId,
        jobId,
        analysisStatus,
        commentText,
        uploadedFiles,
        originalAnalysisData,
        submittedBy: userId,
        userName:
          req.user.fullName || req.user.displayName || "AP Professional",
        userEmail: req.user.email || "",
        organizationId: req.user.organizationId,
      });

      const savedComment = await apComment.save();

      // Emit event for AP comment submission
      const eventBus = getEventBus();
      await eventBus.emit(DOCUMENT_EVENTS.AP_COMMENT_SUBMITTED, {
        commentId: savedComment.commentId,
        projectId,
        creditCode: normalizedCreditCode,
        categoryCode,
        analysisStatus,
        commentText,
        userId,
        supportingFileCount: uploadedFiles.length,
        jobId,
      });

      logger.info("AP comment submitted successfully", {
        commentId: savedComment.commentId,
        projectId,
        creditCode: normalizedCreditCode,
        fileCount: uploadedFiles.length,
        userId,
      });

      res.status(201).json({
        success: true,
        message: "AP comment submitted successfully",
        data: {
          commentId: savedComment.commentId,
          creditCode: savedComment.creditCode,
          categoryCode: savedComment.categoryCode,
          commentText: savedComment.commentText,
          analysisStatus: savedComment.analysisStatus,
          uploadedFiles: savedComment.uploadedFiles,
          submittedAt: savedComment.createdAt,
        },
      });
    } catch (error) {
      logger.error("Error submitting AP comment", {
        error: error.message,
        stack: error.stack,
        body: req.body,
      });
      next(error);
    }
  }

  /**
   * Get AP comments by project ID with pagination
   */
  async getAPComments(req, res, next) {
    try {
      const {
        projectId,
        page = 1,
        limit = 10,
        creditCode,
        categoryCode,
        analysisStatus,
      } = req.query;

      if (!projectId) {
        throw new ValidationError("Project ID is required");
      }

      const userId = req.user.userId;

      logger.info("Getting AP comments", {
        projectId,
        page,
        limit,
        creditCode,
        categoryCode,
        analysisStatus,
        userId,
      });

      // Build query filters
      const filter = {
        projectId,
        status: "active",
      };

      if (creditCode) {
        // Normalize credit code for filtering
        const normalizedCreditCode = this.normalizeCreditCode(creditCode);
        filter.creditCode = normalizedCreditCode;
      }

      if (categoryCode) {
        filter.categoryCode = categoryCode;
      }

      if (analysisStatus) {
        filter.analysisStatus = analysisStatus;
      }

      // Calculate pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);
      const limitNum = parseInt(limit);

      // Get AP comments with pagination using the new APComment model
      const [comments, totalCount] = await Promise.all([
        APComment.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        APComment.countDocuments(filter),
      ]);

      // Transform comments to match expected format
      const transformedComments = comments.map((comment) => {
        return {
          id: comment._id,
          commentId: comment.commentId,
          creditCode: comment.creditCode,
          categoryCode: comment.categoryCode,
          commentText: comment.commentText,
          analysisStatus: comment.analysisStatus,
          jobId: comment.jobId,
          createdAt: comment.createdAt,
          updatedAt: comment.updatedAt,
          user: {
            id: comment.submittedBy,
            name: comment.userName,
            email: comment.userEmail,
          },
          uploadedFiles: comment.uploadedFiles || [],
          originalAnalysisData: comment.originalAnalysisData,
        };
      });

      const pagination = {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalCount / limitNum),
        totalItems: totalCount,
        itemsPerPage: limitNum,
      };

      logger.info("Retrieved AP comments", {
        projectId,
        totalComments: totalCount,
        returnedComments: transformedComments.length,
        page: pagination.currentPage,
        totalPages: pagination.totalPages,
      });

      return res.status(200).json({
        success: true,
        message: "AP comments retrieved successfully",
        data: {
          comments: transformedComments,
          pagination,
        },
      });
    } catch (error) {
      logger.error("Error retrieving AP comments", {
        error: error.message,
        stack: error.stack,
        query: req.query,
      });
      next(error);
    }
  }

  // delete all AP comments for a project (used when project is deleted) hard delete
  async deleteAPCommentsByProject(req, res, next) {
    try {
      const { projectId } = req.params;

      if (!projectId) {
        throw new ValidationError("Project ID is required");
      }

      const userId = req.user.userId;

      logger.info("Deleting AP comments for project", {
        projectId,
        userId,
      });

      // Find all AP comments for the project
      const comments = await APComment.find({ projectId });

      // Delete associated files from storage
      for (const comment of comments) {
        if (comment.uploadedFiles && comment.uploadedFiles.length > 0) {
          for (const file of comment.uploadedFiles) {
            try {
              // Extract the file path from the URL or use the stored path
              const filePath = file.url || file.path;
              if (filePath) {
                await storageFactory.deleteFile(filePath);
                logger.info(
                  `Deleted AP comment file from storage: ${file.filename}`
                );
              }
            } catch (fileError) {
              logger.error(
                `Failed to delete AP comment file from storage: ${file.filename}`,
                fileError
              );
            }
          }
        }
      }

      // Delete all AP comment records from database
      const result = await APComment.deleteMany({ projectId });

      logger.info("Deleted AP comments for project", {
        projectId,
        deletedCount: result.deletedCount,
        userId,
      });

      return res.status(200).json({
        success: true,
        message: "AP comments deleted successfully",
        data: {
          deletedCount: result.deletedCount,
        },
      });
    } catch (error) {
      logger.error("Error deleting AP comments for project", {
        error: error.message,
        stack: error.stack,
        params: req.params,
      });
      next(error);
    }
  }
}

module.exports = new DocumentController();
