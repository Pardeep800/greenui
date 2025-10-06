const {
  getEventBus,
  createDocumentUploadEvent,
  createAuditEvent,
  DOCUMENT_EVENTS,
  AUDIT_EVENTS,
} = require("@leed-ai/event-bus");

class DocumentEventPublisher {
  constructor() {
    this.eventBus = null;
    this.serviceName = "document-service";
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      console.log("✅ Document Service Event Publisher initialized");
    } catch (error) {
      console.error("❌ Failed to initialize Document Event Publisher:", error);
      throw error;
    }
  }

  async publishFolderStructureCreated(folderData) {
    try {
      const eventData = {
        organizationName: folderData.organizationName,
        folderCount: folderData.folderCount,
        userId: folderData.userId,
        containerName: "greenai-files",
        path: `greenai-files/${folderData.organizationName}`,
        createdAt: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: folderData.correlationId,
          priority: "high",
          metadata: {
            companySetup: true,
            azureContainer: "greenai-files",
          },
        }
      );

      console.log(`📤 Published folder structure created event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish folder structure created event:",
        error
      );
      throw error;
    }
  }

  async publishDocumentUploadStarted(uploadData) {
    try {
      const eventData = {
        documentId: uploadData.documentId,
        fileName: uploadData.fileName,
        fileSize: uploadData.fileSize,
        fileType: uploadData.fileType,
        mimeType: uploadData.mimeType,
        uploadedBy: uploadData.uploadedBy,
        projectId: uploadData.projectId,
        uploadSessionId: uploadData.uploadSessionId,
      };

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.DOCUMENT_UPLOAD_STARTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: uploadData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published document upload started event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish document upload started event:",
        error
      );
      throw error;
    }
  }

  async publishDocumentUploadCompleted(uploadData) {
    try {
      const eventData = createDocumentUploadEvent(uploadData, {
        source: this.serviceName,
        correlationId: uploadData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.DOCUMENT_UPLOADED,
        eventData,
        {
          source: this.serviceName,
          correlationId: uploadData.correlationId,
          priority: "normal",
          metadata: {
            fileUpload: true,
          },
        }
      );

      console.log(`📤 Published document upload completed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish document upload completed event:",
        error
      );
      throw error;
    }
  }

  async publishStorageUpdated(storageData) {
    try {
      const eventData = {
        projectId: storageData.projectId,
        organizationId: storageData.organizationId,
        operation: storageData.operation, // 'add', 'remove', 'sync'
        fileData: storageData.fileData,
        totalUsedStorage: storageData.totalUsedStorage,
        totalFiles: storageData.totalFiles,
        updatedAt: new Date().toISOString(),
        correlationId: storageData.correlationId || `storage-${Date.now()}`,
      };

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.STORAGE_UPDATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: eventData.correlationId,
          priority: "normal",
          metadata: {
            storageUpdate: true,
          },
        }
      );

      console.log(`📤 Published storage updated event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish storage updated event:", error);
      throw error;
    }
  }

  async publishDocumentProcessingStarted(documentData) {
    try {
      const eventData = {
        documentId: documentData.documentId,
        fileName: documentData.fileName,
        projectId: documentData.projectId,
        processingType: documentData.processingType,
        startedAt: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.DOCUMENT_PROCESSING_STARTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: documentData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published document processing started event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish document processing started event:",
        error
      );
      throw error;
    }
  }

  async publishDocumentProcessingCompleted(processingData) {
    try {
      const eventData = {
        documentId: processingData.documentId,
        fileName: processingData.fileName,
        projectId: processingData.projectId,
        processingResults: processingData.processingResults,
        extractedData: processingData.extractedData,
        completedAt: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        DOCUMENT_EVENTS.DOCUMENT_PROCESSING_COMPLETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: processingData.correlationId,
          priority: "high",
          metadata: {
            triggerAIAnalysis: true,
          },
        }
      );

      console.log(
        `📤 Published document processing completed event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish document processing completed event:",
        error
      );
      throw error;
    }
  }

  async publishAuditEvent(auditData) {
    try {
      const event = createAuditEvent(auditData, {
        source: this.serviceName,
        correlationId: auditData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.AUDIT_LOG_CREATED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published audit event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish audit event:", error);
      throw error;
    }
  }

  async disconnect() {
    try {
      if (this.eventBus) {
        await this.eventBus.disconnect();
        console.log("📤 Document Event Publisher disconnected");
      }
    } catch (error) {
      console.error("❌ Failed to disconnect Document Event Publisher:", error);
    }
  }
}

module.exports = { DocumentEventPublisher };
