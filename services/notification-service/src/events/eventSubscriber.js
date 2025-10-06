const {
  getEventBus,
  shouldTriggerNotification,
  getNotificationTemplate,
  USER_EVENTS,
  PROJECT_EVENTS,
  DOCUMENT_EVENTS,
  AI_EVENTS,
  AUDIT_EVENTS,
  NOTIFICATION_EVENTS,
} = require("@leed-ai/event-bus");
const { getNotificationEventPublisher } = require("./eventPublisher");
const EmailService = require("../services/emailService");
const TemplateService = require("../services/templateService");
const Logger = require("@leed-ai/logger");

const logger = new Logger("notification-event-subscriber");

class NotificationEventSubscriber {
  constructor() {
    this.eventBus = null;
    this.serviceName = "notification-service";
    this.subscriptions = new Map();
    this.publisher = null;
    this.serviceStartTime = new Date();
    this.gracePeriodMinutes = parseInt(process.env.NOTIFICATION_GRACE_PERIOD_MINUTES) || 5;
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      this.publisher = getNotificationEventPublisher();

      await this.eventBus.connect();
      await this.publisher.initialize();

      await this.subscribeToEvents();

      await this.setupBulkEmailListeners();

      console.log("✅ Notification Service Event Subscriber initialized");
      console.log(`⏰ Grace period: ${this.gracePeriodMinutes} minutes (notifications will be skipped during this period)`);
      console.log(`⏰ Service started at: ${this.serviceStartTime.toISOString()}`);
    } catch (error) {
      console.error(
        "❌ Failed to initialize Notification Event Subscriber:",
        error
      );
      throw error;
    }
  }

  async subscribeToEvents() {
    try {
      console.log("🔍 Debug: checking methods exist:", {
        handleUserRegistrationCompleted:
          typeof this.handleUserRegistrationCompleted,
        handleUserCreated: typeof this.handleUserCreated,
      });

      const userRegistrationCompletedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_REGISTRATION_COMPLETED,
        this.handleUserRegistrationCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "userRegistrationCompleted",
        userRegistrationCompletedSub
      );

      if (typeof this.handleUserCreated !== "function") {
        console.error(
          "❌ handleUserCreated is not a function:",
          typeof this.handleUserCreated
        );
        throw new Error("handleUserCreated method is not defined");
      }

      const userCreatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_CREATED,
        this.handleUserCreated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userCreated", userCreatedSub);

      const userInvitedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_INVITATION_SENT,
        this.handleUserInvited.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userInvited", userInvitedSub);

      const userLoginFailedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_LOGIN_FAILED,
        this.handleUserLoginFailed.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userLoginFailed", userLoginFailedSub);

      const userPasswordChangedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_PASSWORD_CHANGED,
        this.handleUserPasswordChanged.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userPasswordChanged", userPasswordChangedSub);

      const emailVerifiedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_EMAIL_VERIFIED,
        this.handleUserEmailVerified.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("emailVerified", emailVerifiedSub);

      const userActivatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_ACCOUNT_ACTIVATED,
        this.handleUserActivated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("userActivated", userActivatedSub);

      const invitationAcceptedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_INVITATION_ACCEPTED,
        this.handleUserInvitationAccepted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("invitationAccepted", invitationAcceptedSub);

      const emailVerificationRequestedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_EMAIL_VERIFICATION_REQUESTED,
        this.handleEmailVerificationRequested.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "emailVerificationRequested",
        emailVerificationRequestedSub
      );

      const emailVerificationResentSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_EMAIL_VERIFICATION_RESENT,
        this.handleEmailVerificationResent.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "emailVerificationResent",
        emailVerificationResentSub
      );

      const passwordResetRequestedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_PASSWORD_RESET_REQUESTED,
        this.handlePasswordResetRequested.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "passwordResetRequested",
        passwordResetRequestedSub
      );

      const passwordResetCompletedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_PASSWORD_RESET_COMPLETED,
        this.handlePasswordResetCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "passwordResetCompleted",
        passwordResetCompletedSub
      );

      const projectCreatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_CREATED,
        this.handleProjectCreated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectCreated", projectCreatedSub);

      const projectAnalysisCompletedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_ANALYSIS_COMPLETED,
        this.handleProjectAnalysisCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "projectAnalysisCompleted",
        projectAnalysisCompletedSub
      );

      const projectAnalysisFailedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_ANALYSIS_FAILED,
        this.handleProjectAnalysisFailed.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectAnalysisFailed", projectAnalysisFailedSub);

      const projectScoreUpdatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_SCORE_UPDATED,
        this.handleProjectScoreUpdated.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectScoreUpdated", projectScoreUpdatedSub);

      const projectMemberAddedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_MEMBER_ADDED,
        this.handleProjectMemberAdded.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("projectMemberAdded", projectMemberAddedSub);

      const projectMilestoneCompletedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_MILESTONE_COMPLETED,
        this.handleProjectMilestoneCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "projectMilestoneCompleted",
        projectMilestoneCompletedSub
      );

      const projectDeadlineApproachingSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_DEADLINE_APPROACHING,
        this.handleProjectDeadlineApproaching.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "projectDeadlineApproaching",
        projectDeadlineApproachingSub
      );

      const documentUploadCompletedSub = await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_UPLOAD_COMPLETED,
        this.handleDocumentUploadCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "documentUploadCompleted",
        documentUploadCompletedSub
      );

      const documentValidationFailedSub = await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_VALIDATION_FAILED,
        this.handleDocumentValidationFailed.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set(
        "documentValidationFailed",
        documentValidationFailedSub
      );

      const aiAnalysisCompletedSub = await this.eventBus.subscribe(
        AI_EVENTS.AI_ANALYSIS_COMPLETED,
        this.handleAiAnalysisCompleted.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("aiAnalysisCompleted", aiAnalysisCompletedSub);

      const aiAnalysisFailedSub = await this.eventBus.subscribe(
        AI_EVENTS.AI_ANALYSIS_FAILED,
        this.handleAiAnalysisFailed.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("aiAnalysisFailed", aiAnalysisFailedSub);

      const errorOccurredSub = await this.eventBus.subscribe(
        AUDIT_EVENTS.ERROR_OCCURRED,
        this.handleErrorOccurred.bind(this),
        { timeout: 30000 }
      );
      this.subscriptions.set("errorOccurred", errorOccurredSub);

      const allEventsSub = await this.eventBus.subscribe(
        "events:all",
        this.handleAllEvents.bind(this),
        { timeout: 10000, dlq: false }
      );
      this.subscriptions.set("allEvents", allEventsSub);

      console.log(`✅ Subscribed to ${this.subscriptions.size} event types`);
    } catch (error) {
      console.error("❌ Failed to subscribe to events:", error);
      throw error;
    }
  }

  async setupBulkEmailListeners() {
    await this.eventBus.subscribe(
      NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED,
      this.handleEmailSendRequested.bind(this)
    );

    logger.info("Bulk email event listeners registered");
  }

  shouldProcessEvent(event, eventType = 'notification') {
    try {
      const now = new Date();
      const serviceDuration = (now - this.serviceStartTime) / (1000 * 60);
      
      if (serviceDuration < this.gracePeriodMinutes) {
        console.log(`⏸️ Skipping ${eventType} during grace period (${serviceDuration.toFixed(1)}min < ${this.gracePeriodMinutes}min): ${event.id}`);
        return false;
      }

      if (event.timestamp) {
        const eventTime = new Date(event.timestamp);
        const eventAge = (now - eventTime) / (1000 * 60);
        const maxEventAgeMinutes = parseInt(process.env.MAX_EVENT_AGE_MINUTES) || 30;
        
        if (eventAge > maxEventAgeMinutes) {
          console.log(`⏸️ Skipping old ${eventType} event (${eventAge.toFixed(1)}min > ${maxEventAgeMinutes}min): ${event.id}`);
          return false;
        }
      }

      if (event.data && event.data.timestamp) {
        const dataTime = new Date(event.data.timestamp);
        const dataAge = (now - dataTime) / (1000 * 60);
        const maxEventAgeMinutes = parseInt(process.env.MAX_EVENT_AGE_MINUTES) || 30;
        
        if (dataAge > maxEventAgeMinutes) {
          console.log(`⏸️ Skipping old ${eventType} event by data timestamp (${dataAge.toFixed(1)}min > ${maxEventAgeMinutes}min): ${event.id}`);
          return false;
        }
      }

      return true;
    } catch (error) {
      console.error(`❌ Error checking if should process event ${event.id}:`, error);
      return true;
    }
  }

  async handleEmailSendRequested(event) {
    try {
      console.log(
        "🔍 NOTIFICATION SERVICE: Received EMAIL_SEND_REQUESTED:",
        JSON.stringify({
          eventId: event.id,
          eventType: event.type,
          eventData: event.data,
          timestamp: new Date().toISOString(),
        })
      );

      const eventData = event.data || event;

      if (eventData.type === "bulk_project_invitation") {
        console.log("📧 Processing bulk project invitation email");
        return this.handleBulkProjectInvitation(eventData);
      }

      if (eventData.type === "document_sharing") {
        return this.handleDocumentSharingEmail(eventData);
      }

      logger.info("Handling email send request", {
        to: eventData.to,
        template: eventData.template,
        subject: eventData.subject,
        service: eventData.service,
        type: eventData.type,
        correlationId: eventData.correlationId,
      });

      if (eventData.to && eventData.template) {
        const notificationData = {
          type: "email",
          email: eventData.to,
          template: eventData.template,
          templateData: eventData.data || {},
          category: eventData.category || "general",
          priority: eventData.priority || "normal",
          correlationId: eventData.correlationId,
        };

        const result = await this.sendNotification(notificationData);

        logger.info("Email sent successfully", {
          notificationId: result?.notificationId,
          recipient: eventData.to,
          template: eventData.template,
          provider: result?.provider,
          correlationId: eventData.correlationId,
        });
      } else {
        logger.warn("Invalid email request data - missing 'to' or 'template'", {
          hasTo: !!eventData.to,
          hasTemplate: !!eventData.template,
          eventData: JSON.stringify(eventData, null, 2),
        });
      }
    } catch (error) {
      logger.error("Failed to handle email send request:", error);
    }
  }

  async handleBulkProjectInvitation(event) {
    try {
      const eventData = event.data || event;
      const {
        projectId,
        projectName,
        projectType,
        projectDescription,
        invitedBy,
        teamMemberEmails,
        correlationId,
      } = eventData;

      logger.info("Handling bulk project invitation emails", {
        projectId,
        projectName,
        teamMemberCount: teamMemberEmails?.length || 0,
        correlationId,
      });

      if (!teamMemberEmails || teamMemberEmails.length === 0) {
        logger.warn("No team members found for project invitation", {
          projectId,
          projectName,
        });
        return;
      }

      const emails = teamMemberEmails.map((member) => ({
        to: {
          email: member.email,
          name: member.fullName,
        },
        template: "project-invitation",
        data: {
          fullName: member.fullName,
          projectName,
          projectType,
          projectDescription,
          invitedBy,
          role: member.role,
          invitationUrl: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/projects/${projectId}`,
          supportEmail: "support@leed-ai.com",
          platformName: "GREEN AI Platform",
        },
        subject: `You're invited to join ${projectName} on GREEN AI`,
        priority: "high",
        category: "project_invitation",
        tags: ["project", "invitation", "team"],
        metadata: {
          projectId,
          correlationId,
          eventType: "project_invitation",
        },
      }));

      const EmailService = require("../services/emailService");
      const bulkResult = await EmailService.sendBulkEmails(emails);

      console.log("📧 NOTIFICATION SERVICE: Bulk email result:", {
        bulkResultType: typeof bulkResult,
        hasResults: !!bulkResult.results,
        resultsLength: bulkResult.results?.length || 0,
        projectId,
      });

      const results = bulkResult.results || [];
      const successCount = results.filter((r) => r.success).length;
      const failureCount = results.length - successCount;

      if (successCount > 0) {
        await this.eventBus.publish(PROJECT_EVENTS.PROJECT_INVITATION_SENT, {
          projectId,
          projectName,
          sentCount: successCount,
          totalCount: teamMemberEmails.length,
          correlationId,
          sentAt: new Date().toISOString(),
        });
      }

      if (failureCount > 0) {
        await this.eventBus.publish(PROJECT_EVENTS.PROJECT_INVITATION_FAILED, {
          projectId,
          projectName,
          failureCount,
          totalCount: teamMemberEmails.length,
          correlationId,
          failedAt: new Date().toISOString(),
        });
      }

      logger.info("Project invitation emails processed", {
        projectId,
        successCount,
        failureCount,
        correlationId,
      });
    } catch (error) {
      logger.error("Failed to handle bulk project invitation:", error);
    }
  }

  async handleDocumentSharingEmail(event) {
    const eventData = event.data || event;

    if (!event || typeof event !== "object") {
      logger.error("❌ Invalid event received in handleDocumentSharingEmail", {
        event: event,
        eventType: typeof event,
      });
      throw new Error("Invalid event structure received");
    }

    try {
      logger.info("🚀 Starting document sharing email handler", {
        eventType: event.type,
        eventKeys: Object.keys(event),
        hasData: !!event.data,
        dataKeys: event.data ? Object.keys(event.data) : [],
        correlationId: event.correlationId || event.data?.correlationId,
        timestamp: new Date().toISOString(),
      });

      const to = event.to || eventData.to || [];
      const cc = event.cc || eventData.cc || [];
      const subject = event.subject || eventData.subject;
      const template = event.template || eventData.template || "document-links";
      const priority = event.priority || eventData.priority || "high";
      const category =
        event.category || eventData.category || "document_sharing";
      const correlationId = event.correlationId || eventData.correlationId;

      const documents =
        eventData.documents ||
        eventData.documentUrls ||
        eventData.attachments ||
        [];
      const projectName =
        eventData.projectName || eventData.project?.name || "GREEN AI Project";

      logger.info("📋 Extracted event data", {
        to: to?.length || 0,
        cc: cc?.length || 0,
        subject,
        template,
        priority,
        category,
        correlationId,
        documentsCount: documents?.length || 0,
        projectName,
        eventDataKeys: Object.keys(eventData),
      });

      if (!to || to.length === 0) {
        logger.warn("⚠️ No recipients found for document sharing email", {
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          correlationId: eventData?.correlationId,
          eventData: JSON.stringify(eventData, null, 2),
        });
        return;
      }

      if (!documents || documents.length === 0) {
        logger.warn("⚠️ No documents found for document sharing email", {
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          correlationId: eventData?.correlationId,
          documents: documents,
        });
        return;
      }

      const normalizedTo = Array.isArray(to) ? to : [to];
      const normalizedCc = Array.isArray(cc) ? cc : cc ? [cc] : [];

      logger.info("📧 Recipients normalized", {
        toCount: normalizedTo.length,
        ccCount: normalizedCc.length,
        to: normalizedTo,
        cc: normalizedCc,
      });

      const attachments =
        Array.isArray(eventData.attachments) && eventData.attachments.length > 0
          ? eventData.attachments
          : (Array.isArray(documents) ? documents : []).map((url, index) => {
              try {
                const u = new URL(url);
                let filename = decodeURIComponent(
                  u.pathname.split("/").pop() || ""
                );
                filename = filename.split("?")[0] || `document_${index + 1}`;
                return { filename, path: url };
              } catch (e) {
                return { filename: `document_${index + 1}`, path: url };
              }
            });

      logger.info("📎 Attachments prepared for document sharing email", {
        documentsCount: Array.isArray(documents) ? documents.length : 0,
        hasAttachments: attachments.length > 0,
        attachmentCount: attachments.length,
        attachments,
      });

      const emails = normalizedTo.map((recipient) => ({
        to: typeof recipient === "string" ? { email: recipient } : recipient,
        cc: normalizedCc,
        template: "document-sharing",
        subject:
          subject || `Your GREEN AI documents are ready - ${projectName}`,
        priority: priority || "high",
        category: category || "document_sharing",
        attachments,
        data: {
          projectName,
          projectType: eventData.projectType,
          message: eventData.message,
          documents: documents,
          jobId: eventData.jobId,
          projectId: eventData.projectId,
          organizationId: eventData.organizationId,
          organizationName: eventData.organizationName,
          supportEmail: eventData.supportEmail || "support@leed-ai.com",
          platformName: eventData.platformName || "GREEN AI Platform",
          totalFiles: eventData.totalFiles,
          jobStatus: eventData.jobStatus,
          documentsGenerationStatus: eventData.documentsGenerationStatus,
          processingCompletedAt: eventData.processingCompletedAt,
          leedScore: eventData.leedScore,
          completionPercentage: eventData.completionPercentage,
        },
        tags: eventData.tags || ["documents", "project", "leed", "ocr"],
        metadata: {
          correlationId,
          jobId: eventData.jobId,
          projectId: eventData.projectId,
          service: "notification-service",
          source: "event-subscriber",
        },
      }));

      logger.info("📧 Created email objects for each recipient", {
        totalEmails: emails.length,
        recipients: normalizedTo,
        template: "document-sharing",
        subject:
          subject || `Your GREEN AI documents are ready - ${projectName}`,
        documentUrlsCount: documents.length,
        note: "Documents included as URLs in template data, not as email attachments",
      });

      logger.info("📧 Document sharing email data prepared", {
        totalEmails: emails.length,
        recipients: normalizedTo,
        template: "document-sharing",
        subject:
          subject || `Your GREEN AI documents are ready - ${projectName}`,
        priority: priority || "high",
        category: category || "document_sharing",
        documentUrlsCount: documents.length,
        note: "Documents included as URLs in template data",
        correlationId,
      });

      logger.info("📤 Calling EmailService.sendBulkEmails...");

      let emailResult;
      try {
        const EmailService = require("../services/emailService");
        if (
          !EmailService ||
          typeof EmailService.sendBulkEmails !== "function"
        ) {
          throw new Error("EmailService.sendBulkEmails is not available");
        }

        emailResult = await EmailService.sendBulkEmails(emails);
        logger.info("📥 EmailService.sendBulkEmails completed", {
          success: emailResult?.success,
          hasError: !!emailResult?.error,
          total: emailResult?.total,
          sent: emailResult?.sent,
          failed: emailResult?.failed,
          resultKeys: Object.keys(emailResult || {}),
        });
      } catch (emailServiceError) {
        logger.error("❌ EmailService error", {
          error: emailServiceError.message,
          stack: emailServiceError.stack,
          emails: JSON.stringify(emails, null, 2),
        });
        throw emailServiceError;
      }

      if (emailResult.success) {
        logger.info("✅ Document sharing emails sent successfully", {
          correlationId,
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          totalRecipients: emailResult.total,
          sentCount: emailResult.sent,
          failedCount: emailResult.failed,
          ccCount: normalizedCc.length,
          sentAt: new Date().toISOString(),
        });

        await this.eventBus.publish(NOTIFICATION_EVENTS.EMAIL_SENT, {
          type: "document_sharing",
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          recipientCount: emailResult.sent,
          totalRecipients: emailResult.total,
          ccCount: normalizedCc.length,
          correlationId,
          sentAt: new Date().toISOString(),
        });
      } else {
        logger.error("❌ Failed to send document sharing emails", {
          correlationId,
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          error: emailResult.error,
          totalRecipients: emailResult.total,
          sentCount: emailResult.sent,
          failedCount: emailResult.failed,
          ccCount: normalizedCc.length,
        });

        await this.eventBus.publish(NOTIFICATION_EVENTS.EMAIL_FAILED, {
          type: "document_sharing",
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          recipientCount: emailResult.sent,
          totalRecipients: emailResult.total,
          ccCount: normalizedCc.length,
          correlationId,
          failedAt: new Date().toISOString(),
          error: emailResult.error,
        });
      }

      return emailResult;
    } catch (error) {
      logger.error("❌ Failed to handle document sharing email", {
        error: error.message,
        stack: error.stack,
        correlationId: eventData?.correlationId,
        jobId: eventData?.jobId,
        projectId: eventData?.projectId,
      });

      try {
        await this.eventBus.publish(NOTIFICATION_EVENTS.EMAIL_FAILED, {
          type: "document_sharing",
          jobId: eventData?.jobId,
          projectId: eventData?.projectId,
          correlationId: eventData?.correlationId,
          failedAt: new Date().toISOString(),
          structure: "document_sharing",
          error: error.message,
        });
      } catch (publishError) {
        logger.error("Failed to publish email failure event", publishError);
      }

      throw error;
    }
  }

  async sendNotification(notificationData) {
    console.log("📤 Sending notification:", notificationData);
    try {
      logger.info("📧 Sending notification", {
        type: notificationData.type,
        template: notificationData.template,
        recipient: notificationData.email,
      });

      if (notificationData.type === "email") {
        const templateData = {
          ...notificationData.templateData,
          loginUrl: process.env.FRONTEND_URL || "http://localhost:4000/login",
        };

        const result = await EmailService.sendEmail({
          to: notificationData.email,
          template: notificationData.template,
          data: templateData,
          priority: notificationData.priority || "normal",
          category: notificationData.category || "general",
          notificationId: notificationData.notificationId,
          metadata: {
            recipientId: notificationData.recipientId,
            correlationId: notificationData.correlationId,
          },
        });

        console.log("📧 Email send result:", result);

        if (result.success) {
          logger.info("✅ Email sent successfully", {
            notificationId: result.notificationId,
            recipient: notificationData.email,
            template: notificationData.template,
            messageId: result.messageId,
            provider: result.provider,
            usedFallback: result.usedFallback,
            primaryError: result.primaryError,
          });
        } else {
          logger.error("❌ Email sending failed", {
            notificationId: result.notificationId,
            recipient: notificationData.email,
            template: notificationData.template,
            error: result.error,
            primaryError: result.primaryError,
            fallbackError: result.fallbackError,
          });

          throw new Error(`Email sending failed: ${result.error}`);
        }

        return result;
      } else {
        if (notificationData.type === "push") {
          await this.publisher.publishPushSendRequested(notificationData);
        } else if (notificationData.type === "sms") {
          await this.publisher.publishSmsSendRequested(notificationData);
        } else if (notificationData.type === "in_app") {
          await this.publisher.publishInAppNotificationCreated(
            notificationData
          );
        }
      }
    } catch (error) {
      logger.error("❌ Failed to send notification:", error);
      throw error;
    }
  }

  async handleUserRegistrationCompleted(event) {
    try {
      console.log(`📥 Handling user registration completed event: ${event.id}`);

      if (!this.shouldProcessEvent(event, 'welcome email')) {
        return;
      }

      const { userId, email, fullName } = event.data;

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: email,
        template: "user-welcome",
        templateData: {
          fullName,
          email,
        },
        priority: "high",
        category: "auth",
        correlationId: event.correlationId,
      });

      console.log(`✅ Welcome email sent to ${email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user registration completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserCreated(event) {
    try {
      console.log(`📥 Handling user registration completed event: ${event.id}`);

      if (!this.shouldProcessEvent(event, 'user creation email')) {
        return;
      }

      const {
        userId,
        email,
        fullName,

        accountType,
        organizationId,
        tempPassword,
      } = event.data;

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: email,
        template: "user-welcome",
        templateData: {
          fullName,
          loginUrl: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/login`,
          email,
          accountType,
          organizationId,
          tempPassword: tempPassword,
        },
        priority: "high",
        category: "auth",
        correlationId: event.correlationId,
      });

      console.log(`✅ Welcome email sent to ${email} for user creation`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user created event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserInvited(event) {
    try {
      console.log(`📥 Handling user invited event: ${event.id}`);

      const {
        email,
        invitedBy,
        organizationId,
        role,
        invitationToken,
        expiresAt,
      } = event.data;

      const inviterInfo = await this.getUserInfo(invitedBy);

      await this.sendNotification({
        type: "email",
        email: email,
        template: "user-invitation",
        templateData: {
          fullName: email.split("@")[0], // Use email prefix as fallback name
          inviterName: inviterInfo.name || "Admin",
          organizationName: inviterInfo.organizationName || "Organization",
          role,
          invitationToken,
          expiresAt,
          invitationLink: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/accept-invitation?token=${invitationToken}&email=${email}`,
        },
        priority: "high",
        category: "auth",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent invitation notification to ${email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user invited event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserLoginFailed(event) {
    try {
      console.log(`📥 Handling user login failed event: ${event.id}`);

      const { email, ipAddress, attempts } = event.data;

      if (attempts >= 3) {
        await this.sendNotification({
          type: "email",
          email: email,
          template: "security-alert",
          templateData: {
            eventType: "Multiple failed login attempts",
            ipAddress,
            attempts,
            timestamp: new Date().toISOString(),
          },
          priority: "high",
          category: "security",
          correlationId: event.correlationId,
        });

        console.log(`✅ Sent security alert to ${email}`);
      }
    } catch (error) {
      console.error(
        `❌ Failed to handle user login failed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserPasswordChanged(event) {
    try {
      console.log(`📥 Handling user password changed event: ${event.id}`);

      if (!this.shouldProcessEvent(event, 'password change notification')) {
        return;
      }

      const { userId, email } = event.data;
      const userInfo = await this.getUserInfo(userId);

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: email,
        template: "password-changed",
        templateData: {
          fullName: userInfo.fullName,

          changedAt: event.data.changedAt,
        },
        priority: "normal",
        category: "security",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent password change notification to ${email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user password changed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserEmailVerified(event) {
    try {
      console.log(`📥 Handling user email verified event: ${event.id}`);

      if (!this.shouldProcessEvent(event, 'email verification confirmation')) {
        return;
      }

      const { userId, email } = event.data;
      const userInfo = await this.getUserInfo(userId);

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: email,
        template: "email-verified",
        templateData: {
          fullName: userInfo.fullName,
          email: email,
          verifiedAt: event.data.verifiedAt,
          dashboardUrl: `${process.env.FRONTEND_URL || 'https://app.green-ai.com'}/dashboard`
        },
        priority: "normal",
        category: "auth",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent email verification confirmation to ${email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user email verified event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserActivated(event) {
    try {
      console.log(`📥 Handling user activated event: ${event.id}`);

      const { userId, email, fullName } = event.data;

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: email,
        template: "account-activated",
        templateData: {
          fullName,
          activatedAt: event.data.activatedAt,
          loginUrl: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/login`,
        },
        priority: "high",
        category: "auth",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent account activation notification to ${email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user activated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserInvitationAccepted(event) {
    try {
      logger.info("Handling user invitation accepted event", {
        eventId: event.id,
        userId: event.data.userId,
        email: event.data.email,
      });

      const notificationData = {
        to: {
          email: event.data.email,
          name: event.data.fullName,
          userId: event.data.userId,
        },
        template: "user-invitation-accepted",
        data: {
          name: event.data.fullName,
          organizationName: event.data.organizationName,
          role: event.data.role,
          acceptedAt: event.data.acceptedAt,
        },
        category: "user",
        tags: ["invitation", "accepted"],
        priority: "normal",
      };

      const result = await this.sendNotification(notificationData);

      await this.publisher.publishNotificationSent({
        notificationId: result.notificationId,
        recipientId: event.data.userId,
        email: event.data.email,
        template: "user-invitation-accepted",
        sentAt: new Date().toISOString(),
        correlationId: event.correlationId,
      });

      logger.info("User invitation accepted notification sent successfully", {
        notificationId: result.notificationId,
        userId: event.data.userId,
      });
    } catch (error) {
      logger.error("Failed to handle user invitation accepted event:", error);
      throw error;
    }
  }

  async handleEmailVerificationRequested(event) {
    try {
      logger.info("Handling email verification requested event", {
        eventId: event.id,
        userId: event.data.userId,
        email: event.data.email,
      });

      const notificationData = {
        type: "email",
        email: event.data.email,
        recipientId: event.data.userId,
        template: "verify-email",
        templateData: {
          name: event.data.fullName,
          verificationCode: event.data.verificationCode,
          verificationLink: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/verify-email?code=${event.data.verificationCode}&email=${
            event.data.email
          }`,
          expiresIn: "24 hours",
        },
        category: "auth",
        tags: ["email-verification", "registration"],
        priority: "high",
        correlationId: event.correlationId,
      };

      const result = await this.sendNotification(notificationData);

      await this.publisher.publishEmailVerificationSent({
        userId: event.data.userId,
        email: event.data.email,
        notificationId: result.notificationId,
        sentAt: new Date().toISOString(),
        expiresAt: event.data.expiresAt,
        correlationId: event.correlationId,
      });

      logger.info("Email verification notification sent successfully", {
        notificationId: result.notificationId,
        userId: event.data.userId,
        email: event.data.email,
      });
    } catch (error) {
      logger.error(
        "Failed to handle email verification requested event:",
        error
      );

      try {
        await this.publisher.publishEmailVerificationFailed({
          userId: event.data.userId,
          email: event.data.email,
          reason: error.message,
          errorCode: "EMAIL_SEND_FAILED",
          attemptCount: 1,
          correlationId: event.correlationId,
        });
      } catch (publishError) {
        logger.error(
          "Failed to publish email verification failed event:",
          publishError
        );
      }

      throw error;
    }
  }

  async handleEmailVerificationResent(event) {
    try {
      logger.info("Handling email verification resent event", {
        eventId: event.id,
        userId: event.data.userId,
        email: event.data.email,
      });

      const notificationData = {
        type: "email",
        email: event.data.email,
        recipientId: event.data.userId,
        template: "verify-email",
        templateData: {
          name: event.data.fullName || "User",
          verificationCode: event.data.newVerificationCode,
          verificationLink: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/verify-email?code=${event.data.newVerificationCode}&email=${
            event.data.email
          }`,
          expiresIn: "24 hours",
        },
        category: "auth",
        tags: ["email-verification", "resent"],
        priority: "high",
        correlationId: event.correlationId,
      };

      const result = await this.sendNotification(notificationData);

      await this.publisher.publishEmailVerificationSent({
        userId: event.data.userId,
        email: event.data.email,
        notificationId: result.notificationId,
        sentAt: new Date().toISOString(),
        expiresAt: event.data.newExpiresAt,
        correlationId: event.correlationId,
      });

      logger.info("Email verification resend notification sent successfully", {
        notificationId: result.notificationId,
        userId: event.data.userId,
        email: event.data.email,
      });
    } catch (error) {
      logger.error("Failed to handle email verification resent event:", error);

      try {
        await this.publisher.publishEmailVerificationFailed({
          userId: event.data.userId,
          email: event.data.email,
          reason: error.message,
          errorCode: "EMAIL_SEND_FAILED",
          attemptCount: event.data.previousAttempts + 1,
          correlationId: event.correlationId,
        });
      } catch (publishError) {
        logger.error(
          "Failed to publish email verification failed event:",
          publishError
        );
      }

      throw error;
    }
  }

  async handlePasswordResetRequested(event) {
    try {
      logger.info("Handling password reset requested event", {
        eventId: event.id,
        userId: event.data.userId,
        email: event.data.email,
      });

      const notificationData = {
        type: "email",
        email: event.data.email,
        recipientId: event.data.userId,
        template: "password-reset",
        templateData: {
          name: event.data.fullName,
          resetLink: `${
            process.env.FRONTEND_URL || "http://localhost:4000"
          }/reset-password?token=${event.data.resetToken}`,
          expiresIn: "1 hour",
          ipAddress: event.data.ipAddress,
          userAgent: event.data.userAgent,
        },
        category: "auth",
        tags: ["password-reset", "security"],
        priority: "high",
        correlationId: event.correlationId,
      };

      const result = await this.sendNotification(notificationData);

      await this.publisher.publishPasswordResetSent({
        userId: event.data.userId,
        email: event.data.email,
        notificationId: result.notificationId,
        sentAt: new Date().toISOString(),
        expiresAt: event.data.expiresAt,
        correlationId: event.correlationId,
      });

      logger.info("Password reset notification sent successfully", {
        notificationId: result.notificationId,
        userId: event.data.userId,
        email: event.data.email,
      });
    } catch (error) {
      logger.error("Failed to handle password reset requested event:", error);

      try {
        await this.publisher.publishPasswordResetFailed({
          userId: event.data.userId,
          email: event.data.email,
          reason: error.message,
          errorCode: "EMAIL_SEND_FAILED",
          attemptCount: 1,
          correlationId: event.correlationId,
        });
      } catch (publishError) {
        logger.error(
          "Failed to publish password reset failed event:",
          publishError
        );
      }

      throw error;
    }
  }

  async handlePasswordResetCompleted(event) {
    try {
      logger.info("Handling password reset completed event", {
        eventId: event.id,
        userId: event.data.userId,
        email: event.data.email,
      });

      const notificationData = {
        to: {
          email: event.data.email,
          name: event.data.fullName || "User",
          userId: event.data.userId,
        },
        template: "password-reset-success",
        data: {
          name: event.data.fullName || "User",
          resetAt: event.data.resetAt,
          ipAddress: event.data.ipAddress,
          userAgent: event.data.userAgent,
        },
        category: "auth",
        tags: ["password-reset", "security", "success"],
        priority: "normal",
      };

      const result = await this.sendNotification(notificationData);

      logger.info("Password reset success notification sent successfully", {
        notificationId: result?.notificationId,
        userId: event.data.userId,
        email: event.data.email,
      });
    } catch (error) {
      logger.error("Failed to handle password reset completed event:", error);
      throw error;
    }
  }

  async handleProjectCreated(event) {
    try {
      console.log(`📥 Handling project created event: ${event.id}`);

      const { projectId, createdBy, name } = event.data;
      const userInfo = await this.getUserInfo(createdBy);

      await this.sendNotification({
        type: "email",
        recipientId: createdBy,
        email: userInfo.email,
        template: "project-created",
        templateData: {
          fullName: userInfo.fullName,
          projectName: name,
          projectId,
        },
        priority: "normal",
        category: "project",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent project creation notification to ${userInfo.email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle project created event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectAnalysisCompleted(event) {
    try {
      console.log(`📥 Handling project analysis completed event: ${event.id}`);

      const { projectId, userId } = event.data;
      const [userInfo, projectInfo] = await Promise.all([
        this.getUserInfo(userId),
        this.getProjectInfo(projectId),
      ]);

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: userInfo.email,
        template: "analysis-completed",
        templateData: {
          fullName: userInfo.fullName,
          projectName: projectInfo.name,
          projectId,
        },
        priority: "high",
        category: "project",
        correlationId: event.correlationId,
      });

      console.log(
        `✅ Sent analysis completion notification to ${userInfo.email}`
      );
    } catch (error) {
      console.error(
        `❌ Failed to handle project analysis completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectAnalysisFailed(event) {
    try {
      console.log(`📥 Handling project analysis failed event: ${event.id}`);

      const { projectId, userId, error: analysisError } = event.data;
      const [userInfo, projectInfo] = await Promise.all([
        this.getUserInfo(userId),
        this.getProjectInfo(projectId),
      ]);

      await this.sendNotification({
        type: "email",
        recipientId: userId,
        email: userInfo.email,
        template: "analysis-failed",
        templateData: {
          fullName: userInfo.fullName,
          projectName: projectInfo.name,
          projectId,
          error: analysisError,
        },
        priority: "high",
        category: "project",
        correlationId: event.correlationId,
      });

      console.log(`✅ Sent analysis failure notification to ${userInfo.email}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle project analysis failed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectScoreUpdated(event) {
    console.log(`📥 Handling project score updated event: ${event.id}`);
  }

  async handleProjectMemberAdded(event) {
    console.log(`📥 Handling project member added event: ${event.id}`);
  }

  async handleProjectMilestoneCompleted(event) {
    console.log(`📥 Handling project milestone completed event: ${event.id}`);
  }

  async handleProjectDeadlineApproaching(event) {
    console.log(`📥 Handling project deadline approaching event: ${event.id}`);
  }

  async handleDocumentUploadCompleted(event) {
    console.log(`📥 Handling document upload completed event: ${event.id}`);
  }

  async handleDocumentValidationFailed(event) {
    console.log(`📥 Handling document validation failed event: ${event.id}`);
  }

  async handleAiAnalysisCompleted(event) {
    console.log(`📥 Handling AI analysis completed event: ${event.id}`);
  }

  async handleAiAnalysisFailed(event) {
    console.log(`📥 Handling AI analysis failed event: ${event.id}`);
  }

  async handleErrorOccurred(event) {
    console.log(`📥 Handling error occurred event: ${event.id}`);
  }

  async handleAllEvents(event) {
    try {
      if (shouldTriggerNotification(event)) {
        const template = getNotificationTemplate(event);

        if (!this.isEventHandledBySpecificHandler(event.type)) {
          await this.handleGenericNotification(event, template);
        }
      }
    } catch (error) {
      console.error(`❌ Failed to handle event ${event.id}:`, error);
    }
  }

  async getUserInfo(userId) {
    try {
      console.log(`Fetching user info for ${userId}`);

      return {
        fullName: "John Doe",
        email: "john.doe@example.com",
        organizationName: "Example Organization",
      };
    } catch (error) {
      logger.error("Failed to get user info:", error);
      throw error;
    }
  }

  async getCompanyInfo(organizationId) {
    try {
      console.log(`Fetching company info for ${organizationId}`);

      return {
        name: "Example Organization",
      };
    } catch (error) {
      logger.error("Failed to get company info:", error);
      throw error;
    }
  }

  async getProjectInfo(projectId) {
    try {
      console.log(`Fetching project info for ${projectId}`);

      return {
        name: "Example Project",
      };
    } catch (error) {
      logger.error("Failed to get project info:", error);
      throw error;
    }
  }

  async getProjectTeamMembers(projectId) {
    try {
      console.log(`Fetching team members for project ${projectId}`);

      return [];
    } catch (error) {
      logger.error("Failed to get project team members:", error);
      throw error;
    }
  }

  async getMilestoneInfo(milestoneId) {
    try {
      console.log(`Fetching milestone info for ${milestoneId}`);

      return {
        name: "Example Milestone",
      };
    } catch (error) {
      logger.error("Failed to get milestone info:", error);
      throw error;
    }
  }

  async getDocumentInfo(documentId) {
    try {
      console.log(`Fetching document info for ${documentId}`);

      return {
        fileName: "example.pdf",
        uploadedBy: "user123",
        uploaderEmail: "user@example.com",
        uploaderFullName: "John Doe",
      };
    } catch (error) {
      logger.error("Failed to get document info:", error);
      throw error;
    }
  }

  async getSystemAdministrators() {
    try {
      console.log("Fetching system administrators");

      return [];
    } catch (error) {
      logger.error("Failed to get system administrators:", error);
      throw error;
    }
  }

  isEventHandledBySpecificHandler(eventType) {
    const handledEvents = [
      USER_EVENTS.USER_REGISTRATION_COMPLETED,
      USER_EVENTS.USER_CREATED,
      USER_EVENTS.USER_INVITATION_SENT,
      USER_EVENTS.USER_LOGIN_FAILED,
      USER_EVENTS.USER_PASSWORD_CHANGED,
      USER_EVENTS.USER_EMAIL_VERIFIED,
      USER_EVENTS.USER_ACTIVATED,
      USER_EVENTS.USER_INVITATION_ACCEPTED,
      PROJECT_EVENTS.PROJECT_CREATED,
      PROJECT_EVENTS.PROJECT_ANALYSIS_COMPLETED,
      PROJECT_EVENTS.PROJECT_ANALYSIS_FAILED,
      PROJECT_EVENTS.PROJECT_SCORE_UPDATED,
      PROJECT_EVENTS.PROJECT_MEMBER_ADDED,
      PROJECT_EVENTS.PROJECT_MILESTONE_COMPLETED,
      PROJECT_EVENTS.PROJECT_DEADLINE_APPROACHING,
      DOCUMENT_EVENTS.DOCUMENT_UPLOAD_COMPLETED,
      DOCUMENT_EVENTS.DOCUMENT_VALIDATION_FAILED,
      AI_EVENTS.AI_ANALYSIS_COMPLETED,
      AI_EVENTS.AI_ANALYSIS_FAILED,
      AUDIT_EVENTS.ERROR_OCCURRED,
    ];

    return handledEvents.includes(eventType);
  }

  async handleGenericNotification(event, template) {
    console.log(
      `Handling generic notification for event ${event.type} with template ${template}`
    );
  }

  async unsubscribeAll() {
    try {
      for (const [eventType, handlerId] of this.subscriptions) {
        await this.eventBus.unsubscribe(eventType, handlerId);
      }
      this.subscriptions.clear();
      console.log("✅ Unsubscribed from all events");
    } catch (error) {
      console.error("❌ Failed to unsubscribe from events:", error);
    }
  }

  async disconnect() {
    await this.unsubscribeAll();
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
    if (this.publisher) {
      await this.publisher.disconnect();
    }
  }

  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }

    const busHealth = await this.eventBus.healthCheck();
    return {
      ...busHealth,
      subscriptions: this.subscriptions.size,
      subscribedEvents: Array.from(this.subscriptions.keys()),
    };
  }
}

let notificationEventSubscriber = null;

const getNotificationEventSubscriber = () => {
  if (!notificationEventSubscriber) {
    notificationEventSubscriber = new NotificationEventSubscriber();
  }
  return notificationEventSubscriber;
};

module.exports = {
  NotificationEventSubscriber,
  getNotificationEventSubscriber,
};
