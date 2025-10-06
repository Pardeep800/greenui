const Notification = require("../models/Notification");
const EmailService = require("../services/emailService");
const TemplateService = require("../services/templateService");
const Logger = require("@leed-ai/logger");
const { ValidationError, NotFoundError } = require("@leed-ai/errors");

const logger = new Logger("notification-service");

class NotificationController {
  async sendEmail(req, res, next) {
    try {
      const {
        to,
        template,
        data = {},
        subject,
        priority = "normal",
        category,
        tags = [],
        scheduledAt,
      } = req.body;

      if (!to) {
        throw new ValidationError("Recipient email is required");
      }

      if (!template && !subject) {
        throw new ValidationError("Either template or subject is required");
      }

      const result = await EmailService.sendEmail({
        to,
        template,
        data,
        subject,
        priority,
        category,
        tags,
        scheduledAt,
        metadata: {
          sentBy: req.user?.email || "system",
          service: req.headers["x-service-name"] || "unknown",
        },
      });

      res.status(201).json({
        success: true,
        message: "Email sent successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async sendDocumentEmail(req, res, next) {
    try {
      const {
        to,
        cc,
        subject,
        documentUrls,
        message,
        priority = "normal",
        category,
        tags = [],
        scheduledAt,
      } = req.body;

      const result = await EmailService.sendEmail({
        to,
        cc,
        template: "document-links",
        data: { documentUrls, message, now: new Date() },
        subject,
        priority,
        category,
        tags,
        scheduledAt,
        metadata: {
          sentBy: req.user?.email || "system",
          service: req.headers["x-service-name"] || "unknown",
          documentUrls,
        },
      });

      res.status(201).json({
        success: true,
        message: "Document email sent successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async sendBulkEmails(req, res, next) {
    try {
      const { emails } = req.body;

      if (!Array.isArray(emails) || emails.length === 0) {
        throw new ValidationError("Emails array is required");
      }

      if (emails.length > 100) {
        throw new ValidationError("Maximum 100 emails allowed per batch");
      }

      const results = await EmailService.sendBulkEmails(emails);

      const successCount = results.filter((r) => r.success).length;
      const failureCount = results.length - successCount;

      res.json({
        success: true,
        message: `Bulk email operation completed: ${successCount} sent, ${failureCount} failed`,
        data: {
          results,
          summary: {
            total: results.length,
            success: successCount,
            failed: failureCount,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getNotifications(req, res, next) {
    try {
      const {
        page = 1,
        limit = 10,
        status,
        type,
        template,
        recipient,
        startDate,
        endDate,
      } = req.query;

      const filter = {};

      if (status) filter.status = status;
      if (type) filter.type = type;
      if (template) filter.template = new RegExp(template, "i");
      if (recipient) filter["recipient.email"] = new RegExp(recipient, "i");

      if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) filter.createdAt.$gte = new Date(startDate);
        if (endDate) filter.createdAt.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { createdAt: -1 },
      };

      const notifications = await Notification.paginate(filter, options);

      res.json({
        success: true,
        data: notifications,
      });
    } catch (error) {
      next(error);
    }
  }

  async getNotificationById(req, res, next) {
    try {
      const { notificationId } = req.params;

      const notification = await Notification.findById(notificationId);

      if (!notification) {
        throw new NotFoundError("Notification");
      }

      res.json({
        success: true,
        data: { notification },
      });
    } catch (error) {
      next(error);
    }
  }

  async resendNotification(req, res, next) {
    try {
      const { notificationId } = req.params;

      const result = await EmailService.resendFailedNotification(
        notificationId
      );

      res.json({
        success: true,
        message: "Notification resent successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getStats(req, res, next) {
    try {
      const { startDate, endDate } = req.query;

      const matchStage = {};
      if (startDate || endDate) {
        matchStage.createdAt = {};
        if (startDate) matchStage.createdAt.$gte = new Date(startDate);
        if (endDate) matchStage.createdAt.$lte = new Date(endDate);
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

      const typeStats = await Notification.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$type",
            count: { $sum: 1 },
          },
        },
      ]);

      const templateStats = await Notification.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: "$template",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]);

      res.json({
        success: true,
        data: {
          overview: stats[0] || {
            total: 0,
            sent: 0,
            delivered: 0,
            failed: 0,
            pending: 0,
          },
          byType: typeStats,
          topTemplates: templateStats,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getTemplates(req, res, next) {
    try {
      const { category } = req.query;
      const templates = await TemplateService.getTemplates(category);

      res.json({
        success: true,
        data: { templates },
      });
    } catch (error) {
      next(error);
    }
  }

  async createTemplate(req, res, next) {
    try {
      const template = await TemplateService.createTemplate(req.body);

      res.status(201).json({
        success: true,
        message: "Template created successfully",
        data: { template },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateTemplate(req, res, next) {
    try {
      const { templateName } = req.params;
      const template = await TemplateService.updateTemplate(
        templateName,
        req.body
      );

      res.json({
        success: true,
        message: "Template updated successfully",
        data: { template },
      });
    } catch (error) {
      next(error);
    }
  }

  async previewTemplate(req, res, next) {
    try {
      const { templateName } = req.params;
      const { data = {} } = req.body;

      const rendered = await TemplateService.renderTemplate(templateName, data);

      res.json({
        success: true,
        data: { rendered },
      });
    } catch (error) {
      next(error);
    }
  }

  async testInvitationEmail(req, res, next) {
    try {
      const { email, templateType = "user" } = req.body;

      if (!email) {
        throw new ValidationError("Recipient email is required");
      }

      let templateName, templateData;

      if (templateType === "user") {
        templateName = "user-invitation";
        templateData = {
          fullName: email.split('@')[0],
          inviterName: "Test Admin",
          organizationName: "Test Organization",
          role: "member",
          invitationToken: "test-token-123",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          invitationLink: `${process.env.FRONTEND_URL || "http://localhost:4000"}/accept-invitation?token=test-token-123&email=${email}`,
        };
      } else if (templateType === "project") {
        templateName = "project-invitation";
        templateData = {
          fullName: email.split('@')[0],
          projectName: "Test Project",
          projectType: "LEED Certification",
          projectDescription: "This is a test project for demonstration purposes",
          invitedBy: "Test Admin",
          role: "member",
          invitationUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/projects/test-project`,
          supportEmail: "support@leed-ai.com",
          platformName: "GREEN AI Platform",
        };
      } else {
        throw new ValidationError("Invalid template type. Use 'user' or 'project'");
      }

      const result = await EmailService.sendEmail({
        to: email,
        template: templateName,
        data: templateData,
        subject: templateType === "user"
          ? `You're invited to join ${templateData.organizationName} on GREEN AI`
          : `You're invited to join ${templateData.projectName} on GREEN AI`,
        priority: "high",
        category: templateType === "user" ? "auth" : "project_invitation",
        tags: ["test", "invitation", templateType],
        metadata: {
          test: true,
          templateType,
          sentAt: new Date().toISOString(),
        },
      });

      res.json({
        success: true,
        message: `Test ${templateType} invitation email sent successfully`,
        data: {
          template: templateName,
          templateData,
          result,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new NotificationController();
