const { getDocumentEventPublisher } = require("../events/eventPublisher");
const { getDocumentEventSubscriber } = require("../events/eventSubscriber");

class DocumentEventBusIntegration {
  constructor() {
    this.publisher = null;
    this.subscriber = null;
    this.isInitialized = false;
  }

  async initialize() {
    try {
      console.log("🔄 Initializing Document Service Event Bus Integration...");

      this.publisher = getDocumentEventPublisher();
      await this.publisher.initialize();

      this.subscriber = getDocumentEventSubscriber();
      await this.subscriber.initialize();

      this.isInitialized = true;
      console.log(
        "✅ Document Service Event Bus Integration initialized successfully"
      );

      return {
        publisher: this.publisher,
        subscriber: this.subscriber,
      };
    } catch (error) {
      console.error(
        "❌ Failed to initialize Document Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }

  async handleDocumentUpload(uploadData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentUploadStarted({
        ...uploadData,
        ...requestContext,
        correlationId: uploadData.correlationId,
      });

      try {
        await this.publisher.publishDocumentUploadCompleted({
          ...uploadData,
          ...requestContext,
          correlationId: uploadData.correlationId,
        });

        await this.publisher.publishDataCreated({
          ...uploadData,
          ...requestContext,
        });

        return { success: true, documentId: uploadData.documentId };
      } catch (uploadError) {
        await this.publisher.publishDocumentUploadFailed(
          uploadData,
          uploadError
        );
        throw uploadError;
      }
    } catch (error) {
      console.error("❌ Failed to handle document upload:", error);
      throw error;
    }
  }

  async handleDocumentProcessing(processingData, req = {}) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentProcessingStarted({
        ...processingData,
        ...requestContext,
        correlationId: processingData.correlationId,
      });

      try {
        await this.publisher.publishDocumentProcessingCompleted({
          ...processingData,
          ...requestContext,
          correlationId: processingData.correlationId,
        });

        return { success: true };
      } catch (processingError) {
        await this.publisher.publishDocumentProcessingFailed(
          processingData,
          processingError
        );
        throw processingError;
      }
    } catch (error) {
      console.error("❌ Failed to handle document processing:", error);
      throw error;
    }
  }

  async handleDocumentValidation(validationData, req = {}) {
    try {
      const requestContext = this.extractRequestContext(req);

      try {
        if (validationData.isValid) {
          await this.publisher.publishDocumentValidated({
            ...validationData,
            ...requestContext,
            correlationId: validationData.correlationId,
          });
        } else {
          await this.publisher.publishDocumentValidationFailed(validationData, {
            message: validationData.reason || "Validation failed",
            code: "VALIDATION_FAILED",
          });
        }

        return {
          success: validationData.isValid,
          validationResults: validationData.validationResults,
        };
      } catch (validationError) {
        await this.publisher.publishDocumentValidationFailed(
          validationData,
          validationError
        );
        throw validationError;
      }
    } catch (error) {
      console.error("❌ Failed to handle document validation:", error);
      throw error;
    }
  }

  async handleDocumentUpdate(updateData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentUpdated({
        ...updateData,
        ...requestContext,
        correlationId: updateData.correlationId,
      });

      await this.publisher.publishDataUpdated({
        ...updateData,
        ...requestContext,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document update:", error);
      throw error;
    }
  }

  async handleDocumentDeletion(deleteData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentDeleted({
        ...deleteData,
        ...requestContext,
        correlationId: deleteData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document deletion:", error);
      throw error;
    }
  }

  async handleDocumentSharing(shareData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentShared({
        ...shareData,
        ...requestContext,
        correlationId: shareData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document sharing:", error);
      throw error;
    }
  }

  async handleDocumentAccessGrant(accessData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentAccessGranted({
        ...accessData,
        ...requestContext,
        correlationId: accessData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document access grant:", error);
      throw error;
    }
  }

  async handleDocumentAccessRevoke(accessData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentAccessRevoked({
        ...accessData,
        ...requestContext,
        correlationId: accessData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document access revoke:", error);
      throw error;
    }
  }

  async handleDocumentArchival(archiveData, req = {}) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentArchived({
        ...archiveData,
        ...requestContext,
        correlationId: archiveData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document archival:", error);
      throw error;
    }
  }

  async handleDocumentRestore(restoreData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDocumentRestored({
        ...restoreData,
        ...requestContext,
        correlationId: restoreData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle document restore:", error);
      throw error;
    }
  }

  async trackDocumentAccess(accessData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      await this.publisher.publishDataAccessed({
        ...accessData,
        ...requestContext,
        correlationId: accessData.correlationId || require("uuid").v4(),
      });
    } catch (error) {
      console.error("❌ Failed to track document access:", error);
    }
  }

  extractRequestContext(req) {
    if (!req || typeof req !== "object") {
      return {
        ipAddress: "system",
        userAgent: "system",
        timestamp: new Date().toISOString(),
      };
    }

    return {
      ipAddress: req.ip || req.connection?.remoteAddress || "unknown",
      userAgent: req.get?.("User-Agent") || "unknown",
      timestamp: new Date().toISOString(),
    };
  }

  async getHealthStatus() {
    if (!this.isInitialized) {
      return { status: "not_initialized" };
    }

    try {
      const publisherHealth = await this.publisher.healthCheck();
      const subscriberHealth = await this.subscriber.healthCheck();

      return {
        status: "healthy",
        publisher: publisherHealth,
        subscriber: subscriberHealth,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  async shutdown() {
    try {
      console.log("🔄 Shutting down Document Service Event Bus Integration...");

      if (this.subscriber) {
        await this.subscriber.disconnect();
      }

      if (this.publisher) {
        await this.publisher.disconnect();
      }

      this.isInitialized = false;
      console.log(
        "✅ Document Service Event Bus Integration shut down successfully"
      );
    } catch (error) {
      console.error(
        "❌ Failed to shutdown Document Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }
}

let documentEventBusIntegration = null;

const getDocumentEventBusIntegration = () => {
  if (!documentEventBusIntegration) {
    documentEventBusIntegration = new DocumentEventBusIntegration();
  }
  return documentEventBusIntegration;
};

const createEventIntegratedHandlers = () => {
  return {
    uploadDocument: async (req, res) => {
      try {
        const integration = getDocumentEventBusIntegration();
        const uploadData = {
          documentId: require("uuid").v4(),
          fileName: req.file?.originalname || req.body.fileName,
          fileSize: req.file?.size || req.body.fileSize,
          fileType: req.file?.mimetype || req.body.fileType,
          mimeType: req.file?.mimetype || req.body.mimeType,
          uploadedBy: req.user?.id,
          projectId: req.body.projectId,
          uploadSessionId: req.body.uploadSessionId || require("uuid").v4(),
          filePath: req.file?.path || req.body.filePath,
          checksum: req.body.checksum,
          uploadDuration: req.body.uploadDuration || 0,
          storageLocation: req.body.storageLocation || "local",
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleDocumentUpload(uploadData, req);

        res.status(201).json({
          success: true,
          data: result,
          correlationId: uploadData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "UPLOAD_FAILED",
        });
      }
    },

    validateDocument: async (req, res) => {
      try {
        const integration = getDocumentEventBusIntegration();
        const validationData = {
          documentId: req.params.documentId,
          projectId: req.body.projectId,
          validatedBy: req.user?.id,
          isValid: req.body.isValid,
          validationResults: req.body.validationResults,
          confidence: req.body.confidence || 1.0,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleDocumentValidation(
          validationData,
          req
        );

        res.status(200).json({
          success: true,
          data: result,
          correlationId: validationData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "VALIDATION_FAILED",
        });
      }
    },

    shareDocument: async (req, res) => {
      try {
        const integration = getDocumentEventBusIntegration();
        const shareData = {
          documentId: req.params.documentId,
          projectId: req.body.projectId,
          sharedBy: req.user?.id,
          sharedWith: req.body.sharedWith,
          accessLevel: req.body.accessLevel || "read",
          expiresAt: req.body.expiresAt,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleDocumentSharing(shareData, req);

        res.status(200).json({
          success: true,
          data: result,
          correlationId: shareData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "SHARING_FAILED",
        });
      }
    },

    getDocument: async (req, res) => {
      try {
        const integration = getDocumentEventBusIntegration();

        await integration.trackDocumentAccess(
          {
            documentId: req.params.documentId,
            accessedBy: req.user?.id,
            accessType: "view",
          },
          req
        );

        res.status(200).json({
          success: true,
          data: { documentId: req.params.documentId },
          message: "Document retrieved successfully",
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "RETRIEVAL_FAILED",
        });
      }
    },

    healthCheck: async (req, res) => {
      try {
        const integration = getDocumentEventBusIntegration();
        const health = await integration.getHealthStatus();

        const statusCode = health.status === "healthy" ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: "error",
          error: error.message,
          timestamp: new Date().toISOString(),
        });
      }
    },
  };
};

module.exports = {
  DocumentEventBusIntegration,
  getDocumentEventBusIntegration,
  createEventIntegratedHandlers,
};
