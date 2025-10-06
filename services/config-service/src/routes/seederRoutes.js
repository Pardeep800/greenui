const express = require("express");
const seederController = require("../controllers/seederController");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const authenticate = require("../middlewares/authenticate");

const router = express.Router();

router.use(createQuickAuditSetup("config-service"));
router.use(authenticate);

router.post("/all", seederController.seedAll);

router.post("/countries", seederController.seedCountries);
router.post("/states", seederController.seedStates);
router.post("/cities", seederController.seedCities);

router.post("/categories", seederController.seedCategories);
router.post("/categories/if-empty", seederController.seedCategoriesIfEmpty);
router.get("/categories/stats", seederController.getCategoryStats);

router.get("/status", seederController.getStatus);

router.delete("/all", seederController.clearAll);

module.exports = router;
