const nodemailer = require("nodemailer");
const Notification = require("../models/Notification");
const TemplateService = require("./templateService");
const Logger = require("@leed-ai/logger");
const { ValidationError } = require("@leed-ai/errors");
const { getNotificationEventPublisher } = require("../events/eventPublisher");
const { AcsEmailService } = require("./acsEmailService");

const logger = new Logger("email-service");

class EmailService {
  constructor() {
    this.primaryTransporter = null;
    this.fallbackTransporter = null;
    this.acsService = null;
    this.smtpTransporters = [];
    this.defaultFrom = process.env.FROM_EMAIL || "no-reply@greenai.com";
    this.defaultFromName = process.env.FROM_NAME || "GREEN AI Platform";
    this.isPrimaryConfigured = false;
    this.isFallbackConfigured = false;
    this.primaryProvider = null;
    this.emailProviderPriority =
      process.env.EMAIL_PROVIDER_PRIORITY || "acs,google,mailgun";
    this.eventPublisher = null;
    // ACS configuration from environment
    this.acsConnectionString = process.env.ACS_CONNECTION_STRING || null;
    this.acsSenderEmail =
      process.env.ACS_SENDER_EMAIL || "no-reply@greenai.com";
    this.initializeTransporters();
    this.initializeEventPublisher();

    this.sendEmail = this.sendEmail.bind(this);
    this.initializeTransporters = this.initializeTransporters.bind(this);
  }

  async initializeEventPublisher() {
    try {
      this.eventPublisher = getNotificationEventPublisher();
      await this.eventPublisher.initialize();
    } catch (error) {
      logger.warn(
        "Failed to initialize event publisher in email service:",
        error
      );
    }
  }

  initializeTransporters() {
    const providers = this.emailProviderPriority
      .split(",")
      .map((p) => p.trim().toLowerCase());

    // reset state
    this.primaryTransporter = null;
    this.fallbackTransporter = null;
    this.smtpTransporters = [];
    this.acsService = null;
    this.isPrimaryConfigured = false;
    this.isFallbackConfigured = false;
    this.primaryProvider = null;

    console.log(
      "🔧 Initializing email transporters with providers:",
      providers
    );

    for (let i = 0; i < providers.length; i++) {
      const provider = providers[i];

      if (provider === "acs") {
        if (this.acsConnectionString && this.acsSenderEmail) {
          try {
            this.acsService = new AcsEmailService({
              connectionString: this.acsConnectionString,
              senderEmail: this.acsSenderEmail,
            });
            this.isPrimaryConfigured = true;
            this.primaryProvider = this.primaryProvider || "acs";
            logger.info("ACS Email service initialized successfully");
          } catch (e) {
            logger.warn("Failed to initialize ACS Email service:", {
              message: e?.message,
            });
          }
        } else {
          console.warn(
            "ACS_CONNECTION_STRING or ACS_SENDER_EMAIL not set, skipping ACS provider"
          );
        }
        continue;
      }

      const transporter = this.buildSmtpTransporter(provider);
      if (transporter) {
        this.smtpTransporters.push({ name: provider, transporter });
      }
    }

    if (!this.primaryProvider) {
      if (this.smtpTransporters.length > 0) {
        this.primaryTransporter = this.smtpTransporters[0].transporter;
        this.isPrimaryConfigured = true;
        this.primaryProvider = this.smtpTransporters[0].name;
      }
    } else if (this.primaryProvider === "acs") {
      if (this.smtpTransporters.length > 0) {
        this.fallbackTransporter = this.smtpTransporters[0].transporter;
        this.isFallbackConfigured = true;
      }
    }

    if (this.smtpTransporters.length > 1) {
      if (!this.fallbackTransporter) {
        this.fallbackTransporter = this.smtpTransporters[1].transporter;
      }
      this.isFallbackConfigured = true;
    }

    console.log("📧 Email service configuration:", {
      primaryConfigured: this.isPrimaryConfigured,
      fallbackConfigured: this.isFallbackConfigured,
      primaryProvider: this.primaryProvider,
      providerPriority: this.emailProviderPriority,
      smtpChain: this.smtpTransporters.map((t) => t.name),
    });

    if (!this.isPrimaryConfigured && !this.isFallbackConfigured) {
      logger.warn("⚠️ No email providers configured successfully");
    }
  }

  // Build a nodemailer SMTP transporter for the given provider
  buildSmtpTransporter(provider) {
    try {
      if (provider === "google") {
        const required = [
          "GOOGLE_SMTP_HOST",
          "GOOGLE_SMTP_USER",
          "GOOGLE_SMTP_PASS",
        ];
        const missing = required.filter((v) => !process.env[v]);
        if (missing.length) {
          logger.warn(
            `Missing Google SMTP configuration: ${missing.join(", ")}`
          );
          return null;
        }
        const transporter = nodemailer.createTransport({
          host: process.env.GOOGLE_SMTP_HOST || "smtp.gmail.com",
          port: parseInt(process.env.GOOGLE_SMTP_PORT) || 587,
          secure: process.env.GOOGLE_SMTP_SECURE === "true" || false,
          auth: {
            user: process.env.GOOGLE_SMTP_USER,
            pass: process.env.GOOGLE_SMTP_PASS,
          },
          tls: {
            rejectUnauthorized: false,
            minVersion: "TLSv1.2",
            maxVersion: "TLSv1.3",
            ciphers:
              "HIGH:!aNULL:!eNULL:!EXPORT:!DES:!RC4:!MD5:!PSK:!SRP:!CAMELLIA",
          },
          connectionTimeout: 60000,
          greetingTimeout: 30000,
          socketTimeout: 60000,
          debug: process.env.NODE_ENV === "development",
        });
        logger.info("Google SMTP transporter initialized for chain");
        return transporter;
      }

      if (provider === "mailgun") {
        const required = [
          "MAILGUN_SMTP_HOST",
          "MAILGUN_SMTP_USER",
          "MAILGUN_SMTP_PASS",
        ];
        const missing = required.filter((v) => !process.env[v]);
        if (missing.length) {
          logger.warn(
            `Missing Mailgun SMTP configuration: ${missing.join(", ")}`
          );
          return null;
        }
        const transporter = nodemailer.createTransport({
          host: process.env.MAILGUN_SMTP_HOST || "smtp.mailgun.org",
          port: parseInt(process.env.MAILGUN_SMTP_PORT) || 587,
          secure: (parseInt(process.env.MAILGUN_SMTP_PORT) || 587) === 465,
          auth: {
            user: process.env.MAILGUN_SMTP_USER,
            pass: process.env.MAILGUN_SMTP_PASS,
          },
          tls: {
            rejectUnauthorized: false,
            minVersion: "TLSv1.2",
            maxVersion: "TLSv1.3",
            ciphers:
              "HIGH:!aNULL:!eNULL:!EXPORT:!DES:!RC4:!MD5:!PSK:!SRP:!CAMELLIA",
          },
          connectionTimeout: 60000,
          greetingTimeout: 30000,
          socketTimeout: 60000,
          debug: process.env.NODE_ENV === "development",
        });
        logger.info("Mailgun SMTP transporter initialized for chain");
        return transporter;
      }

      if (provider === "brevo") {
        const required = [
          "BREVO_SMTP_HOST",
          "BREVO_SMTP_USER",
          "BREVO_SMTP_PASS",
        ];
        const missing = required.filter((v) => !process.env[v]);
        if (missing.length) {
          logger.warn(
            `Missing Brevo SMTP configuration: ${missing.join(", ")}`
          );
          return null;
        }
        const transporter = nodemailer.createTransport({
          host: process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com",
          port: parseInt(process.env.BREVO_SMTP_PORT) || 587,
          secure: (parseInt(process.env.BREVO_SMTP_PORT) || 587) === 465,
          auth: {
            user: process.env.BREVO_SMTP_USER,
            pass: process.env.BREVO_SMTP_PASS,
          },
          tls: {
            rejectUnauthorized: false,
            minVersion: "TLSv1.2",
            maxVersion: "TLSv1.3",
            ciphers:
              "HIGH:!aNULL:!eNULL:!EXPORT:!DES:!RC4:!MD5:!PSK:!SRP:!CAMELLIA",
          },
          connectionTimeout: 60000,
          greetingTimeout: 30000,
          socketTimeout: 60000,
          debug: process.env.NODE_ENV === "development",
        });
        logger.info("Brevo SMTP transporter initialized for chain");
        return transporter;
      }

      logger.warn(`Unknown SMTP provider in chain: ${provider}`);
      return null;
    } catch (error) {
      logger.error(
        `Failed to initialize SMTP transporter for ${provider}:`,
        error
      );
      return null;
    }
  }

  // removed: initializeBrevoTransporter insake of buildSmtpTransporter

  // removed: initializeGoogleTransporter insake of buildSmtpTransporter

  // removed: initializeMailgunTransporter insake of buildSmtpTransporter

  /**
   * Send a single email with support for attachments
   * @param {Object} options - Email options
   * @param {string|Object} options.to - Recipient email or recipient object
   * @param {string} [options.cc] - CC recipients
   * @param {string} [options.template] - Email template name
   * @param {Object} [options.data={}] - Template data
   * @param {string} [options.subject] - Email subject
   * @param {string} [options.priority='normal'] - Email priority
   * @param {string} [options.category] - Email category
   * @param {Array} [options.tags=[]] - Email tags
   * @param {Date|string} [options.scheduledAt] - Scheduled send time
   * @param {Object} [options.metadata={}] - Additional metadata
   * @param {string} [options.from] - Sender email
   * @param {Array} [options.attachments=[]] - Array of attachment objects
   * @param {string} options.attachments[].filename - Attachment filename
   * @param {string|Buffer} options.attachments[].content - Attachment content
   * @param {string} [options.attachments[].contentType] - Attachment MIME type
   * @param {string} [options.attachments[].path] - Path to attachment file
   * @param {string} [options.attachments[].cid] - Content ID for inline images
   * @returns {Promise<Object>} Email sending result
   */
  async sendEmail(options = {}) {
    try {
      const {
        to,
        cc,
        template,
        data = {},
        subject,
        priority = "normal",
        category,
        tags = [],
        scheduledAt,
        metadata = {},
        from,
        attachments = [],
      } = options;

      logger.info("📧 Starting email send process", {
        recipient: typeof to === "string" ? to : to?.email,
        template,
        hasAttachments: attachments.length > 0,
        attachmentCount: attachments.length,
        scheduledAt: !!scheduledAt,
      });

      const recipient = typeof to === "string" ? { email: to } : to;
      if (!recipient.email) {
        throw new ValidationError("Recipient email is required");
      }

      // Validate attachments if provided
      if (attachments && attachments.length > 0) {
        logger.info("📎 Processing attachments", {
          count: attachments.length,
          filenames: attachments.map((att) => att.filename || "unnamed"),
        });

        // Validate attachment structure
        for (let i = 0; i < attachments.length; i++) {
          const attachment = attachments[i];
          if (!attachment.filename && !attachment.path) {
            logger.warn(`Attachment at index ${i} missing filename or path`, {
              attachment,
            });
          }
          if (!attachment.content && !attachment.path) {
            logger.warn(`Attachment at index ${i} missing content or path`, {
              attachment,
            });
          }
        }
      }

      const notification = new Notification({
        type: "email",
        template: template || "default",
        recipient: {
          email: recipient.email,
          name: recipient.name || "",
          userId: recipient.userId,
        },
        subject: subject || "Notification",
        content: {
          html: "",
          text: "",
        },
        data,
        priority,
        category,
        tags,
        metadata: {
          ...metadata,
          hasAttachments: attachments.length > 0,
          attachmentCount: attachments.length,
          attachmentFilenames: attachments.map(
            (att) => att.filename || "unnamed"
          ),
        },
        status: "pending",
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      });
      await notification.save();
      logger.info("📝 Notification record created", {
        notificationId: notification._id,
      });

      if (scheduledAt && new Date(scheduledAt) > new Date()) {
        logger.info("📅 Email scheduled for later", {
          notificationId: notification._id,
          scheduledAt,
          hasAttachments: attachments.length > 0,
        });
        return {
          success: true,
          notificationId: notification._id,
          scheduled: true,
          scheduledAt,
          hasAttachments: attachments.length > 0,
          attachmentCount: attachments.length,
        };
      }

      if (!this.isPrimaryConfigured && !this.isFallbackConfigured) {
        logger.warn(
          "❌ No email service configured - marking notification as failed",
          {
            notificationId: notification._id,
            recipient: recipient.email,
            hasAttachments: attachments.length > 0,
          }
        );

        await notification.markAsFailed("No email service configured");

        return {
          success: false,
          notificationId: notification._id,
          error: "No email service configured",
          recipient: recipient.email,
          hasAttachments: attachments.length > 0,
        };
      }

      let htmlContent, textContent, finalSubject;
      if (template) {
        try {
          const templateResult = await TemplateService.renderTemplate(
            template,
            data
          );
          htmlContent = templateResult.html;
          textContent = templateResult.text;
          finalSubject = templateResult.subject || subject || "Notification";
          logger.info("✅ Template rendered successfully", {
            template,
            subject: finalSubject,
          });
        } catch (templateError) {
          logger.error(
            `❌ Template '${template}' failed to render`,
            { error: templateError.message }
          );
          throw new Error(`Template '${template}' failed to render: ${templateError.message}`);
        }
      } else {
        htmlContent = data.html || "";
        textContent = data.text || "";
        finalSubject = subject;
        logger.info("📝 Using custom content (no template)");

        if (!htmlContent && !textContent) {
          throw new Error("No template specified and no custom content provided");
        }
      }
      notification.content.html = htmlContent;
      notification.content.text = textContent;
      notification.subject = finalSubject;
      await notification.save();
      // --- Provider chain send: ACS first, then SMTP chain ---
      if (this.primaryProvider === "acs" && this.acsService) {
        try {
          // Map attachments for ACS when possible
          let acsAttachments = [];
          let acsAttachmentFilePaths = [];
          if (attachments && attachments.length > 0) {
            for (const att of attachments) {
              if (att && att.content && att.filename) {
                try {
                  const base64 = Buffer.isBuffer(att.content)
                    ? att.content.toString("base64")
                    : Buffer.from(String(att.content), "utf8").toString(
                      "base64"
                    );
                  acsAttachments.push({
                    name: att.filename,
                    contentType: att.contentType || "application/octet-stream",
                    contentBase64: base64,
                  });
                } catch (_) { }
              } else if (att && att.path) {
                acsAttachmentFilePaths.push(att.path);
              }
            }
          }

          const acsResult = await this.acsService.send({
            to: [
              { address: recipient.email, displayName: recipient.name || "" },
            ],
            subject: finalSubject,
            text: textContent,
            html: htmlContent,
            attachments: acsAttachments.length ? acsAttachments : undefined,
            attachmentFilePaths: acsAttachmentFilePaths.length
              ? acsAttachmentFilePaths
              : undefined,
          });

          if (acsResult && acsResult.success) {
            const messageId = acsResult.operationId || undefined;
            notification.sender = {
              provider: "acs",
              usedFallback: false,
              service: "notification-service",
            };
            await notification.markAsSent(messageId || "acs-operation");
            logger.info("✅ Email sent successfully with ACS", {
              notificationId: notification._id,
              recipient: recipient.email,
              template: template,
              provider: "acs",
              messageId: messageId || null,
            });
            return {
              success: true,
              notificationId: notification._id,
              messageId: messageId,
              recipient: recipient.email,
              provider: "acs",
              usedFallback: false,
            };
          }
          // otherwise fall through to SMTP chain
          logger.warn(
            "⚠️ ACS send did not succeed, falling back to SMTP providers",
            { error: acsResult?.error }
          );
        } catch (error) {
          logger.warn("⚠️ ACS send failed, falling back to SMTP providers", {
            error: error.message,
          });
          // continue to SMTP chain
        }
      }
      if (attachments.length > 0) {
        logger.info("📎 Preparing email with attachments", {
          count: attachments.length,
          totalSize: this.calculateAttachmentsSize(attachments),
        });
      }

      const result = await this.sendWithTransporterChain(
        {
          from: `${this.defaultFromName} <${from || this.defaultFrom}>`,
          to: recipient.email,
          cc,
          subject: finalSubject,
          html: htmlContent,
          text: textContent,
          attachments: attachments.length > 0 ? attachments : undefined,
        },
        notification,
        recipient,
        template
      );

      // Add attachment info to result
      if (attachments.length > 0) {
        result.hasAttachments = true;
        result.attachmentCount = attachments.length;
        result.attachmentFilenames = attachments.map(
          (att) => att.filename || "unnamed"
        );
      }

      return result;
    } catch (error) {
      logger.error("❌ Failed to send email:", error);
      throw error;
    }
  }

  // Try SMTP providers in the configured chain order
  async sendWithTransporterChain(emailData, notification, recipient, template) {
    let lastError = null;
    for (let i = 0; i < this.smtpTransporters.length; i++) {
      const { name, transporter } = this.smtpTransporters[i];
      try {
        logger.info("🔄 Attempting email send with SMTP provider", {
          provider: name,
          notificationId: notification._id,
          recipient: recipient.email,
        });
        const result = await transporter.sendMail(emailData);

        notification.sender = {
          ...notification.sender,
          provider: name,
          usedFallback: i > 0,
          service: "notification-service",
        };
        await notification.markAsSent(result.messageId);

        if (i > 0 && this.eventPublisher) {
          try {
            await this.eventPublisher.publishEmailProviderFallback({
              notificationId: notification._id,
              recipientId: recipient.userId,
              email: recipient.email,
              primaryProvider: this.smtpTransporters[0]?.name,
              fallbackProvider: name,
              primaryError: lastError?.message,
              messageId: result.messageId,
              correlationId: notification.metadata?.correlationId,
            });
          } catch (eventError) {
            logger.warn("Failed to publish fallback event:", eventError);
          }
        }

        logger.info("✅ Email sent successfully via SMTP chain", {
          provider: name,
          notificationId: notification._id,
          recipient: recipient.email,
          template: template,
          messageId: result.messageId,
        });
        return {
          success: true,
          notificationId: notification._id,
          messageId: result.messageId,
          recipient: recipient.email,
          provider: name,
          usedFallback: i > 0,
          primaryError: lastError?.message,
        };
      } catch (error) {
        lastError = error;
        logger.warn("SMTP provider failed, trying next if available", {
          provider: name,
          error: error.message,
          notificationId: notification._id,
          recipient: recipient.email,
        });
      }
    }

    const errorMessage = `All SMTP providers failed${lastError ? ` - ${lastError.message}` : ""}`;
    await notification.markAsFailed(errorMessage);
    logger.error("❌ Email sending failed via all configured SMTP providers", {
      notificationId: notification._id,
      recipient: recipient.email,
      error: errorMessage,
    });
    return {
      success: false,
      notificationId: notification._id,
      error: errorMessage,
      recipient: recipient.email,
    };
  }

  /**
   * Calculate the total size of attachments for logging purposes
   * @param {Array} attachments - Array of attachment objects
   * @returns {string} Formatted size string
   */
  calculateAttachmentsSize(attachments) {
    if (!attachments || attachments.length === 0) return "0 B";

    let totalSize = 0;

    for (const attachment of attachments) {
      if (attachment.content) {
        if (Buffer.isBuffer(attachment.content)) {
          totalSize += attachment.content.length;
        } else if (typeof attachment.content === "string") {
          totalSize += Buffer.byteLength(attachment.content, "utf8");
        }
      }
      // Note: For file paths, we can't determine size without file system access
      // This is a limitation for logging purposes only
    }

    // Convert to human readable format
    const units = ["B", "KB", "MB", "GB"];
    let size = totalSize;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }

  /**
   * Send multiple emails in bulk with support for attachments
   * @param {Array} emails - Array of email options objects
   * @param {Object} emails[].to - Recipient email or recipient object
   * @param {string} [emails[].cc] - CC recipients
   * @param {string} [emails[].template] - Email template name
   * @param {Object} [emails[].data={}] - Template data
   * @param {string} [emails[].subject] - Email subject
   * @param {string} [emails[].priority='normal'] - Email priority
   * @param {string} [emails[].category] - Email category
   * @param {Array} [emails[].tags=[]] - Email tags
   * @param {Date|string} [emails[].scheduledAt] - Scheduled send time
   * @param {Object} [emails[].metadata={}] - Additional metadata
   * @param {string} [emails[].from] - Sender email
   * @param {Array} [emails[].attachments=[]] - Array of attachment objects
   * @param {string} emails[].attachments[].filename - Attachment filename
   * @param {string|Buffer} emails[].attachments[].content - Attachment content
   * @param {string} [emails[].attachments[].contentType] - Attachment MIME type
   * @param {string} [emails[].attachments[].path] - Path to attachment file
   * @param {string} [emails[].attachments[].cid] - Content ID for inline images
   * @returns {Promise<Object>} Bulk email sending results
   */
  async sendBulkEmails(emails) {
    if (!Array.isArray(emails) || emails.length === 0) {
      logger.warn(
        "⚠️ sendBulkEmails called with invalid or empty emails array",
        { emails }
      );
      throw new ValidationError(
        "Emails array is required and must not be empty"
      );
    }

    logger.info("📧 Starting bulk email send process", {
      totalEmails: emails.length,
      emailsWithAttachments: emails.filter(
        (email) => email.attachments && email.attachments.length > 0
      ).length,
      totalAttachments: emails.reduce(
        (total, email) => total + (email.attachments?.length || 0),
        0
      ),
    });

    const results = [];
    const startTime = Date.now();
    let successCount = 0;
    let failureCount = 0;
    let totalAttachmentsProcessed = 0;

    for (let i = 0; i < emails.length; i++) {
      const emailData = emails[i];
      const emailIndex = i + 1;

      try {
        logger.info(`📧 Processing email ${emailIndex}/${emails.length}`, {
          recipient:
            typeof emailData.to === "string"
              ? emailData.to
              : emailData.to?.email,
          hasAttachments:
            emailData.attachments && emailData.attachments.length > 0,
          attachmentCount: emailData.attachments?.length || 0,
        });

        const result = await this.sendEmail(emailData);
        results.push(result);

        if (result.success) {
          successCount++;
          if (result.hasAttachments) {
            totalAttachmentsProcessed += result.attachmentCount;
          }
        } else {
          failureCount++;
        }

        logger.info(`✅ Email ${emailIndex}/${emails.length} processed`, {
          success: result.success,
          hasAttachments: result.hasAttachments,
          attachmentCount: result.attachmentCount,
        });
      } catch (error) {
        logger.error(
          `❌ Failed to send email ${emailIndex}/${emails.length}:`,
          {
            error: error.message,
            recipient:
              typeof emailData.to === "string"
                ? emailData.to
                : emailData.to?.email,
            hasAttachments:
              emailData.attachments && emailData.attachments.length > 0,
          }
        );

        results.push({
          success: false,
          error: error.message,
          recipient:
            typeof emailData.to === "string"
              ? emailData.to
              : emailData.to?.email,
          emailIndex,
          hasAttachments:
            emailData.attachments && emailData.attachments.length > 0,
          attachmentCount: emailData.attachments?.length || 0,
        });
        failureCount++;
      }
    }

    const endTime = Date.now();
    const processingTime = endTime - startTime;

    const summary = {
      success: true,
      results,
      total: emails.length,
      sent: successCount,
      failed: failureCount,
      processingTimeMs: processingTime,
      averageTimePerEmail: processingTime / emails.length,
      totalAttachmentsProcessed,
      emailsWithAttachments: emails.filter(
        (email) => email.attachments && email.attachments.length > 0
      ).length,
    };

    logger.info("📊 Bulk email operation completed", {
      total: summary.total,
      sent: summary.sent,
      failed: summary.failed,
      processingTimeMs: summary.processingTimeMs,
      totalAttachmentsProcessed: summary.totalAttachmentsProcessed,
      successRate: `${((summary.sent / summary.total) * 100).toFixed(2)}%`,
    });

    return summary;
  }

  async getEmailStatus(notificationId) {
    try {
      const notification = await Notification.findById(notificationId);
      if (!notification) {
        throw new ValidationError("Notification not found");
      }

      return {
        success: true,
        data: {
          id: notification._id,
          status: notification.status,
          recipient: notification.recipient.email,
          subject: notification.subject,
          sentAt: notification.sentAt,
          deliveredAt: notification.deliveredAt,
          errorMessage: notification.errorMessage,
        },
      };
    } catch (error) {
      logger.error("Failed to get email status:", error);
      throw error;
    }
  }

  getHealthStatus() {
    return {
      primaryConfigured: this.isPrimaryConfigured,
      fallbackConfigured: this.isFallbackConfigured,
      acsConfigured: !!this.acsClient,
      primaryTransporter: !!this.primaryTransporter,
      fallbackTransporter: !!this.fallbackTransporter,
      defaultFrom: this.defaultFrom,
      defaultFromName: this.defaultFromName,
      providerPriority: this.emailProviderPriority,
      primaryProvider:
        this.primaryProvider ||
        (this.primaryTransporter
          ? this.smtpTransporters.find(
            (t) => t.transporter === this.primaryTransporter
          )?.name || null
          : null),
      fallbackProvider: this.fallbackTransporter
        ? this.smtpTransporters.find(
          (t) => t.transporter === this.fallbackTransporter
        )?.name || null
        : null,
      smtpChain: this.smtpTransporters.map((t) => t.name),
    };
  }

  updateProviderPriority(newPriority) {
    if (typeof newPriority === "string") {
      this.emailProviderPriority = newPriority;
      logger.info("Email provider priority updated", { newPriority });

      this.reinitializeTransporters();
    } else {
      logger.warn(
        "Invalid provider priority format. Expected string like 'google,brevo'"
      );
    }
  }

  reinitializeTransporters() {
    this.primaryTransporter = null;
    this.fallbackTransporter = null;
    this.isPrimaryConfigured = false;
    this.isFallbackConfigured = false;
    this.primaryProvider = null; // Reset primary provider
    this.acsClient = null; // Reset ACS client

    this.initializeTransporters();
  }

  async switchToProvider(providerName) {
    const currentPrimary =
      this.smtpTransporters.find(
        (t) => t.transporter === this.primaryTransporter
      )?.name ||
      this.primaryProvider ||
      null;

    if (providerName.toLowerCase() === "google") {
      this.emailProviderPriority = "google,mailgun,brevo";
    } else if (providerName.toLowerCase() === "brevo") {
      this.emailProviderPriority = "brevo,google,mailgun";
    } else if (providerName.toLowerCase() === "mailgun") {
      this.emailProviderPriority = "mailgun,google,brevo";
    } else {
      logger.warn(`Unknown provider: ${providerName}`);
      return false;
    }

    this.reinitializeTransporters();

    const newPrimary =
      this.smtpTransporters.find(
        (t) => t.transporter === this.primaryTransporter
      )?.name ||
      this.primaryProvider ||
      null;
    logger.info("Email provider switched", {
      from: currentPrimary,
      to: newPrimary,
      newPriority: this.emailProviderPriority,
    });

    return true;
  }

  async performHealthCheck() {
    const status = {
      timestamp: new Date().toISOString(),
      service: "email-service",
      providers: {
        primary: {
          provider:
            this.primaryProvider ||
            (this.primaryTransporter
              ? this.smtpTransporters.find(
                (t) => t.transporter === this.primaryTransporter
              )?.name || null
              : null),
          configured: this.isPrimaryConfigured,
          healthy: false,
        },
        fallback: {
          provider: this.fallbackTransporter
            ? this.smtpTransporters.find(
              (t) => t.transporter === this.fallbackTransporter
            )?.name || null
            : null,
          configured: this.isFallbackConfigured,
          healthy: false,
        },
        acs: {
          configured: !!this.acsClient,
          healthy: false,
        },
      },
      priority: this.emailProviderPriority,
      fallbackAvailable: this.isFallbackConfigured,
    };

    if (this.primaryProvider === "acs" && this.acsClient) {
      // No direct health check method available; mark as configured
      status.providers.acs.healthy = true;
      status.providers.primary.healthy = true;
    } else if (this.primaryTransporter && this.isPrimaryConfigured) {
      try {
        await this.primaryTransporter.verify();
        status.providers.primary.healthy = true;
      } catch (error) {
        logger.warn("Primary provider health check failed", {
          error: error.message,
        });
      }
    }

    if (this.fallbackTransporter && this.isFallbackConfigured) {
      try {
        await this.fallbackTransporter.verify();
        status.providers.fallback.healthy = true;
      } catch (error) {
        logger.warn("Fallback provider health check failed", {
          error: error.message,
        });
      }
    }

    status.overallHealth =
      status.providers.primary.healthy || status.providers.fallback.healthy;
    return status;
  }
}

module.exports = new EmailService();
