const Logger = require("@leed-ai/logger");
const EmailService = require("./emailService");
const TemplateService = require("./templateService");
const Notification = require("../models/Notification");
const { ValidationError, NotFoundError } = require("@leed-ai/errors");

const logger = new Logger("bravo-service");

class BravoService {
  constructor() {
    this.emailService = EmailService;
    this.templateService = TemplateService;
  }

  async sendEmail(notificationData) {
    try {
      logger.info("Bravo: Processing email notification", {
        to: notificationData.to,
        template: notificationData.template,
        service: notificationData.metadata?.serviceName,
      });

      this.validateNotificationData(notificationData);

      const notification = new Notification({
        type: "email",
        template: notificationData.template,
        recipient: {
          email:
            typeof notificationData.to === "string"
              ? notificationData.to
              : notificationData.to.email,
          name:
            typeof notificationData.to === "object"
              ? notificationData.to.name
              : undefined,
          userId:
            typeof notificationData.to === "object"
              ? notificationData.to.userId
              : undefined,
        },
        subject: notificationData.subject,
        data: notificationData.data || {},
        priority: notificationData.priority || "normal",
        category: notificationData.category || "general",
        tags: notificationData.tags || [],
        metadata: {
          serviceName: notificationData.metadata?.serviceName || "unknown",
          ...notificationData.metadata,
        },
        scheduledAt: notificationData.scheduledAt,
        status: "pending",
        retryCount: 0,
        maxRetries: 3,
      });

      if (notificationData.template) {
        const rendered = await this.templateService.renderTemplate(
          notificationData.template,
          notificationData.data || {}
        );
        notification.subject = rendered.subject;
        notification.content = {
          html: rendered.html,
          text: rendered.text,
        };
      } else if (notificationData.data?.html || notificationData.data?.text) {
        notification.content = {
          html: notificationData.data.html,
          text: notificationData.data.text,
        };
      }

      await notification.save();

      if (
        notificationData.scheduledAt &&
        new Date(notificationData.scheduledAt) > new Date()
      ) {
        logger.info("Bravo: Email scheduled for later", {
          notificationId: notification._id,
          scheduledAt: notificationData.scheduledAt,
        });

        return {
          success: true,
          notificationId: notification._id,
          scheduled: true,
          scheduledAt: notificationData.scheduledAt,
        };
      }

      const result = await this.emailService.sendEmail({
        to: notification.recipient.email,
        subject: notification.subject,
        data: {
          html: notification.content.html,
          text: notification.content.text,
        },
        priority: notification.priority,
        category: notification.category,
        tags: notification.tags,
        metadata: notification.metadata,
        notificationId: notification._id,
      });

      notification.status = "sent";
      notification.sentAt = new Date();
      notification.messageId = result.messageId;
      await notification.save();

      logger.info("Bravo: Email sent successfully", {
        notificationId: notification._id,
        messageId: result.messageId,
        service: notificationData.metadata?.serviceName,
      });

      return {
        success: true,
        notificationId: notification._id,
        messageId: result.messageId,
        sent: true,
      };
    } catch (error) {
      logger.error("Bravo: Failed to send email", {
        error: error.message,
        to: notificationData.to,
        template: notificationData.template,
      });
      throw error;
    }
  }

  async sendBulkEmails(notifications) {
    try {
      logger.info("Bravo: Processing bulk email notifications", {
        count: notifications.length,
      });

      if (!Array.isArray(notifications) || notifications.length === 0) {
        throw new ValidationError("Notifications array is required");
      }

      if (notifications.length > 100) {
        throw new ValidationError("Maximum 100 emails allowed per batch");
      }

      const results = [];
      const batchId = `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      for (let i = 0; i < notifications.length; i++) {
        try {
          const notification = notifications[i];

          notification.metadata = {
            ...notification.metadata,
            batchId,
            batchIndex: i,
            batchSize: notifications.length,
          };

          const result = await this.sendEmail(notification);
          results.push({
            success: true,
            index: i,
            ...result,
          });
        } catch (error) {
          results.push({
            success: false,
            index: i,
            error: error.message,
            recipient:
              typeof notifications[i].to === "string"
                ? notifications[i].to
                : notifications[i].to?.email,
          });
        }
      }

      const successCount = results.filter((r) => r.success).length;
      const failureCount = results.length - successCount;

      logger.info("Bravo: Bulk email batch completed", {
        batchId,
        total: results.length,
        success: successCount,
        failed: failureCount,
      });

      return {
        success: true,
        batchId,
        results: {
          total: results.length,
          success: successCount,
          failed: failureCount,
          details: results,
        },
      };
    } catch (error) {
      logger.error("Bravo: Failed to send bulk emails", {
        error: error.message,
      });
      throw error;
    }
  }

  async getNotificationStatus(notificationId) {
    try {
      const notification = await Notification.findById(notificationId);

      if (!notification) {
        throw new NotFoundError("Notification not found");
      }

      return {
        success: true,
        data: {
          notification: {
            id: notification._id,
            type: notification.type,
            status: notification.status,
            recipient: notification.recipient,
            subject: notification.subject,
            template: notification.template,
            priority: notification.priority,
            category: notification.category,
            tags: notification.tags,
            createdAt: notification.createdAt,
            sentAt: notification.sentAt,
            deliveredAt: notification.deliveredAt,
            failedAt: notification.failedAt,
            retryCount: notification.retryCount,
            messageId: notification.messageId,
            metadata: notification.metadata,
          },
        },
      };
    } catch (error) {
      logger.error("Bravo: Failed to get notification status", {
        notificationId,
        error: error.message,
      });
      throw error;
    }
  }

  async resendNotification(notificationId) {
    try {
      const notification = await Notification.findById(notificationId);

      if (!notification) {
        throw new NotFoundError("Notification not found");
      }

      if (notification.retryCount >= notification.maxRetries) {
        throw new ValidationError("Maximum retry attempts exceeded");
      }

      logger.info("Bravo: Resending notification", {
        notificationId,
        retryCount: notification.retryCount + 1,
      });

      notification.retryCount += 1;
      notification.status = "pending";
      await notification.save();

      const result = await this.emailService.sendEmail({
        to: notification.recipient.email,
        subject: notification.subject,
        data: {
          html: notification.content.html,
          text: notification.content.text,
        },
        priority: notification.priority,
        category: notification.category,
        tags: notification.tags,
        metadata: notification.metadata,
        notificationId: notification._id,
      });

      notification.status = "sent";
      notification.sentAt = new Date();
      notification.messageId = result.messageId;
      await notification.save();

      return {
        success: true,
        message: "Notification resent successfully",
        data: {
          notificationId: notification._id,
          messageId: result.messageId,
          retryCount: notification.retryCount,
        },
      };
    } catch (error) {
      logger.error("Bravo: Failed to resend notification", {
        notificationId,
        error: error.message,
      });
      throw error;
    }
  }

  async getAnalytics(filters = {}) {
    try {
      const { startDate, endDate, category, template, service } = filters;

      const matchStage = {};

      if (startDate) {
        matchStage.createdAt = {
          ...matchStage.createdAt,
          $gte: new Date(startDate),
        };
      }

      if (endDate) {
        matchStage.createdAt = {
          ...matchStage.createdAt,
          $lte: new Date(endDate),
        };
      }

      if (category) {
        matchStage.category = category;
      }

      if (template) {
        matchStage.template = template;
      }

      if (service) {
        matchStage["metadata.serviceName"] = service;
      }

      const stats = await Notification.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            sent: { $sum: { $cond: [{ $eq: ["$status", "sent"] }, 1, 0] } },
            delivered: {
              $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
            },
            failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
            pending: {
              $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
            },
          },
        },
      ]);

      const categoryStats = await Notification.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
            sent: { $sum: { $cond: [{ $eq: ["$status", "sent"] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          },
        },
        { $sort: { count: -1 } },
      ]);

      const serviceStats = await Notification.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$metadata.serviceName",
            count: { $sum: 1 },
            sent: { $sum: { $cond: [{ $eq: ["$status", "sent"] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          },
        },
        { $sort: { count: -1 } },
      ]);

      return {
        success: true,
        data: {
          overview: stats[0] || {
            total: 0,
            sent: 0,
            delivered: 0,
            failed: 0,
            pending: 0,
          },
          byCategory: categoryStats,
          byService: serviceStats,
        },
      };
    } catch (error) {
      logger.error("Bravo: Failed to get analytics", {
        error: error.message,
      });
      throw error;
    }
  }

  async getTemplates() {
    try {
      const templates = [
        {
          name: "welcome",
          category: "user",
          description: "Welcome email for new users",
          variables: ["fullName", "name"],
        },
        {
          name: "verify-email",
          category: "user",
          description: "Email verification",
          variables: ["fullName", "name", "verificationLink"],
        },
        {
          name: "password-reset",
          category: "user",
          description: "Password reset email",
          variables: ["fullName", "name", "resetLink", "resetToken"],
        },
        {
          name: "user-invitation",
          category: "user",
          description: "User invitation to organization",
          variables: [
            "fullName",
            "name",
            "organizationName",
            "invitationLink",
            "inviterName",
          ],
        },
        {
          name: "project-invitation",
          category: "project",
          description: "Project invitation",
          variables: [
            "fullName",
            "name",
            "projectName",
            "invitationLink",
            "inviterName",
          ],
        },
        {
          name: "project-analysis-completed",
          category: "project",
          description: "Project analysis completed notification",
          variables: [
            "fullName",
            "name",
            "projectName",
            "score",
            "completedAt",
          ],
        },
        {
          name: "project-analysis-failed",
          category: "project",
          description: "Project analysis failed notification",
          variables: ["fullName", "name", "projectName", "error", "failedAt"],
        },
        {
          name: "document-uploaded",
          category: "document",
          description: "Document upload confirmation",
          variables: ["fullName", "name", "documentName", "uploadedAt"],
        },
        {
          name: "document-validation-failed",
          category: "document",
          description: "Document validation failed",
          variables: ["fullName", "name", "documentName", "errors", "failedAt"],
        },
      ];

      return {
        success: true,
        data: {
          templates,
        },
      };
    } catch (error) {
      logger.error("Bravo: Failed to get templates", {
        error: error.message,
      });
      throw error;
    }
  }

  validateNotificationData(data) {
    const requiredFields = ["to"];
    const missingFields = requiredFields.filter((field) => !data[field]);

    if (missingFields.length > 0) {
      throw new ValidationError(
        `Missing required fields: ${missingFields.join(", ")}`
      );
    }

    if (!data.template && !data.subject && !data.data?.html) {
      throw new ValidationError(
        "Either template, subject, or HTML content is required"
      );
    }

    const email = typeof data.to === "string" ? data.to : data.to.email;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ValidationError("Invalid email format");
    }

    const validPriorities = ["low", "normal", "high", "urgent"];
    if (data.priority && !validPriorities.includes(data.priority)) {
      throw new ValidationError(
        `Invalid priority. Must be one of: ${validPriorities.join(", ")}`
      );
    }
  }
}

module.exports = new BravoService();
