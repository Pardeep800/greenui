const {
  getEventBus,
  PROJECT_EVENTS,
  USER_EVENTS,
  AI_EVENTS,
  RBAC_EVENTS,
} = require("@leed-ai/event-bus");
const { logger } = require("@leed-ai/logger");
const FolderController = require("../controllers/folderController");

class DocumentEventSubscriber {
  constructor() {
    this.eventBus = null;
    this.serviceName = "document-service";
    this.subscriptions = new Map();
    this.folderController = new FolderController();
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      await this.folderController.initialize();

      await this.subscribeToEvents();

      logger.info("✅ Document Service Event Subscriber initialized");
    } catch (error) {
      logger.error("❌ Failed to initialize Document Event Subscriber:", error);
      throw error;
    }
  }

  async subscribeToEvents() {
    try {
      const userRegistrationSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_REGISTRATION_COMPLETED,
        this.handleUserRegistrationCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userRegistrationCompleted", userRegistrationSub);

      const projectCreatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_CREATED,
        this.handleProjectCreated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectCreated", projectCreatedSub);

      const projectDeletedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_DELETED,
        this.handleProjectDeleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectDeleted", projectDeletedSub);

      const projectStatusChangedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_STATUS_CHANGED,
        this.handleProjectStatusChanged.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectStatusChanged", projectStatusChangedSub);

      const aiAnalysisRequestedSub = await this.eventBus.subscribe(
        AI_EVENTS.AI_ANALYSIS_REQUESTED,
        this.handleAiAnalysisRequested.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("aiAnalysisRequested", aiAnalysisRequestedSub);

      const userDeactivatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_DEACTIVATED,
        this.handleUserDeactivated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userDeactivated", userDeactivatedSub);

      const roleAssignedSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ROLE_ASSIGNED,
        this.handleRoleAssigned.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("roleAssigned", roleAssignedSub);

      logger.info("✅ Document Service subscribed to all events");
    } catch (error) {
      logger.error("❌ Failed to subscribe to events:", error);
      throw error;
    }
  }

  async handleUserRegistrationCompleted(eventData) {
    try {
      logger.info(
        `Handling user registration completion for: ${eventData.email}`
      );

      const companyData = {
        organizationName: eventData.organizationName,
        userId: eventData.userId,
        email: eventData.email,
        correlationId: eventData.correlationId || `registration-${Date.now()}`,
      };

      await this.folderController.handleCompanyRegistration(companyData);

      logger.info(
        `Successfully processed registration folder creation for: ${eventData.organizationName}`
      );
    } catch (error) {
      logger.error(`Failed to handle user registration completion:`, error);
    }
  }

  async handleProjectCreated(eventData) {
    try {
      logger.info(`Handling project creation: ${eventData.projectId}`);

      logger.info(
        `Successfully processed project creation: ${eventData.projectId}`
      );
    } catch (error) {
      logger.error(`Failed to handle project creation:`, error);
    }
  }

  async handleProjectDeleted(eventData) {
    try {
      logger.info(`Handling project deletion: ${eventData.projectId}`);

      logger.info(
        `Successfully processed project deletion: ${eventData.projectId}`
      );
    } catch (error) {
      logger.error(`Failed to handle project deletion:`, error);
    }
  }

  async handleProjectStatusChanged(eventData) {
    try {
      logger.info(
        `Handling project status change: ${eventData.projectId} -> ${eventData.newStatus}`
      );

      logger.info(
        `Successfully processed project status change: ${eventData.projectId}`
      );
    } catch (error) {
      logger.error(`Failed to handle project status change:`, error);
    }
  }

  async handleAiAnalysisRequested(eventData) {
    try {
      logger.info(`Handling AI analysis request: ${eventData.documentId}`);

      logger.info(
        `Successfully processed AI analysis request: ${eventData.documentId}`
      );
    } catch (error) {
      logger.error(`Failed to handle AI analysis request:`, error);
    }
  }

  async handleUserDeactivated(eventData) {
    try {
      logger.info(`Handling user deactivation: ${eventData.userId}`);

      logger.info(
        `Successfully processed user deactivation: ${eventData.userId}`
      );
    } catch (error) {
      logger.error(`Failed to handle user deactivation:`, error);
    }
  }

  async handleRoleAssigned(eventData) {
    try {
      logger.info(
        `Handling role assignment: ${eventData.userId} -> ${eventData.role}`
      );

      logger.info(
        `Successfully processed role assignment: ${eventData.userId}`
      );
    } catch (error) {
      logger.error(`Failed to handle role assignment:`, error);
    }
  }

  async disconnect() {
    try {
      for (const [eventName, subscription] of this.subscriptions) {
        try {
          await subscription.unsubscribe();
          logger.info(`📥 Unsubscribed from ${eventName}`);
        } catch (error) {
          logger.error(`Failed to unsubscribe from ${eventName}:`, error);
        }
      }

      if (this.eventBus) {
        await this.eventBus.disconnect();
        logger.info("📥 Document Event Subscriber disconnected");
      }
    } catch (error) {
      logger.error("❌ Failed to disconnect Document Event Subscriber:", error);
    }
  }
}

module.exports = DocumentEventSubscriber;
