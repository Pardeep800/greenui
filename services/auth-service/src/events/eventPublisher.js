const {
  getEventBus,
  createUserRegistrationEvent,
  createAuditEvent,
  createEmailVerificationRequestedEvent,
  createEmailVerificationResentEvent,
  createPasswordResetRequestedEvent,
  createPasswordResetCompletedEvent,
  USER_EVENTS,
  AUDIT_EVENTS,
} = require("@leed-ai/event-bus");

class AuthEventPublisher {
  constructor() {
    this.eventBus = null;
    this.serviceName = "auth-service";
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      console.log("✅ Auth Service Event Publisher initialized");
    } catch (error) {
      console.error("❌ Failed to initialize Auth Event Publisher:", error);
      throw error;
    }
  }

  async publishUserRegistrationStarted(userData) {
    try {
      const event = createUserRegistrationEvent(userData, {
        source: this.serviceName,
        correlationId: userData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_REGISTRATION_STARTED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          metadata: event.metadata,
        }
      );

      console.log(`📤 Published user registration started event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish user registration started event:",
        error
      );
      throw error;
    }
  }

  async publishUserRegistrationCompleted(userData) {
    try {
      const eventData = {
        userId: userData.userId,
        email: userData.email,
        fullName: userData.fullName,
        organizationId: userData.organizationId,
        role: userData.role,
        isEmailVerified: userData.isEmailVerified || false,
        registrationMethod: userData.registrationMethod || "email",
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_REGISTRATION_COMPLETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: userData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "user-welcome",
          },
        }
      );

      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish user registration completed event:",
        error
      );
      throw error;
    }
  }

  async publishUserRegistrationFailed(userData, error) {
    try {
      const eventData = {
        email: userData.email,
        reason: error.message,
        errorCode: error.code || "REGISTRATION_FAILED",
        attemptCount: userData.attemptCount || 1,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_REGISTRATION_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: userData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published user registration failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error(
        "❌ Failed to publish user registration failed event:",
        publishError
      );
      throw publishError;
    }
  }

  async publishUserLogin(loginData) {
    try {
      const eventData = {
        userId: loginData.userId,
        email: loginData.email,
        ipAddress: loginData.ipAddress,
        userAgent: loginData.userAgent,
        method: loginData.method || "password",
        sessionId: loginData.sessionId,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_LOGIN,
        eventData,
        {
          source: this.serviceName,
          correlationId: loginData.correlationId,
          priority: "medium",
        }
      );

      // Also publish audit event for security tracking
      await this.publishSecurityLoginSuccess(loginData);

      console.log(`📤 Published user login event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish user login event:", error);
      throw error;
    }
  }

  async publishUserLoginFailed(loginData, error) {
    try {
      const eventData = {
        email: loginData.email,
        ipAddress: loginData.ipAddress,
        userAgent: loginData.userAgent,
        reason: error.message,
        errorCode: error.code || "LOGIN_FAILED",
        attemptCount: loginData.attemptCount || 1,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_LOGIN_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: loginData.correlationId,
          priority: "high",
          metadata: {
            securityEvent: true,
          },
        }
      );

      // Also publish audit event for security tracking
      await this.publishSecurityLoginFailure(loginData, error);

      console.log(`📤 Published user login failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error(
        "❌ Failed to publish user login failed event:",
        publishError
      );
      throw publishError;
    }
  }

  async publishUserLogout(logoutData) {
    try {
      const eventData = {
        userId: logoutData.userId,
        sessionId: logoutData.sessionId,
        reason: logoutData.reason || "user_initiated",
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_LOGOUT,
        eventData,
        {
          source: this.serviceName,
          correlationId: logoutData.correlationId,
          priority: "low",
        }
      );

      console.log(`📤 Published user logout event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish user logout event:", error);
      throw error;
    }
  }

  async publishUserInvited(invitationData) {
    try {
      const eventData = {
        invitedUserId: invitationData.invitedUserId || null,
        email: invitationData.email,
        invitedBy: invitationData.invitedBy,
        organizationId: invitationData.organizationId,
        role: invitationData.role,
        invitationToken: invitationData.invitationToken,
        expiresAt: invitationData.expiresAt,
        invitationType: invitationData.invitationType || "company",
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_INVITATION_SENT,
        eventData,
        {
          source: this.serviceName,
          correlationId: invitationData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "user-invitation",
          },
        }
      );

      console.log(`📤 Published user invited event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish user invited event:", error);
      throw error;
    }
  }

  async publishPasswordChanged(passwordData) {
    try {
      const eventData = {
        userId: passwordData.userId,
        changedBy: passwordData.changedBy,
        method: passwordData.method || "user_initiated",
        ipAddress: passwordData.ipAddress,
        userAgent: passwordData.userAgent,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_PASSWORD_CHANGED,
        eventData,
        {
          source: this.serviceName,
          correlationId: passwordData.correlationId,
          priority: "medium",
          metadata: {
            securityEvent: true,
          },
        }
      );

      console.log(`📤 Published password changed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish password changed event:", error);
      throw error;
    }
  }

  async publishUserEmailVerified(userData) {
    try {
      const eventData = {
        userId: userData.userId,
        email: userData.email,
        verifiedAt: userData.verifiedAt || new Date().toISOString(),
        verificationMethod: userData.verificationMethod || "email_link",
        ipAddress: userData.ipAddress,
        userAgent: userData.userAgent,
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_EMAIL_VERIFIED,
        eventData,
        {
          source: this.serviceName,
          correlationId: userData.correlationId,
          priority: "medium",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "email-verified",
          },
        }
      );

      console.log(`📤 Published user email verified event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish user email verified event:", error);
      throw error;
    }
  }

  async publishEmailVerificationRequested(verificationData) {
    try {
      const event = createEmailVerificationRequestedEvent(verificationData, {
        source: this.serviceName,
        correlationId: verificationData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_EMAIL_VERIFICATION_REQUESTED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          metadata: event.metadata,
        }
      );

      console.log(
        `📤 Published email verification requested event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email verification requested event:",
        error
      );
      throw error;
    }
  }

  async publishEmailVerificationResent(verificationData) {
    try {
      const event = createEmailVerificationResentEvent(verificationData, {
        source: this.serviceName,
        correlationId: verificationData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_EMAIL_VERIFICATION_RESENT,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          metadata: event.metadata,
        }
      );

      console.log(`📤 Published email verification resent event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish email verification resent event:",
        error
      );
      throw error;
    }
  }

  async publishPasswordResetRequested(resetData) {
    try {
      const event = createPasswordResetRequestedEvent(resetData, {
        source: this.serviceName,
        correlationId: resetData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_PASSWORD_RESET_REQUESTED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          metadata: event.metadata,
        }
      );

      console.log(`📤 Published password reset requested event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish password reset requested event:",
        error
      );
      throw error;
    }
  }

  async publishPasswordResetCompleted(resetData) {
    try {
      const event = createPasswordResetCompletedEvent(resetData, {
        source: this.serviceName,
        correlationId: resetData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_PASSWORD_RESET_COMPLETED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          metadata: event.metadata,
        }
      );

      console.log(`📤 Published password reset completed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish password reset completed event:",
        error
      );
      throw error;
    }
  }

  async publishUserActivated(userData) {
    try {
      const eventData = {
        userId: userData.userId,
        email: userData.email,
        fullName: userData.fullName,
        activatedBy: userData.activatedBy,
        activatedAt: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_ACTIVATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: userData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "account-activated",
          },
        }
      );

      console.log(`📤 Published user activated event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish user activated event:", error);
      throw error;
    }
  }

  async publishUserInvitationAccepted(invitationData) {
    try {
      const eventData = {
        userId: invitationData.userId,
        email: invitationData.email,
        fullName: invitationData.fullName,
        invitedBy: invitationData.invitedBy,
        organizationId: invitationData.organizationId,
        role: invitationData.role,
        acceptedAt: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        USER_EVENTS.USER_INVITATION_ACCEPTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: invitationData.correlationId,
          priority: "medium",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "invitation-accepted",
          },
        }
      );

      console.log(`📤 Published user invitation accepted event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish user invitation accepted event:",
        error
      );
      throw error;
    }
  }

  // Audit Events for Security Tracking
  async publishSecurityLoginSuccess(loginData) {
    try {
      const auditEvent = createAuditEvent(
        "security.login.success",
        {
          userId: loginData.userId,
          email: loginData.email,
          ipAddress: loginData.ipAddress,
          userAgent: loginData.userAgent,
          sessionId: loginData.sessionId,
          method: loginData.method || "password",
          location: loginData.location,
        },
        {
          source: this.serviceName,
          correlationId: loginData.correlationId,
        }
      );

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.SECURITY_LOGIN_SUCCESS,
        auditEvent.data,
        {
          source: this.serviceName,
          correlationId: auditEvent.correlationId,
          metadata: auditEvent.metadata,
        }
      );

      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish security login success audit event:",
        error
      );
    }
  }

  async publishSecurityLoginFailure(loginData, error) {
    try {
      const auditEvent = createAuditEvent(
        "security.login.failure",
        {
          email: loginData.email,
          ipAddress: loginData.ipAddress,
          userAgent: loginData.userAgent,
          reason: error.message,
          errorCode: error.code || "LOGIN_FAILED",
          attemptCount: loginData.attemptCount || 1,
          location: loginData.location,
        },
        {
          source: this.serviceName,
          correlationId: loginData.correlationId,
          priority: "high",
        }
      );

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.SECURITY_LOGIN_FAILURE,
        auditEvent.data,
        {
          source: this.serviceName,
          correlationId: auditEvent.correlationId,
          metadata: auditEvent.metadata,
        }
      );

      return eventId;
    } catch (publishError) {
      console.error(
        "❌ Failed to publish security login failure audit event:",
        publishError
      );
    }
  }

  async disconnect() {
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
  }

  // Health check for event bus connection
  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }
    return await this.eventBus.healthCheck();
  }
}

// Singleton instance
let authEventPublisher = null;

const getAuthEventPublisher = () => {
  if (!authEventPublisher) {
    authEventPublisher = new AuthEventPublisher();
  }
  return authEventPublisher;
};

module.exports = {
  AuthEventPublisher,
  getAuthEventPublisher,
};
