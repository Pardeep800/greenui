const express = require("express");
const locationController = require("../controllers/locationController");
const { createQuickAuditSetup } = require("@leed-ai/event-bus");
const authenticate = require("../middlewares/authenticate");
const rateLimiter = require("../middlewares/rateLimiter");
const { rateLimits } = require("@leed-ai/utils");

const router = express.Router();

router.use(createQuickAuditSetup("config-service"));


router.get(
  "/countries",
  rateLimiter(
    "get-countries",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  locationController.getCountries
); // ok

router.get(
  "/countries/:identifier",
  rateLimiter(
    "get-country",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  locationController.getCountry
);

// router.use(authenticate);
router.get(
  "/countries/:countryId/states",
  rateLimiter(
    "get-states",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  locationController.getStatesByCountry
);

router.get(
  "/states/:identifier",
  rateLimiter(
    "get-state",
    rateLimits.basic.maxRequests,
    rateLimits.basic.windowMs
  ),
  locationController.getState
);

router.get("/states/:stateId/cities", locationController.getCitiesByState);

router.get(
  "/countries/:countryId/cities",
  locationController.getCitiesByCountry
);

router.get("/cities/:cityId", locationController.getCity);
router.get("/search", locationController.searchLocations);

// Get cities by state and country code
router.get(
  "/cities/getCitiesByStateCountry/:stateId/:countryCode",
  locationController.getCitiesByStateAndCountry
);

module.exports = router;
