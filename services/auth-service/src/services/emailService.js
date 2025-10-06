const Logger = require("@leed-ai/logger");
const { getEventBus, NOTIFICATION_EVENTS } = require("@leed-ai/event-bus");
const { EmailTemplateError } = require("@leed-ai/errors");

const logger = new Logger("EmailService");

class EmailService {
  constructor() {
    this.eventBus = null;
    this.initializeEventBus();
  }

  async initializeEventBus() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      logger.info("Email service event bus initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize email service event bus:", error);
    }
  }

  async sendEmail(to, subject, template, data) {
    try {
      if (!this.eventBus) {
        throw new EmailTemplateError("Event bus not initialized");
      }

      const emailEvent = {
        to,
        subject,
        template,
        data,
        sentAt: new Date().toISOString(),
        service: "auth-service",
      };

      await this.eventBus.publish(
        NOTIFICATION_EVENTS.EMAIL_SEND_REQUESTED,
        emailEvent
      );

      logger.info("Email send request published", {
        to,
        template,
        subject,
      });

      return { success: true, emailQueued: true };
    } catch (error) {
      logger.error("Failed to send email:", error);
      throw error;
    }
  }

  async sendOTPEmail(email, otp, fullName) {
    const subject = "Verify your email - GREEN AI Platform";
    const template = "otp-verification";

    const data = {
      fullName,
      email,
      otp,
      expiresIn: "10 minutes",
      platformName: "GREEN AI Platform",
      supportEmail: "support@leed-ai.com",
      organizationName: "GREEN AI",
      loginUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/login`,
    };

    return this.sendEmail(email, subject, template, data);
  }

  async sendWelcomeEmail(user, company) {
    const subject = "Welcome to GREEN AI Platform";
    const template = "admin-welcome";

    const data = {
      fullName: user.fullName,
      email: user.email,
      organizationName: company.company_name,
      organizationId: company._id,
      dashboardUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/dashboard`,
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendEmailVerificationEmail(user, verificationCode) {
    const subject = "Please verify your email address for GREEN AI";
    const template = "verify-email";

    const verificationUrl = `${process.env.FRONTEND_URL || "http://localhost:4000"}/verify-email?token=${verificationCode}&email=${encodeURIComponent(user.email)}`;

    const data = {
      fullName: user.fullName,
      email: user.email,
      verificationCode,
      verificationUrl,
      expiresIn: "24 hours",
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendPasswordResetEmail(user, resetToken) {
    const subject = "Reset your password - GREEN AI Platform";
    const template = "password-reset";

    const resetUrl = `${process.env.FRONTEND_URL || "http://localhost:4000"}/reset-password?token=${resetToken}`;

    const data = {
      fullName: user.fullName,
      email: user.email,
      resetToken,
      resetUrl,
      expiresIn: "1 hour",
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendPasswordResetConfirmationEmail(user) {
    const subject = "Your password has been reset - GREEN AI Platform";
    const template = "password-reset-confirmation";

    const data = {
      fullName: user.fullName,
      email: user.email,
      resetTimestamp: new Date().toISOString(),
      loginUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/login`,
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendTeamInvitationEmail(
    inviteeEmail,
    inviterUser,
    teamName,
    invitationToken
  ) {
    const subject = `You've been invited to join ${teamName} on GREEN AI`;
    const template = "team-invitation";

    const invitationUrl = `${process.env.FRONTEND_URL || "http://localhost:4000"}/accept-invitation?token=${invitationToken}`;

    const data = {
      inviteeEmail,
      inviterName: inviterUser.fullName,
      inviterEmail: inviterUser.email,
      teamName,
      organizationName: inviterUser.organizationName,
      invitationUrl,
      invitationToken,
      expiresIn: "7 days",
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(inviteeEmail, subject, template, data);
  }

  async sendLoginNotificationEmail(user, loginDetails) {
    const subject = "New Login to Your GREEN AI Account";
    const template = "login-notification";

    const data = {
      fullName: user.fullName,
      email: user.email,
      loginTime: loginDetails.timestamp || new Date().toISOString(),
      ipAddress: loginDetails.ipAddress,
      userAgent: loginDetails.userAgent,
      location: loginDetails.location || "Unknown",
      securityUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/account/security`,
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendProjectInvitationEmail(
    inviteeEmail,
    inviterUser,
    projectName,
    invitationToken
  ) {
    const subject = `You've been invited to collaborate on ${projectName}`;
    const template = "project-invitation";

    const invitationUrl = `${process.env.FRONTEND_URL || "http://localhost:4000"}/accept-project-invitation?token=${invitationToken}`;

    const data = {
      inviteeEmail,
      inviterName: inviterUser.fullName,
      inviterEmail: inviterUser.email,
      projectName,
      organizationName: inviterUser.organizationName,
      invitationUrl,
      invitationToken,
      expiresIn: "14 days",
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(inviteeEmail, subject, template, data);
  }

  async sendAccountActivationEmail(user) {
    const subject = "Your GREEN AI account has been activated";
    const template = "account-activation";

    const data = {
      fullName: user.fullName,
      email: user.email,
      activatedAt: new Date().toISOString(),
      dashboardUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/dashboard`,
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }

  async sendCompanySetupCompleteEmail(user, company) {
    const subject = "Organization setup completed - GREEN AI Platform";
    const template = "company-setup-complete";

    const data = {
      fullName: user.fullName,
      email: user.email,
      organizationName: company.company_name,
      organizationId: company._id,
      setupCompletedAt: new Date().toISOString(),
      dashboardUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/dashboard`,
      organizationUrl: `${process.env.FRONTEND_URL || "http://localhost:4000"}/organization`,
      supportEmail: "support@leed-ai.com",
      platformName: "GREEN AI Platform",
    };

    return this.sendEmail(user.email, subject, template, data);
  }
}

module.exports = EmailService;
