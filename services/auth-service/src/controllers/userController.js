const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const User = require("../models/User");
const UserSession = require("../models/UserSession");
const Logger = require("@leed-ai/logger");
const {
  AuthenticationError,
  ValidationError,
  NotFoundError,
  ConflictError,
} = require("@leed-ai/errors");
const JWTService = require("../services/jwtService");
const EmailService = require("../services/emailService");
const Organization = require("../models/Organization");
const {
  getEventBus,
  USER_EVENTS,
  COMPANY_EVENTS,
  DOCUMENT_EVENTS,
} = require("@leed-ai/event-bus");

const logger = new Logger("jwt-auth-controller");

class JWTAuthController {
  constructor() {
    this.jwtService = new JWTService();
    this.emailService = new EmailService();
    this.eventBus = null;

    this.register = this.register.bind(this);
    this.verifyEmailOTP = this.verifyEmailOTP.bind(this);
    this.resendOTP = this.resendOTP.bind(this);
    this.login = this.login.bind(this);
    this.refreshToken = this.refreshToken.bind(this);
    this.verifyToken = this.verifyToken.bind(this);
    this.logout = this.logout.bind(this);
    this.logoutAll = this.logoutAll.bind(this);
    this.me = this.me.bind(this);
    this.forgotPassword = this.forgotPassword.bind(this);
    this.resetPassword = this.resetPassword.bind(this);
    this.changePassword = this.changePassword.bind(this);
    this.healthCheck = this.healthCheck.bind(this);
    this.getDefaultPermissions = this.getDefaultPermissions.bind(this);
    this.verifyEmail = this.verifyEmail.bind(this);
    this.resendVerificationEmail = this.resendVerificationEmail.bind(this);
    this.updateProfile = this.updateProfile.bind(this);

    this.initializeEventBus();
  }

  async initializeEventBus() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      logger.info("Event bus initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize event bus:", error);
    }
  }

  generateVerificationCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async register(req, res, next) {
    try {
      const {
        email,
        password,
        fullName,
        accountType,
        organizationName,
        address,
        linkedinAddress,
        companyDescription,
        country,
        acceptTerms = false,
        companyWebsite,
      } = req.body;

      const normalizedEmail = email.toLowerCase().trim();

      logger.info("User registration attempt", {
        email: normalizedEmail,
        accountType,
        hasorganizationName: !!organizationName,
      });

      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        logger.warn("Registration attempt with existing email", {
          email: normalizedEmail,
          existingUserId: existingUser.userId,
          isEmailVerified: existingUser.isEmailVerified,
        });

        throw new ConflictError(
          "An account with this email address already exists. Please use a different email or try logging in."
        );
      }

      if (password.length < 8) {
        throw new ValidationError(
          "Password must be at least 8 characters long"
        );
      }

      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      const verificationCode = this.generateVerificationCode();
      const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const organizationId = uuidv4();

      const userData = {
        userId: uuidv4(),
        email: normalizedEmail,
        password: hashedPassword,
        fullName: fullName.trim(),
        accountType,
        countryCode: country?.value || null,
        acceptTerms: acceptTerms,
        companyWebsite: companyWebsite?.trim() || null,
        organizationId: organizationId,
        isEmailVerified: false,
        emailVerificationToken: verificationCode,
        emailVerificationExpires: verificationExpires,
        isActive: true,
        isCompanyAdmin: true,
        roles: "admin",
        permissions: this.getDefaultPermissions(accountType),
        profileCompletionStatus: "incomplete",
        loginAttempts: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const user = new User(userData);
      await user.save();

      logger.info("User created successfully", {
        userId: user.userId,
        email: user.email,
        isCompanyAdmin: true,
      });

      let company = null;
      if (organizationName) {
        const existingOrganization = await Organization.findOne({
          email: normalizedEmail,
        });

        if (existingOrganization) {
          company = existingOrganization;
          logger.info("Associating user with existing organization", {
            userId: user.userId,
            organizationId: company.organizationId,
            organizationName: company.name,
          });
        } else {
          const companyData = {
            name: organizationName.trim(),
            email: normalizedEmail,
            description: companyDescription?.trim() || null,
            accountType: accountType,
            status: "pending_verification",
            type: "company",
            size: "small",
            createdBy: user._id,
            adminUserId: user._id,
            ownerUserId: user._id,
            address: address?.trim() || null,
            linkedinUrl: linkedinAddress?.trim() || null,
          };

          company = new Organization(companyData);
          await company.save();

          logger.info("Organization created successfully", {
            organizationId: company.organizationId,
            name: company.name,
            adminUserId: user.userId,
          });
        }

        user.organizationName = organizationName.trim();
        user.organizationId = company.organizationId;

        await user.save();
      }

      try {
        if (this.eventBus) {
          console.log("eventBus", this.eventBus);
          await this.eventBus.publish(
            USER_EVENTS.USER_EMAIL_VERIFICATION_REQUESTED,
            {
              userId: user.userId,
              email: user.email,
              fullName: user.fullName,
              verificationCode: verificationCode,
              expiresAt: user.emailVerificationExpires,
              source: "registration",
            }
          );

          logger.info("Email verification requested event published", {
            userId: user.userId,
            email: user.email,
          });
        }
      } catch (eventError) {
        logger.error(
          "Failed to publish email verification requested event:",
          eventError
        );
      }

      setImmediate(async () => {
        try {
          await this.publishRegistrationEvents(user, company);
        } catch (eventError) {
          logger.error("Failed to publish registration events:", eventError);
        }
      });

      res.status(201).json({
        success: true,
        message:
          "Registration initiated successfully. Please verify your email with the OTP sent to complete registration.",
        data: {
          userId: user.userId,
          email: user.email,
          fullName: user.fullName,
          accountType: user.accountType,
          isEmailVerified: user.isEmailVerified,
          verificationRequired: true,
        },
      });
    } catch (error) {
      logger.error("User registration failed:", error);
      next(error);
    }
  }

  async login(req, res, next) {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        throw new AuthenticationError("Invalid email or password");
      }

      if (!user.isActive) {
        throw new AuthenticationError("Organization is deactivated");
      }

      const isPasswordValid = await bcrypt.compare(password, user.password);
      if (!isPasswordValid) {
        throw new AuthenticationError("Invalid email or password");
      }

      if (password.startsWith("temp_") && !user.isEmailVerified) {
        user.isEmailVerified = true;
        user.profileCompletionStatus = "invited";
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;
        user.joiningDate = new Date();
        user.status = "active";
        await user.save();

        logger.info("User auto-verified due to temp password", {
          userId: user.userId,
          email: user.email,
        });
      }

      if (!user.isEmailVerified) {
        return res.status(403).json({
          success: false,
          message: "Please verify your email address before logging in",
          data: {
            emailVerificationRequired: true,
            email: user.email,
            userId: user.userId,
          },
        });
      }

      const tokens = this.jwtService.generateTokens(user);

      const session = new UserSession({
        sessionId: uuidv4(),
        userId: user.userId,
        email: user.email,
        type: "authenticated",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
        userInfo: {
          userId: user.userId,
          email: user.email,
          fullName: user.fullName,
          roles: user.roles,
          accountType: user.accountType,
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          permissions: user.permissions,
          isCompanyAdmin: user.isCompanyAdmin,
          profileCompletionStatus: user.profileCompletionStatus,
          isEmailVerified: user.isEmailVerified,
        },
        metadata: {
          ipAddress: req.ip || req.connection.remoteAddress,
          userAgent: req.get("User-Agent"),
          loginMethod: "jwt",
        },
      });

      await session.save();

      user.lastLoginDate = new Date();
      await user.save();

      logger.info("User logged in successfully", {
        userId: user.userId,
        email: user.email,
        sessionId: session.sessionId,
      });

      res.json({
        success: true,
        message: "Login successful",
        data: {
          user: {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,
            profilePhoto: user.profilePhoto || user.avatar,
            phoneNumber: user.phoneNumber,
            timezone: user.timezone,
            joiningDate: user.joiningDate,
            lastLoginDate: user.lastLoginDate,

            roles: user.roles,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
            isEmailVerified: user.isEmailVerified,
          },
          tokens: {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
          },
          sessionId: session.sessionId,
        },
      });
    } catch (error) {
      logger.error("Login failed:", error);
      next(error);
    }
  }

  async deleteAccount(req, res, next) {
    try {
      const { email } = req.body;
      if (!email) {
        throw new ValidationError("Email is required to delete account");
      }
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      await UserSession.revokeAllUserSessions(
        user.userId,
        user.userId,
        "account_deletion"
      );

      await User.deleteOne({ userId: user.userId });
      logger.info("User account deleted successfully", {
        userId: user.userId,
        email: user.email,
      });
      res.json({
        success: true,
        message: "User account deleted successfully",
      });
    } catch (error) {
      logger.error("Delete account failed:", error);
      next(error);
    }
  }

  async refreshToken(req, res, next) {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        throw new ValidationError("Refresh token is required");
      }

      const session = await UserSession.findByRefreshToken(refreshToken);
      if (!session) {
        throw new AuthenticationError("Invalid refresh token");
      }

      const user = await User.findOne({ userId: session.userId });
      if (!user || !user.isActive) {
        throw new AuthenticationError("User not found or inactive");
      }

      const tokens = this.jwtService.generateTokens(user);

      await session.updateTokens(tokens);

      logger.info("Token refreshed successfully", {
        userId: user.userId,
        sessionId: session.sessionId,
      });

      res.json({
        success: true,
        message: "Token refreshed successfully",
        data: {
          tokens: {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
          },
        },
      });
    } catch (error) {
      logger.error("Token refresh failed:", error);
      next(error);
    }
  }

  async publishRegistrationEvents(user, company) {
    if (!this.eventBus) {
      logger.warn("Event bus not initialized, skipping event publishing");
      return;
    }

    try {
      await this.eventBus.publish(USER_EVENTS.USER_REGISTRATION_STARTED, {
        userId: user.userId,
        email: user.email,
        fullName: user.fullName,

        organizationId: user.organizationId,
        accountType: user.accountType,
        isCompanyAdmin: true,
        registrationTimestamp: new Date().toISOString(),
      });

      if (company) {
        await this.eventBus.publish(COMPANY_EVENTS.COMPANY_CREATED, {
          organizationId: company.organizationId,
          organizationName: company.name,
          address: company.address?.street,
          linkedinAddress: company.linkedinUrl,
          companyDescription: company.description,
          accountType: company.accountType,
          createdBy: user.userId,
          adminUserId: user.userId,
          createdAt: new Date().toISOString(),
        });
      }

      logger.info("Registration events published successfully", {
        userId: user.userId,
        organizationId: company?.organizationId,
      });
    } catch (error) {
      logger.error("Failed to publish registration events:", error);
    }
  }

  async sendOTPEmail(email, otp, fullName) {
    try {
      const res = await this.emailService.sendOTPEmail(email, otp, fullName);
      console.log(
        "res otp email",
        res,
        "email",
        email,
        "otp",
        otp,
        "fullName",
        fullName
      );
      return res;
    } catch (error) {
      logger.error("Failed to send OTP email:", error);
      throw error;
    }
  }

  async verifyEmailOTP(req, res, next) {
    try {
      const { email, otp } = req.body;

      logger.info("Email OTP verification attempt", { email });

      const user = await User.findOne({
        email: email.toLowerCase(),
        emailVerificationToken: otp,
      });

      if (!user) {
        throw new ValidationError("Invalid OTP or email");
      }

      if (user.emailVerificationExpires < new Date()) {
        throw new ValidationError("OTP has expired. Please request a new one.");
      }

      user.isEmailVerified = true;
      user.isActive = true;
      user.emailVerificationToken = undefined;
      user.emailVerificationExpires = undefined;
      user.registrationStep = "completed";
      user.profileCompletionStatus = "complete";
      user.status = "active";
      user.joiningDate = new Date();
      user.lastLoginDate = new Date();
      user.updatedAt = new Date();

      await user.save();

      await Organization.findOneAndUpdate(
        { organizationId: user.organizationId },
        { status: "active" }
      );

      logger.info("Email verification completed successfully", {
        userId: user.userId,
        email: user.email,
      });

      setImmediate(async () => {
        try {
          await this.publishVerificationCompletedEvents(user);
        } catch (eventError) {
          logger.error(
            "Failed to publish verification completed events:",
            eventError
          );
        }
      });

      res.status(200).json({
        success: true,
        message: "Email verified successfully. Your account is now active.",
        data: {
          userId: user.userId,
          email: user.email,
          isEmailVerified: true,
          isActive: true,
          registrationStep: "completed",
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          nextStep: "login",
        },
      });
    } catch (error) {
      logger.error("Email OTP verification error:", error);
      next(error);
    }
  }

  async publishVerificationCompletedEvents(user) {
    if (!this.eventBus) {
      logger.warn("Event bus not initialized, skipping event publishing");
      return;
    }

    try {
      await this.eventBus.publish(USER_EVENTS.USER_REGISTRATION_COMPLETED, {
        userId: user.userId,
        email: user.email,
        fullName: user.fullName,

        organizationId: user.organizationId,
        organizationName: user.organizationName,
        isCompanyAdmin: true,
        completedAt: new Date().toISOString(),
      });

      await this.eventBus.publish(COMPANY_EVENTS.COMPANY_ACTIVATED, {
        organizationId: user.organizationId,
        organizationName: user.organizationName,
        adminUserId: user.userId,
        activatedAt: new Date().toISOString(),
      });

      await this.eventBus.publish(
        DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATION_REQUESTED,
        {
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          userId: user.userId,
          structureType: "LEED_PROJECT_STRUCTURE",
          requestedBy: user.userId,
          requestedAt: new Date().toISOString(),
        }
      );

      logger.info("Verification completed events published successfully", {
        userId: user.userId,
        organizationId: user.organizationId,
      });
    } catch (error) {
      logger.error("Failed to publish verification completed events:", error);
    }
  }

  async resendOTP(req, res, next) {
    try {
      const { email } = req.body;

      logger.info("OTP resend attempt", { email });

      const user = await User.findOne({
        email: email.toLowerCase(),
        isEmailVerified: false,
      });

      if (!user) {
        throw new NotFoundError("User not found or email already verified");
      }

      const verificationCode = this.generateVerificationCode();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

      user.emailVerificationToken = verificationCode;
      user.emailVerificationExpires = otpExpiry;
      await user.save();

      const result = await this.sendOTPEmail(
        user.email,
        verificationCode,
        user.fullName
      );


      logger.info("OTP resent successfully", {
        email: user.email,
        userId: user.userId,
      });

      res.status(200).json({
        success: true,
        message: "New OTP sent successfully to your email",
        data: {
          email: user.email,
          otpSent: true,
          expiresIn: "10 minutes",
        },
      });
    } catch (error) {
      logger.error("OTP resend error:", error);
      next(error);
    }
  }

  async healthCheck(req, res) {
    res.status(200).json({
      success: true,
      message: "Auth service is healthy",
      timestamp: new Date().toISOString(),
      service: "auth-service",
    });
  }

  async verifyToken(req, res, next) {
    try {
      const { token } = req.body;

      if (!token) {
        throw new ValidationError("Token is required");
      }

      const decoded = this.jwtService.verifyToken(token);
      const user = await User.findOne({ userId: decoded.userId });

      console.log("Decoded token:", decoded);

      if (!user || !user.isActive) {
        throw new AuthenticationError("Invalid token or user not found");
      }

      await this.eventBus.publish(USER_EVENTS.USER_EMAIL_VERIFIED, {
        userId: user._id.toString(),
        email: user.email,
        verificationMethod: "email_link",
        correlationId: req.correlationId,
      });

      res.json({
        success: true,
        message: "Token is valid",
        data: {
          user: {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,

            roles: user.roles,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
          },
          tokenInfo: {
            isValid: true,
            expiresAt: new Date(decoded.exp * 1000),
          },
        },
      });
    } catch (error) {
      logger.error("Token verification failed:", error);
      next(error);
    }
  }

  async logout(req, res, next) {
    try {
      const { sessionId } = req.body;
      const userId = req.user?.userId;

      if (sessionId) {
        const session = await UserSession.findValidSession(sessionId);
        if (session) {
          await session.revoke(userId, "user_logout");
        }
      }

      logger.info("User logged out successfully", {
        userId,
        sessionId,
      });

      res.json({
        success: true,
        message: "Logout successful",
      });
    } catch (error) {
      logger.error("Logout failed:", error);
      next(error);
    }
  }

  async logoutAll(req, res, next) {
    try {
      const userId = req.user.userId;

      await UserSession.revokeAllUserSessions(userId, userId, "logout_all");

      logger.info("User logged out from all sessions", { userId });

      res.json({
        success: true,
        message: "Logged out from all sessions successfully",
      });
    } catch (error) {
      logger.error("Logout all failed:", error);
      next(error);
    }
  }

  async me(req, res, next) {
    try {
      const userId = req.user.userId;

      const user = await User.findOne({ userId }).select("-password");

      if (!user) {
        throw new NotFoundError("User not found");
      }

      const company = await Organization.findOne({
        organizationId: user.organizationId,
      });

      res.json({
        success: true,
        data: {
          user: {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,
            profilePhoto: user.profilePhoto || user.avatar,
            roles: user.roles,
            phoneNumber: user.phoneNumber,
            timezone: user.timezone,
            city: user.city,
            country: user.country,
            state: user.state,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
            lastLoginDate: user.lastLoginDate,
            isEmailVerified: user.isEmailVerified,
            isActive: user.isActive,
            countryCode: user.countryCode,
            registrationStep: user.registrationStep,
            invitationAccepted: user.invitationAccepted,
            invitationToken: user.invitationToken,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
          company: company
            ? {
              organizationId: company.organizationId,
              organizationName: company.name,
              address: company.address?.street,
              linkedinAddress: company.linkedinUrl,
              companyDescription: company.description,
              accountType: company.accountType,
              status: company.status,
              createdBy: company.createdBy,
              createdAt: company.createdAt,
              updatedAt: company.updatedAt,
            }
            : null,
        },
      });
    } catch (error) {
      logger.error("Get current user failed:", error);
      next(error);
    }
  }

  // update user profile
  async updateProfile(req, res, next) {
    try {
      const userId = req.user.userId;
      const updateData = req.body;

      logger.info("Profile update attempt", {
        userId,
        updateFields: Object.keys(updateData),
      });

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      // Fields that regular users can update
      const allowedFields = [
        "fullName",
        "jobTitle",
        "phoneNumber",
        "address",
        "language",
        "avatar",
        "countryCode",
      ];

      const filteredUpdateData = {};
      allowedFields.forEach((field) => {
        if (updateData[field] !== undefined) {
          filteredUpdateData[field] = updateData[field];
        }
      });

      if (Object.keys(filteredUpdateData).length === 0) {
        throw new ValidationError("No valid fields provided for update");
      }

      // Update user fields
      Object.assign(user, filteredUpdateData);

      // Check if profile is now complete
      const requiredFields = ["fullName", "email", "jobTitle"];
      const isComplete = requiredFields.every((field) => user[field]);
      if (isComplete && user.profileCompletionStatus !== "complete") {
        user.profileCompletionStatus = "complete";
        user.onboardingCompleted = true;
      }

      await user.save();

      // Publish update event
      try {
        if (this.eventBus) {
          await this.eventBus.publish(USER_EVENTS.USER_UPDATED, {
            userId: user.userId,
            updatedFields: Object.keys(filteredUpdateData),
            updatedBy: user.userId,
            profileComplete: user.profileCompletionStatus === "complete",
            correlationId: req.correlationId,
          });
        }
      } catch (eventError) {
        logger.error("Failed to publish user update event:", eventError);
      }

      logger.info("Profile updated successfully", {
        userId: user.userId,
        updatedFields: Object.keys(filteredUpdateData),
        profileComplete: user.profileCompletionStatus === "complete",
      });

      res.json({
        success: true,
        message: "Profile updated successfully",
        data: {
          user: {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,

            roles: user.roles,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
            isEmailVerified: user.isEmailVerified,
            isActive: user.isActive,
            jobTitle: user.jobTitle,
            phoneNumber: user.phoneNumber,
            address: user.address,
            language: user.language,
            avatar: user.avatar,
            companyWebsite: user.companyWebsite,
            countryCode: user.countryCode,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
        },
      });
    } catch (error) {
      logger.error("Profile update failed:", error);
      next(error);
    }
  }

  // get all users
  async getAllUsers(req, res, next) {
    try {
      const currentUserId = req.user.userId;
      const currentUser = await User.findOne({ userId: currentUserId });

      if (!currentUser) {
        throw new NotFoundError("Current user not found");
      }

      const users = await User.find({
        isActive: true,
        organizationId: currentUser.organizationId,
        isCompanyAdmin: false,
      })
        .select("-password -emailVerificationToken -emailVerificationExpires")
        .sort({ createdAt: -1 });

      res.json({
        success: true,
        data: users.map((user) => ({
          userId: user.userId,
          email: user.email,
          fullName: user.fullName,

          roles: user.roles,
          accountType: user.accountType,
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          permissions: user.permissions,
          isCompanyAdmin: user.isCompanyAdmin,
          profileCompletionStatus: user.profileCompletionStatus,
          isEmailVerified: user.isEmailVerified,
          isActive: user.isActive,
          countryCode: user.countryCode,

          invitationAccepted: user.invitationAccepted,
          invitationToken: user.invitationToken,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
          joiningDate: user.joiningDate,
          lastLoginDate: user.lastLoginDate,
          status: user.status,
          phoneNumber: user.phoneNumber,
          address: user.address,
        })),
      });
    } catch (error) {
      logger.error("Get all users failed:", error);
      next(error);
    }
  }

  async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;

      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        return res.json({
          success: true,
          message:
            "If an account with that email exists, we have sent a password reset link.",
        });
      }

      const resetToken = this.jwtService.generatePasswordResetToken(user);
      const expiresAt = new Date(Date.now() + 3600000);

      user.passwordResetToken = resetToken;
      user.passwordResetExpires = expiresAt;
      await user.save();

      try {
        if (this.eventBus) {
          await this.eventBus.publish(
            USER_EVENTS.USER_PASSWORD_RESET_REQUESTED,
            {
              userId: user.userId,
              email: user.email,
              fullName: user.fullName,

              resetToken: resetToken,
              expiresAt: expiresAt.toISOString(),
              requestedBy: "user",
              ipAddress: req.ip || req.connection.remoteAddress,
              userAgent: req.get("User-Agent"),
              correlationId: req.correlationId,
            }
          );
        }
      } catch (eventError) {
        logger.error(
          "Failed to publish password reset requested event:",
          eventError
        );
        throw new Error("Failed to send password reset email");
      }

      logger.info("Password reset requested", {
        userId: user.userId,
        email: user.email,
      });

      res.json({
        success: true,
        message:
          "If an account with that email exists, we have sent a password reset link.",
      });
    } catch (error) {
      logger.error("Forgot password failed:", error);
      next(error);
    }
  }

  async resetPassword(req, res, next) {
    try {
      const { token, password } = req.body;

      if (!token || !password) {
        throw new ValidationError("Token and new password are required");
      }

      if (password.length < 8) {
        throw new ValidationError(
          "Password must be at least 8 characters long"
        );
      }

      const decoded = this.jwtService.verifyPasswordResetToken(token);
      const user = await User.findOne({
        userId: decoded.userId,
        passwordResetToken: token,
        passwordResetExpires: { $gt: new Date() },
      });

      if (!user) {
        throw new AuthenticationError("Invalid or expired reset token");
      }

      const hashedPassword = await bcrypt.hash(
        password,
        parseInt(process.env.BCRYPT_ROUNDS) || 12
      );

      user.password = hashedPassword;
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save();

      await UserSession.revokeAllUserSessions(
        user.userId,
        user.userId,
        "password_reset"
      );

      try {
        if (this.eventBus) {
          await this.eventBus.publish(
            USER_EVENTS.USER_PASSWORD_RESET_COMPLETED,
            {
              userId: user.userId,
              email: user.email,
              fullName: user.fullName,

              resetAt: new Date().toISOString(),
              ipAddress: req.ip || req.connection.remoteAddress,
              userAgent: req.get("User-Agent"),
              resetMethod: "email_link",
              correlationId: req.correlationId,
            }
          );
        }
      } catch (eventError) {
        logger.error(
          "Failed to publish password reset completed event:",
          eventError
        );
      }

      logger.info("Password reset successfully", { userId: user.userId });

      res.json({
        success: true,
        message: "Password reset successful",
      });
    } catch (error) {
      logger.error("Reset password failed:", error);
      next(error);
    }
  }

  async changePassword(req, res, next) {
    try {
      const { currentPassword, newPassword } = req.body;
      const userId = req.user.userId;

      const user = await User.findOne({ userId });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      const isCurrentPasswordValid = await bcrypt.compare(
        currentPassword,
        user.password
      );
      if (!isCurrentPasswordValid) {
        throw new AuthenticationError("Current password is incorrect");
      }

      const hashedPassword = await bcrypt.hash(
        newPassword,
        parseInt(process.env.BCRYPT_ROUNDS) || 12
      );

      user.password = hashedPassword;
      await user.save();

      logger.info("Password changed successfully", { userId });

      res.json({
        success: true,
        message: "Password changed successfully",
      });
    } catch (error) {
      logger.error("Change password failed:", error);
      next(error);
    }
  }

  async verifyEmail(req, res, next) {
    try {
      const { email, code } = req.body;

      if (!email || !code) {
        throw new ValidationError("Email and verification code are required");
      }

      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      if (user.isEmailVerified) {
        return res.json({
          success: true,
          message: "Email is already verified",
          data: {
            isEmailVerified: true,
          },
        });
      }

      if (
        user.emailVerificationToken !== code ||
        !user.emailVerificationExpires ||
        user.emailVerificationExpires < new Date()
      ) {
        throw new ValidationError("Invalid or expired verification code");
      }

      user.isEmailVerified = true;
      user.emailVerificationToken = null;
      user.emailVerificationExpires = null;
      user.profileCompletionStatus = "complete";
      user.status = "active";
      user.joiningDate = new Date();
      user.lastLoginDate = new Date();
      user.updatedAt = new Date();
      user.registrationStep = "completed";
      user.isActive = true;
      user.invitationAccepted = true;
      user.invitationToken = null;
      await user.save();

      const tokens = this.jwtService.generateTokens(user);

      const session = new UserSession({
        sessionId: uuidv4(),
        userId: user.userId,
        email: user.email,
        type: "authenticated",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
        userInfo: {
          userId: user.userId,
          email: user.email,
          fullName: user.fullName,

          roles: user.roles,
          accountType: user.accountType,
          organizationId: user.organizationId,
          organizationName: user.organizationName,
          permissions: user.permissions,
          isCompanyAdmin: user.isCompanyAdmin,
          profileCompletionStatus: user.profileCompletionStatus,
          isEmailVerified: user.isEmailVerified,
        },
        metadata: {
          ipAddress: req.ip || req.connection.remoteAddress,
          userAgent: req.get("User-Agent"),
          loginMethod: "email_verification",
        },
      });

      await session.save();

      logger.info("Email verified successfully", {
        userId: user.userId,
        email: user.email,
      });

      res.json({
        success: true,
        message: "Email verified successfully",
        data: {
          user: {
            userId: user.userId,
            email: user.email,
            fullName: user.fullName,

            roles: user.roles,
            accountType: user.accountType,
            organizationId: user.organizationId,
            organizationName: user.organizationName,
            permissions: user.permissions,
            isCompanyAdmin: user.isCompanyAdmin,
            profileCompletionStatus: user.profileCompletionStatus,
            isEmailVerified: user.isEmailVerified,
          },
          tokens: {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
          },
          sessionId: session.sessionId,
        },
      });
    } catch (error) {
      logger.error("Email verification failed:", error);
      next(error);
    }
  }

  async resendVerificationEmail(req, res, next) {
    try {
      const { email } = req.body;

      if (!email) {
        throw new ValidationError("Email is required");
      }

      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        return res.json({
          success: true,
          message:
            "If an account with that email exists, we have sent a verification email.",
        });
      }

      if (user.isEmailVerified) {
        return res.json({
          success: true,
          message: "Email is already verified",
          data: {
            isEmailVerified: true,
          },
        });
      }

      const verificationCode = this.generateVerificationCode();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      user.emailVerificationToken = verificationCode;
      user.emailVerificationExpires = expiresAt;
      await user.save();

      try {
        if (this.eventBus) {
          await this.eventBus.publish(
            USER_EVENTS.USER_EMAIL_VERIFICATION_RESENT,
            {
              userId: user.userId,
              email: user.email,
              fullName: user.fullName,

              newVerificationCode: verificationCode,
              newExpiresAt: expiresAt.toISOString(),
              previousAttempts: 0,
              requestedBy: "user",
              correlationId: req.correlationId,
            }
          );
        }
      } catch (eventError) {
        logger.error(
          "Failed to publish email verification resent event:",
          eventError
        );
        throw new Error("Failed to send verification email");
      }

      logger.info("Verification email resent successfully", {
        userId: user.userId,
        email: user.email,
      });

      res.json({
        success: true,
        message:
          "If an account with that email exists, we have sent a verification email.",
      });
    } catch (error) {
      logger.error("Resend verification email failed:", error);
      next(error);
    }
  }

  async deleteAccount(req, res, next) {
    try {
      const { email } = req.body;
      if (!email) {
        throw new ValidationError("Email is required to delete account");
      }
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        throw new NotFoundError("User not found");
      }

      await UserSession.revokeAllUserSessions(
        user.userId,
        user.userId,
        "account_deletion"
      );

      await User.deleteOne({ userId: user.userId });
      logger.info("User account deleted successfully", {
        userId: user.userId,
        email: user.email,
      });
      res.json({
        success: true,
        message: "User account deleted successfully",
      });
    } catch (error) {
      logger.error("Delete account failed:", error);
      next(error);
    }
  }

  getDefaultPermissions(accountType) {
    const permissionMapping = {
      freemium: ["manage_company_profile", "manage_project"],
      developer: [
        "manage_project",
        "upload_documents",
        "view_reports",
        "api_access",
      ],
      consultant: ["manage_project", "upload_documents", "view_reports"],
      enterprise: [
        "manage_company_profile",
        "manage_company_roles",
        "manage_teams",
        "invite_users",
        "manage_company_users",
        "manage_project",
      ],
    };
    return permissionMapping[accountType] || ["manage_project"];
  }
}

module.exports = new JWTAuthController();
