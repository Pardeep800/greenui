const express = require("express");
const categoryController = require("../controllers/categoryController");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const authenticate = require("../middlewares/authenticate");
const rateLimiter = require("../middlewares/rateLimiter");
const validate = require("../middlewares/validate");
const uploadMiddleware = require("../middlewares/upload");
const { rateLimits } = require("@leed-ai/utils");
const { categoryValidation } = require("../schemas/categorySchemas");

const router = express.Router();

router.use(createQuickAuditSetup("config-service"));
// router.use(authenticate);

console.log("config testing....!");

router.get(
  "/categories",
  rateLimiter(
    "get-categories",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.getCategories, "query"),
  categoryController.getCategories
);

router.get(
  "/categories/:categoryId",
  rateLimiter(
    "get-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.categoryParams, "params"),
  categoryController.getCategory
);

router.post(
  "/categories",
  rateLimiter(
    "create-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.createCategory, "body"),
  categoryController.createCategory
);

router.put(
  "/categories/:categoryId",
  rateLimiter(
    "update-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.categoryParams, "params"),
  validate(categoryValidation.updateCategory, "body"),
  categoryController.updateCategory
);

router.delete(
  "/categories/:categoryId",
  rateLimiter(
    "delete-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.categoryParams, "params"),
  categoryController.deleteCategory
);

router.get(
  "/categories/:categoryId/credits",
  rateLimiter(
    "get-credits-by-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.categoryParams, "params"),
  validate(categoryValidation.getCredits, "query"),
  categoryController.getCreditsByCategory
);

router.post(
  "/categories/:categoryId/credits",
  rateLimiter(
    "add-credit-to-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.categoryParams, "params"),
  validate(categoryValidation.addCredit, "body"),
  categoryController.addCreditToCategory
);

router.put(
  "/categories/:categoryId/credits/:creditId",
  rateLimiter(
    "update-credit-in-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.creditParams, "params"),
  validate(categoryValidation.updateCredit, "body"),
  categoryController.updateCreditInCategory
);

router.delete(
  "/categories/:categoryId/credits/:creditId",
  rateLimiter(
    "delete-credit-from-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.creditParams, "params"),
  categoryController.deleteCreditFromCategory
);

router.put(
  "/categories/:categoryId/credits/:creditId/samples",
  rateLimiter(
    "update-credit-samples",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.creditParams, "params"),
  (req, res, next) => {
    if (req.headers["content-type"]?.includes("multipart/form-data")) {
      uploadMiddleware.multiple("files[]", 10)(req, res, (err) => {
        if (err) {
          return next(err);
        }
        req.isMultipart = true;
        next();
      });
    } else {
      req.isMultipart = false;
      next();
    }
  },
  (req, res, next) => {
    if (req.isMultipart) {
      validate(categoryValidation.updateSamplesMultipart, "body")(
        req,
        res,
        next
      );
    } else {
      validate(categoryValidation.updateSamples, "body")(req, res, next);
    }
  },
  categoryController.updateCreditSamples
);

router.delete(
  "/categories/:categoryId/credits/:creditId/samples/:sampleIndex",
  rateLimiter(
    "delete-credit-sample",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.sampleDeleteParams, "params"),
  categoryController.deleteCreditSample
);

router.get(
  "/credits",
  rateLimiter(
    "get-all-credits",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(categoryValidation.getCredits, "query"),
  categoryController.getAllCredits
);

module.exports = router;
