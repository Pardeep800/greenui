const express = require("express");
const userController = require("../controllers/userController");
const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const {
  registerSchema,
  verifyOTPSchema,
  resendOTPSchema,
  loginSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  verifyTokenSchema,
  logoutSchema,
  forgotPasswordSchema,
  changePasswordSchema,
  verifyEmailSchema,
  resendVerificationEmailSchema,
  updateProfileSchema,
} = require("../schemas/authSchemas");
const { rateLimits } = require("@leed-ai/utils");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");

const router = express.Router();

router.use(createQuickAuditSetup("auth-service"));

router.post(
  "/register",
  rateLimiter(
    "register",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(registerSchema),
  userController.register
);

router.post(
  "/verify-otp",
  rateLimiter(
    "verify-otp",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ), // 10 attempts per 15 minutes
  validate(verifyOTPSchema),
  userController.verifyEmailOTP
);

router.post(
  "/resend-otp",
  rateLimiter(
    "resend-otp",
    rateLimits.resendOtp.maxRequests,
    rateLimits.resendOtp.windowMs
  ), // 3 attempts per hour
  validate(resendOTPSchema),
  userController.resendOTP
);

router.post(
  "/login",
  rateLimiter("login", rateLimits.basic.maxRequests, rateLimits.basic.windowMs), // 10 attempts per 15 minutes
  validate(loginSchema),
  userController.login
);

router.post(
  "/refresh-token",
  rateLimiter(
    "refresh",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ), // 20 attempts per 15 minutes
  validate(refreshTokenSchema),
  userController.refreshToken
);

router.post(
  "/verify-token",
  validate(verifyTokenSchema),
  userController.verifyToken
);

router.post(
  "/forgot-password",
  rateLimiter(
    "forgot-password",
    rateLimits.resendOtp.maxRequests,
    rateLimits.resendOtp.windowMs
  ), // 3 attempts per hour
  validate(forgotPasswordSchema),
  userController.forgotPassword
);

router.post(
  "/reset-password",
  rateLimiter(
    "reset-password",
    rateLimits.resendOtp.maxRequests,
    rateLimits.resendOtp.windowMs
  ), // 3 attempts per hour
  validate(resetPasswordSchema),
  userController.resetPassword
);

router.post(
  "/verify-email",
  rateLimiter(
    "verify-email",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ), // 10 attempts per 15 minutes
  validate(verifyEmailSchema),
  userController.verifyEmail
);

router.post(
  "/resend-verification-email",
  rateLimiter(
    "resend-verification",
    rateLimits.resendOtp.maxRequests,
    rateLimits.resendOtp.windowMs
  ), // 3 attempts per hour
  validate(resendVerificationEmailSchema),
  userController.resendVerificationEmail
);

router.get("/health", userController.healthCheck);

// Protected routes (authentication required)

router.post(
  "/logout",
  authenticate,
  rateLimiter(
    "logout",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(logoutSchema),
  userController.logout
);

router.post("/logout-all", authenticate, userController.logoutAll);

router.get("/me", authenticate, userController.me);

router.get(
  "/get-all-users",
  authenticate,
  rateLimiter(
    "logout",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  userController.getAllUsers
);

router.post(
  "/change-password",
  authenticate,
  validate(changePasswordSchema),
  userController.changePassword
);

router.put(
  "/profile",
  authenticate,
  rateLimiter(
    "update-profile",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(updateProfileSchema),
  userController.updateProfile
);

router.post(
  "/delete-account",
  // authenticate,  // Temporarily disabled for testing
  userController.deleteAccount
);

module.exports = router;
