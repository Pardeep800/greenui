const express = require("express");
const leedCreditsController = require("../controllers/leedCreditsController");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const authenticate = require("../middlewares/authenticate");
const rateLimiter = require("../middlewares/rateLimiter");
const validate = require("../middlewares/validate");
const { rateLimits } = require("@leed-ai/utils");
const { leedCreditsValidation } = require("../schemas/leedCreditsSchemas");

const router = express.Router();

router.use(createQuickAuditSetup("config-service"));

router.get(
  "/leed-credits",
  rateLimiter(
    "get-leed-credits",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(leedCreditsValidation.getLeedCredits, "query"),
  leedCreditsController.getLeedCredits
);

router.get(
  "/leed-credits/:creditCode",
  rateLimiter(
    "get-leed-credit",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(leedCreditsValidation.getLeedCredit, "params"),
  leedCreditsController.getLeedCredit
);

router.get(
  "/leed-credits/category/:categoryCode",
  rateLimiter(
    "get-leed-credits-by-category",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  validate(leedCreditsValidation.getLeedCreditsByCategory, "params"),
  leedCreditsController.getLeedCreditsByCategory
);

router.post(
  "/leed-credits/seed",
  rateLimiter(
    "seed-leed-credits",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  leedCreditsController.seedLeedCredits
);

module.exports = router;
