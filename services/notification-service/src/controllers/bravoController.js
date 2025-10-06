const BravoService = require("../services/bravoService");
const Logger = require("@leed-ai/logger");

const logger = new Logger("bravo-controller");

class BravoController {
  constructor() {
    // Bind all methods to this instance to prevent undefined errors
    this.sendEmail = this.sendEmail.bind(this);
    this.sendBulkEmails = this.sendBulkEmails.bind(this);
    this.getNotificationStatus = this.getNotificationStatus.bind(this);
    this.resendNotification = this.resendNotification.bind(this);
    this.getAnalytics = this.getAnalytics.bind(this);
    this.getTemplates = this.getTemplates.bind(this);
    this.previewTemplate = this.previewTemplate.bind(this);
    this.healthCheck = this.healthCheck.bind(this);
  }

  async sendEmail(req, res, next) {
    try {
      const notificationData = req.body;

      logger.info("Bravo API: Email send request", {
        to: notificationData.to,
        template: notificationData.template,
        service: req.headers["x-service-name"] || "unknown",
      });

      const result = await BravoService.sendEmail(notificationData);

      res.status(201).json({
        success: true,
        message: "Email notification sent successfully",
        data: result,
      });
    } catch (error) {
      logger.error("Bravo API: Email send failed", {
        error: error.message,
        to: req.body.to,
      });
      next(error);
    }
  }

  async sendBulkEmails(req, res, next) {
    try {
      const { emails } = req.body;

      logger.info("Bravo API: Bulk email send request", {
        count: emails?.length || 0,
        service: req.headers["x-service-name"] || "unknown",
      });

      const result = await BravoService.sendBulkEmails(emails);

      res.status(201).json({
        success: true,
        message: "Bulk email notifications sent successfully",
        data: result,
      });
    } catch (error) {
      logger.error("Bravo API: Bulk email send failed", {
        error: error.message,
      });
      next(error);
    }
  }

  async getNotificationStatus(req, res, next) {
    try {
      const { notificationId } = req.params;

      logger.info("Bravo API: Get notification status", {
        notificationId,
      });

      const result = await BravoService.getNotificationStatus(notificationId);

      res.json({
        success: true,
        data: result.data,
      });
    } catch (error) {
      logger.error("Bravo API: Get notification status failed", {
        notificationId: req.params.notificationId,
        error: error.message,
      });
      next(error);
    }
  }

  async resendNotification(req, res, next) {
    try {
      const { notificationId } = req.params;

      logger.info("Bravo API: Resend notification request", {
        notificationId,
      });

      const result = await BravoService.resendNotification(notificationId);

      res.json({
        success: true,
        message: "Notification resent successfully",
        data: result,
      });
    } catch (error) {
      logger.error("Bravo API: Resend notification failed", {
        notificationId: req.params.notificationId,
        error: error.message,
      });
      next(error);
    }
  }

  async getAnalytics(req, res, next) {
    try {
      const { startDate, endDate, category, template, service } = req.query;

      logger.info("Bravo API: Get analytics request", {
        startDate,
        endDate,
        category,
        template,
        service,
      });

      const result = await BravoService.getAnalytics({
        startDate,
        endDate,
        category,
        template,
        service,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error("Bravo API: Get analytics failed", {
        error: error.message,
      });
      next(error);
    }
  }

  async getTemplates(req, res, next) {
    try {
      logger.info("Bravo API: Get templates request");

      const result = await BravoService.getTemplates();

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error("Bravo API: Get templates failed", {
        error: error.message,
      });
      next(error);
    }
  }

  async previewTemplate(req, res, next) {
    try {
      const { template, data } = req.body;

      logger.info("Bravo API: Preview template request", {
        template,
      });

      if (!template) {
        return res.status(400).json({
          success: false,
          error: {
            message: "Template name is required",
            code: "TEMPLATE_REQUIRED",
          },
        });
      }

      const TemplateService = require("../services/templateService");
      const rendered = await TemplateService.renderTemplate(
        template,
        data || {}
      );

      res.json({
        success: true,
        data: {
          template,
          rendered,
        },
      });
    } catch (error) {
      logger.error("Bravo API: Preview template failed", {
        template: req.body.template,
        error: error.message,
      });
      next(error);
    }
  }

  async healthCheck(req, res, next) {
    try {
      res.json({
        success: true,
        service: "bravo-notification-service",
        version: "1.0.0",
        timestamp: new Date().toISOString(),
        status: "healthy",
        features: {
          email: true,
          templates: true,
          bulk: true,
          analytics: true,
          scheduling: true,
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BravoController();
