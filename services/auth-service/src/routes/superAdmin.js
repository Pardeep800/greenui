const express = require("express");
const SuperAdminController = require("../controllers/superAdminController");
const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const rateLimiter = require("../middleware/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");
const {
  promoteUserSchema,
  demoteUserSchema,
  generateHeadersSchema,
  updateUserSchema,
  deleteUserSchema,
} = require("../schemas/superAdminSchemas");

const router = express.Router();

// router.post(
//   "/generate-headers",
//   validate(generateHeadersSchema),
//   SuperAdminController.generateHeaders
// );

router.use(authenticate);

router.use(
  rateLimiter(
    "super-admin-operations",
    rateLimits.superAdmin.maxRequests,
    rateLimits.superAdmin.windowMs
    // 100, // For testing
    // 60 * 60 * 1000 // 1 hour
  )
);

router.post(
  "/promote",
  validate(promoteUserSchema),
  SuperAdminController.promoteToSuperAdmin
);

router.post(
  "/demote",
  validate(demoteUserSchema),
  SuperAdminController.demoteFromSuperAdmin
);

router.get("/list", SuperAdminController.listSuperAdmins);

router.get("/users", SuperAdminController.getAllUsers);

router.put(
  "/users/:userId",
  validate(updateUserSchema),
  SuperAdminController.updateUser
);

router.delete(
  "/users/:userId",
  validate(deleteUserSchema),
  SuperAdminController.deleteUser
);

router.get("/system-health", SuperAdminController.getSystemHealth);

// router.use((error, req, res, next) => {
//   // Handle ValidationError (either by name or instanceof)
//   if (
//     error.name === "ValidationError" ||
//     error.constructor.name === "ValidationError" ||
//     error.message.includes("User is already") ||
//     error.message.includes("User is not") ||
//     error.message.includes("cannot demote yourself")
//   ) {
//     return res.status(400).json({
//       success: false,
//       error: {
//         message: error.message,
//         code: "VALIDATION_ERROR",
//       },
//     });
//   }

//   // Handle AuthorizationError (either by name or instanceof)
//   if (
//     error.name === "AuthorizationError" ||
//     error.constructor.name === "AuthorizationError" ||
//     error.message.includes("authentication") ||
//     error.message.includes("access required")
//   ) {
//     return res.status(403).json({
//       success: false,
//       error: {
//         message: error.message,
//         code: "AUTHORIZATION_ERROR",
//       },
//     });
//   }

//   // Handle NotFoundError (either by name or instanceof)
//   if (
//     error.name === "NotFoundError" ||
//     error.constructor.name === "NotFoundError" ||
//     error.message.includes("not found")
//   ) {
//     return res.status(404).json({
//       success: false,
//       error: {
//         message: error.message,
//         code: "NOT_FOUND_ERROR",
//       },
//     });
//   }

//   // Log the error for debugging
//   console.error("Unhandled super admin error:", {
//     name: error.name,
//     constructor: error.constructor.name,
//     message: error.message,
//     stack: error.stack,
//   });

//   res.status(500).json({
//     success: false,
//     error: {
//       message: "Internal server error",
//       code: "INTERNAL_SERVER_ERROR",
//     },
//   });
// });

module.exports = router;
