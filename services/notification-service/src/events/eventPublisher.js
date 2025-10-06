const {
  getEventBus,
  createNotificationTriggerEvent,
  createAuditEvent,
  NOTIFICATION_EVENTS,
  AUDIT_EVENTS,
  USER_EVENTS,
} = require("@leed-ai/event-bus");

class NotificationEventPublisher {
  constructor() {
    this.eventBus = null;
    this.serviceName = "notification-service";
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      console.log("✅ Notification Service Event Publisher initialized");
    } catch (error) {
      console.error(
        "❌ Failed to initialize Notification Event Publisher:",
        error
      );
      throw error;
    }
  }

  async publishEmailSendRequested(emailData) {
    try {
      const event = createNotificationTriggerEvent(emailData, {
        source: this.serviceName,
        correlationId: emailData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          priority: emailData.priority || "normal",
          metadata: event.metadata,
        }
      );

      console.log(`📤 Published email send requested event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish email send requested event:", error);
      throw error;
    }
  }

  async publishEmailSent(emailData) {
    try {
      const eventData = {
        notificationId: emailData.notificationId,
        recipientId: emailData.recipientId,
        email: emailData.email,
        subject: emailData.subject,
        provider: emailData.provider,
        providerMessageId: emailData.providerMessageId,
        sentAt: emailData.sentAt || new Date().toISOString(),
        attemptCount: emailData.attemptCount || 1,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: emailData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published email sent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish email sent event:", error);
      throw error;
    }
  }

  async publishEmailFailed(emailData, error) {
    try {
      const eventData = {
        notificationId: emailData.notificationId,
        recipientId: emailData.recipientId,
        email: emailData.email,
        reason: error.message,
        errorCode: error.code || "EMAIL_SEND_FAILED",
        provider: emailData.provider,
        attemptCount: emailData.attemptCount || 1,
        retryable: error.retryable !== false,
        nextRetryAt: error.nextRetryAt,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: emailData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published email failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error("❌ Failed to publish email failed event:", publishError);
      throw publishError;
    }
  }

  async publishEmailDelivered(emailData) {
    try {
      const eventData = {
        notificationId: emailData.notificationId,
        recipientId: emailData.recipientId,
        email: emailData.email,
        providerMessageId: emailData.providerMessageId,
        deliveredAt: emailData.deliveredAt || new Date().toISOString(),
        provider: emailData.provider,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_DELIVERED,
        eventData,
        {
          source: this.serviceName,
          correlationId: emailData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published email delivered event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish email delivered event:", error);
      throw error;
    }
  }

  async publishEmailOpened(emailData) {
    try {
      const eventData = {
        notificationId: emailData.notificationId,
        recipientId: emailData.recipientId,
        email: emailData.email,
        openedAt: emailData.openedAt || new Date().toISOString(),
        ipAddress: emailData.ipAddress,
        userAgent: emailData.userAgent,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_OPENED,
        eventData,
        {
          source: this.serviceName,
          correlationId: emailData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published email opened event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish email opened event:", error);
      throw error;
    }
  }

  async publishEmailClicked(emailData) {
    try {
      const eventData = {
        notificationId: emailData.notificationId,
        recipientId: emailData.recipientId,
        email: emailData.email,
        clickedLink: emailData.clickedLink,
        clickedAt: emailData.clickedAt || new Date().toISOString(),
        ipAddress: emailData.ipAddress,
        userAgent: emailData.userAgent,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_CLICKED,
        eventData,
        {
          source: this.serviceName,
          correlationId: emailData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published email clicked event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish email clicked event:", error);
      throw error;
    }
  }

  async publishEmailVerificationSent(verificationData) {
    try {
      const eventData = {
        userId: verificationData.userId,
        email: verificationData.email,
        notificationId: verificationData.notificationId,
        sentAt: verificationData.sentAt || new Date().toISOString(),
        expiresAt: verificationData.expiresAt,
        template: "verify-email",
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_EMAIL_VERIFICATION_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: verificationData.correlationId,
          priority: "normal",
        }
      );

      console.log(`📤 Published email verification sent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email verification sent event:",
        error
      );
      throw error;
    }
  }

  async publishEmailVerificationFailed(verificationData) {
    try {
      const eventData = {
        userId: verificationData.userId,
        email: verificationData.email,
        reason: verificationData.reason,
        errorCode: verificationData.errorCode || "EMAIL_SEND_FAILED",
        attemptCount: verificationData.attemptCount || 1,
        retryable: verificationData.retryable !== false,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_EMAIL_VERIFICATION_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: verificationData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published email verification failed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email verification failed event:",
        error
      );
      throw error;
    }
  }

  async publishPasswordResetSent(resetData) {
    try {
      const eventData = {
        userId: resetData.userId,
        email: resetData.email,
        notificationId: resetData.notificationId,
        sentAt: resetData.sentAt || new Date().toISOString(),
        expiresAt: resetData.expiresAt,
        resetToken: resetData.resetToken,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_PASSWORD_RESET_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: resetData.correlationId,
          priority: "normal",
        }
      );

      console.log(`📤 Published password reset sent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish password reset sent event:", error);
      throw error;
    }
  }

  async publishPasswordResetFailed(resetData) {
    try {
      const eventData = {
        userId: resetData.userId,
        email: resetData.email,
        reason: resetData.reason,
        errorCode: resetData.errorCode || "EMAIL_SEND_FAILED",
        attemptCount: resetData.attemptCount || 1,
        retryable: resetData.retryable !== false,
        resetToken: resetData.resetToken,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_PASSWORD_RESET_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: resetData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published password reset failed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish password reset failed event:", error);
      throw error;
    }
  }

  async publishPushSendRequested(pushData) {
    try {
      const eventData = {
        notificationId: pushData.notificationId,
        recipientId: pushData.recipientId,
        deviceTokens: pushData.deviceTokens,
        title: pushData.title,
        body: pushData.body,
        data: pushData.data,
        priority: pushData.priority || "normal",
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.PUSH_SEND_REQUESTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: pushData.correlationId,
          priority: pushData.priority || "normal",
        }
      );

      console.log(`📤 Published push send requested event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish push send requested event:", error);
      throw error;
    }
  }

  async publishPushSent(pushData) {
    try {
      const eventData = {
        notificationId: pushData.notificationId,
        recipientId: pushData.recipientId,
        deviceTokens: pushData.deviceTokens,
        provider: pushData.provider,
        providerMessageId: pushData.providerMessageId,
        sentAt: pushData.sentAt || new Date().toISOString(),
        attemptCount: pushData.attemptCount || 1,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.PUSH_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: pushData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published push sent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish push sent event:", error);
      throw error;
    }
  }

  async publishPushFailed(pushData, error) {
    try {
      const eventData = {
        notificationId: pushData.notificationId,
        recipientId: pushData.recipientId,
        deviceTokens: pushData.deviceTokens,
        reason: error.message,
        errorCode: error.code || "PUSH_SEND_FAILED",
        provider: pushData.provider,
        attemptCount: pushData.attemptCount || 1,
        retryable: error.retryable !== false,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.PUSH_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: pushData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published push failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error("❌ Failed to publish push failed event:", publishError);
      throw publishError;
    }
  }

  async publishPushDelivered(pushData) {
    try {
      const eventData = {
        notificationId: pushData.notificationId,
        recipientId: pushData.recipientId,
        deviceTokens: pushData.deviceTokens,
        providerMessageId: pushData.providerMessageId,
        deliveredAt: pushData.deliveredAt || new Date().toISOString(),
        provider: pushData.provider,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.PUSH_DELIVERED,
        eventData,
        {
          source: this.serviceName,
          correlationId: pushData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published push delivered event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish push delivered event:", error);
      throw error;
    }
  }

  async publishSmsSendRequested(smsData) {
    try {
      const eventData = {
        notificationId: smsData.notificationId,
        recipientId: smsData.recipientId,
        phoneNumber: smsData.phoneNumber,
        message: smsData.message,
        priority: smsData.priority || "normal",
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.SMS_SEND_REQUESTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: smsData.correlationId,
          priority: smsData.priority || "normal",
        }
      );

      console.log(`📤 Published SMS send requested event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish SMS send requested event:", error);
      throw error;
    }
  }

  async publishSmsSent(smsData) {
    try {
      const eventData = {
        notificationId: smsData.notificationId,
        recipientId: smsData.recipientId,
        phoneNumber: smsData.phoneNumber,
        provider: smsData.provider,
        providerMessageId: smsData.providerMessageId,
        sentAt: smsData.sentAt || new Date().toISOString(),
        attemptCount: smsData.attemptCount || 1,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.SMS_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: smsData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published SMS sent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish SMS sent event:", error);
      throw error;
    }
  }

  async publishSmsFailed(smsData, error) {
    try {
      const eventData = {
        notificationId: smsData.notificationId,
        recipientId: smsData.recipientId,
        phoneNumber: smsData.phoneNumber,
        reason: error.message,
        errorCode: error.code || "SMS_SEND_FAILED",
        provider: smsData.provider,
        attemptCount: smsData.attemptCount || 1,
        retryable: error.retryable !== false,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.SMS_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: smsData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published SMS failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error("❌ Failed to publish SMS failed event:", publishError);
      throw publishError;
    }
  }

  async publishSmsDelivered(smsData) {
    try {
      const eventData = {
        notificationId: smsData.notificationId,
        recipientId: smsData.recipientId,
        phoneNumber: smsData.phoneNumber,
        providerMessageId: smsData.providerMessageId,
        deliveredAt: smsData.deliveredAt || new Date().toISOString(),
        provider: smsData.provider,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.SMS_DELIVERED,
        eventData,
        {
          source: this.serviceName,
          correlationId: smsData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published SMS delivered event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish SMS delivered event:", error);
      throw error;
    }
  }

  async publishInAppNotificationCreated(notificationData) {
    try {
      const eventData = {
        notificationId: notificationData.notificationId,
        recipientId: notificationData.recipientId,
        title: notificationData.title,
        message: notificationData.message,
        type: notificationData.type,
        data: notificationData.data,
        createdAt: notificationData.createdAt || new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.IN_APP_NOTIFICATION_CREATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: notificationData.correlationId,
          priority: "normal",
        }
      );

      console.log(`📤 Published in-app notification created event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish in-app notification created event:",
        error
      );
      throw error;
    }
  }

  async publishInAppNotificationRead(notificationData) {
    try {
      const eventData = {
        notificationId: notificationData.notificationId,
        recipientId: notificationData.recipientId,
        readAt: notificationData.readAt || new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.IN_APP_NOTIFICATION_READ,
        eventData,
        {
          source: this.serviceName,
          correlationId: notificationData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published in-app notification read event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish in-app notification read event:",
        error
      );
      throw error;
    }
  }

  async publishInAppNotificationDismissed(notificationData) {
    try {
      const eventData = {
        notificationId: notificationData.notificationId,
        recipientId: notificationData.recipientId,
        dismissedAt: notificationData.dismissedAt || new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.IN_APP_NOTIFICATION_DISMISSED,
        eventData,
        {
          source: this.serviceName,
          correlationId: notificationData.correlationId,
          priority: "low",
        }
      );

      console.log(
        `📤 Published in-app notification dismissed event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish in-app notification dismissed event:",
        error
      );
      throw error;
    }
  }

  async publishNotificationTemplateCreated(templateData) {
    try {
      const eventData = {
        templateId: templateData.templateId,
        name: templateData.name,
        type: templateData.type,
        category: templateData.category,
        createdBy: templateData.createdBy,
        variables: templateData.variables,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.NOTIFICATION_TEMPLATE_CREATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: templateData.correlationId,
          priority: "low",
        }
      );

      console.log(
        `📤 Published notification template created event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish notification template created event:",
        error
      );
      throw error;
    }
  }

  async publishNotificationTemplateUpdated(templateData) {
    try {
      const eventData = {
        templateId: templateData.templateId,
        name: templateData.name,
        updatedBy: templateData.updatedBy,
        updatedFields: templateData.updatedFields,
        previousValues: templateData.previousValues,
        newValues: templateData.newValues,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.NOTIFICATION_TEMPLATE_UPDATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: templateData.correlationId,
          priority: "low",
        }
      );

      console.log(
        `📤 Published notification template updated event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish notification template updated event:",
        error
      );
      throw error;
    }
  }

  async publishNotificationTemplateDeleted(templateData) {
    try {
      const eventData = {
        templateId: templateData.templateId,
        name: templateData.name,
        deletedBy: templateData.deletedBy,
        reason: templateData.reason,
      };

      const eventId = await this.eventBus.publish(
        NOTIFICATION_EVENTS.NOTIFICATION_TEMPLATE_DELETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: templateData.correlationId,
          priority: "low",
        }
      );

      console.log(
        `📤 Published notification template deleted event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish notification template deleted event:",
        error
      );
      throw error;
    }
  }

  async publishEmailProviderFallback(fallbackData) {
    try {
      const eventData = {
        notificationId: fallbackData.notificationId,
        recipientId: fallbackData.recipientId,
        email: fallbackData.email,
        primaryProvider: fallbackData.primaryProvider,
        fallbackProvider: fallbackData.fallbackProvider,
        primaryError: fallbackData.primaryError,
        fallbackedAt: new Date().toISOString(),
        messageId: fallbackData.messageId,
      };

      const eventId = await this.eventBus.publish(
        "notification.email.provider.fallback",
        eventData,
        {
          source: this.serviceName,
          correlationId: fallbackData.correlationId,
          priority: "normal",
        }
      );

      console.log(`📤 Published email provider fallback event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email provider fallback event:",
        error
      );
      throw error;
    }
  }

  async publishEmailProviderRecovered(recoveryData) {
    try {
      const eventData = {
        notificationId: recoveryData.notificationId,
        recipientId: recoveryData.recipientId,
        email: recoveryData.email,
        recoveredProvider: recoveryData.recoveredProvider,
        previousProvider: recoveryData.previousProvider,
        recoveredAt: new Date().toISOString(),
        messageId: recoveryData.messageId,
      };

      const eventId = await this.eventBus.publish(
        "notification.email.provider.recovered",
        eventData,
        {
          source: this.serviceName,
          correlationId: recoveryData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published email provider recovery event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email provider recovery event:",
        error
      );
      throw error;
    }
  }

  async disconnect() {
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
  }

  // Health check
  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }
    return await this.eventBus.healthCheck();
  }
}

// Singleton instance
let notificationEventPublisher = null;

const getNotificationEventPublisher = () => {
  if (!notificationEventPublisher) {
    notificationEventPublisher = new NotificationEventPublisher();
  }
  return notificationEventPublisher;
};

module.exports = {
  NotificationEventPublisher,
  getNotificationEventPublisher,
};
