const { getNotificationEventPublisher } = require("../events/eventPublisher");
const { getNotificationEventSubscriber } = require("../events/eventSubscriber");

class NotificationEventBusIntegration {
  constructor() {
    this.publisher = null;
    this.subscriber = null;
    this.isInitialized = false;
  }

  async initialize() {
    try {
      console.log(
        "🔄 Initializing Notification Service Event Bus Integration..."
      );

      // Initialize publisher
      this.publisher = getNotificationEventPublisher();
      await this.publisher.initialize();

      // Initialize subscriber
      this.subscriber = getNotificationEventSubscriber();
      await this.subscriber.initialize();

      this.isInitialized = true;
      console.log(
        "✅ Notification Service Event Bus Integration initialized successfully"
      );

      return {
        publisher: this.publisher,
        subscriber: this.subscriber,
      };
    } catch (error) {
      console.error(
        "❌ Failed to initialize Notification Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }

  // Email Sending Workflow (Primary notification method)
  async handleEmailSend(emailData, req = {}) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Request email send
      await this.publisher.publishEmailSendRequested({
        ...emailData,
        correlationId: emailData.correlationId,
      });

      try {
        // Simulate email sending logic with provider (SendGrid, etc.)
        // ... actual email sending would go here ...

        // On successful send
        await this.publisher.publishEmailSent({
          ...emailData,
          provider: "sendgrid", // or configured provider
          providerMessageId: `msg_${Date.now()}`,
          sentAt: new Date().toISOString(),
          correlationId: emailData.correlationId,
        });

        return { success: true, messageId: emailData.notificationId };
      } catch (sendError) {
        // On send failure
        await this.publisher.publishEmailFailed(emailData, sendError);
        throw sendError;
      }
    } catch (error) {
      console.error("❌ Failed to handle email send:", error);
      throw error;
    }
  }

  // Bulk Email Sending Workflow
  async handleBulkEmailSend(bulkEmailData, req = {}) {
    try {
      const results = [];

      for (const emailData of bulkEmailData.emails) {
        try {
          const result = await this.handleEmailSend(
            {
              ...emailData,
              correlationId: emailData.correlationId || require("uuid").v4(),
            },
            req
          );
          results.push({ success: true, email: emailData.email, result });
        } catch (error) {
          results.push({
            success: false,
            email: emailData.email,
            error: error.message,
          });
        }
      }

      return {
        success: true,
        totalEmails: bulkEmailData.emails.length,
        results,
      };
    } catch (error) {
      console.error("❌ Failed to handle bulk email send:", error);
      throw error;
    }
  }

  // Email Template Management
  async handleTemplateCreation(templateData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Simulate template creation logic
      // ... actual template creation would go here ...

      await this.publisher.publishNotificationTemplateCreated({
        ...templateData,
        createdBy: req.user?.id,
        correlationId: templateData.correlationId,
      });

      return { success: true, templateId: templateData.templateId };
    } catch (error) {
      console.error("❌ Failed to handle template creation:", error);
      throw error;
    }
  }

  async handleTemplateUpdate(templateData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Simulate template update logic
      // ... actual template update would go here ...

      await this.publisher.publishNotificationTemplateUpdated({
        ...templateData,
        updatedBy: req.user?.id,
        correlationId: templateData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle template update:", error);
      throw error;
    }
  }

  // Email Delivery Tracking
  async handleEmailDelivered(deliveryData) {
    try {
      // Handle delivery confirmation from email provider webhook
      await this.publisher.publishEmailDelivered({
        ...deliveryData,
        deliveredAt: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle email delivered:", error);
      throw error;
    }
  }

  async handleEmailOpened(openData) {
    try {
      // Handle email open tracking
      await this.publisher.publishEmailOpened({
        ...openData,
        openedAt: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle email opened:", error);
      throw error;
    }
  }

  async handleEmailClicked(clickData) {
    try {
      // Handle email click tracking
      await this.publisher.publishEmailClicked({
        ...clickData,
        clickedAt: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle email clicked:", error);
      throw error;
    }
  }

  // In-App Notification Management (Secondary method)
  async handleInAppNotificationCreation(notificationData, req = {}) {
    try {
      // Create in-app notification
      await this.publisher.publishInAppNotificationCreated({
        ...notificationData,
        createdAt: new Date().toISOString(),
        correlationId: notificationData.correlationId,
      });

      return { success: true, notificationId: notificationData.notificationId };
    } catch (error) {
      console.error("❌ Failed to handle in-app notification creation:", error);
      throw error;
    }
  }

  async handleInAppNotificationRead(notificationData, req) {
    try {
      await this.publisher.publishInAppNotificationRead({
        ...notificationData,
        readAt: new Date().toISOString(),
        correlationId: notificationData.correlationId,
      });

      return { success: true };
    } catch (error) {
      console.error("❌ Failed to handle in-app notification read:", error);
      throw error;
    }
  }

  // Email Template Rendering
  async renderEmailTemplate(templateName, templateData) {
    try {
      // Simulate template rendering logic
      // ... actual template rendering would go here using Handlebars or similar ...

      const renderedTemplate = {
        subject: `${templateName} - ${templateData.title || "Notification"}`,
        html: `<h1>Hello ${
          templateData.fullName || "User"
        }</h1><p>This is a notification.</p>`,
        text: `Hello ${
          templateData.fullName || "User"
        }\n\nThis is a notification.`,
      };

      return renderedTemplate;
    } catch (error) {
      console.error("❌ Failed to render email template:", error);
      throw error;
    }
  }

  // Notification Queue Management
  async processNotificationQueue() {
    try {
      // This would typically be called by a scheduler or queue processor
      // Get pending notifications from database
      const pendingNotifications = await this.getPendingNotifications();

      for (const notification of pendingNotifications) {
        if (notification.type === "email") {
          await this.handleEmailSend(notification);
        } else if (notification.type === "in_app") {
          await this.handleInAppNotificationCreation(notification);
        }
      }

      return {
        success: true,
        processedNotifications: pendingNotifications.length,
      };
    } catch (error) {
      console.error("❌ Failed to process notification queue:", error);
      throw error;
    }
  }

  // Helper methods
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

  async getPendingNotifications() {
    // Implementation would query database for pending notifications
    // This is a placeholder
    return [];
  }

  // Health check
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

  // Graceful shutdown
  async shutdown() {
    try {
      console.log(
        "🔄 Shutting down Notification Service Event Bus Integration..."
      );

      if (this.subscriber) {
        await this.subscriber.disconnect();
      }

      if (this.publisher) {
        await this.publisher.disconnect();
      }

      this.isInitialized = false;
      console.log(
        "✅ Notification Service Event Bus Integration shut down successfully"
      );
    } catch (error) {
      console.error(
        "❌ Failed to shutdown Notification Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }
}

// Singleton instance
let notificationEventBusIntegration = null;

const getNotificationEventBusIntegration = () => {
  if (!notificationEventBusIntegration) {
    notificationEventBusIntegration = new NotificationEventBusIntegration();
  }
  return notificationEventBusIntegration;
};

// Express route handlers with event integration
const createEventIntegratedHandlers = () => {
  return {
    // Send email handler
    sendEmail: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();
        const emailData = {
          notificationId: require("uuid").v4(),
          recipientId: req.body.recipientId,
          email: req.body.to?.email || req.body.to,
          template: req.body.template,
          templateData: req.body.data || {},
          subject: req.body.subject,
          priority: req.body.priority || "normal",
          category: req.body.category || "general",
          tags: req.body.tags || [],
          scheduledAt: req.body.scheduledAt,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleEmailSend(emailData, req);

        res.status(200).json({
          success: true,
          data: result,
          correlationId: emailData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "EMAIL_SEND_FAILED",
        });
      }
    },

    // Send bulk emails handler
    sendBulkEmails: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();
        const bulkEmailData = {
          emails: req.body.emails.map((email) => ({
            notificationId: require("uuid").v4(),
            ...email,
            correlationId:
              req.headers["x-correlation-id"] || require("uuid").v4(),
          })),
        };

        const result = await integration.handleBulkEmailSend(
          bulkEmailData,
          req
        );

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "BULK_EMAIL_SEND_FAILED",
        });
      }
    },

    // Create template handler
    createTemplate: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();
        const templateData = {
          templateId: require("uuid").v4(),
          name: req.body.name,
          type: "email", // Only email templates
          category: req.body.category,
          variables: req.body.variables || [],
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleTemplateCreation(
          templateData,
          req
        );

        res.status(201).json({
          success: true,
          data: result,
          correlationId: templateData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "TEMPLATE_CREATION_FAILED",
        });
      }
    },

    // Email delivery webhook handler
    handleDeliveryWebhook: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();

        // Parse webhook data from email provider
        const webhookData = req.body;

        if (webhookData.event === "delivered") {
          await integration.handleEmailDelivered({
            notificationId: webhookData.notificationId,
            recipientId: webhookData.recipientId,
            email: webhookData.email,
            providerMessageId: webhookData.messageId,
            provider: "sendgrid",
          });
        } else if (webhookData.event === "open") {
          await integration.handleEmailOpened({
            notificationId: webhookData.notificationId,
            recipientId: webhookData.recipientId,
            email: webhookData.email,
            ipAddress: webhookData.ip,
            userAgent: webhookData.userAgent,
          });
        } else if (webhookData.event === "click") {
          await integration.handleEmailClicked({
            notificationId: webhookData.notificationId,
            recipientId: webhookData.recipientId,
            email: webhookData.email,
            clickedLink: webhookData.url,
            ipAddress: webhookData.ip,
            userAgent: webhookData.userAgent,
          });
        }

        res.status(200).json({ success: true });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: "WEBHOOK_PROCESSING_FAILED",
        });
      }
    },

    // Mark in-app notification as read
    markNotificationRead: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();
        const notificationData = {
          notificationId: req.params.notificationId,
          recipientId: req.user?.id,
          correlationId:
            req.headers["x-correlation-id"] || require("uuid").v4(),
        };

        const result = await integration.handleInAppNotificationRead(
          notificationData,
          req
        );

        res.status(200).json({
          success: true,
          data: result,
          correlationId: notificationData.correlationId,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: "MARK_READ_FAILED",
        });
      }
    },

    // Health check handler
    healthCheck: async (req, res) => {
      try {
        const integration = getNotificationEventBusIntegration();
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
  NotificationEventBusIntegration,
  getNotificationEventBusIntegration,
  createEventIntegratedHandlers,
};
