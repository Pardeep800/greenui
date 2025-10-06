const Logger = require("@leed-ai/logger");
const { serviceCommunicator } = require("@leed-ai/event-bus");

const logger = new Logger("dynamic-credit-service");
const { LEED_CREDIT_DATABASE } = require("@leed-ai/utils");

class DynamicCreditService {
  constructor() {
    this.cacheTimeout = parseInt(process.env.CREDIT_CACHE_TIMEOUT) || 300000; // 5 minutes
    this.cache = new Map();
    this.lastCacheUpdate = null;

    logger.info("DynamicCreditService initialized", {
      cacheTimeout: this.cacheTimeout,
    });

    // Fallback to static database
    this.staticDatabase = null;
    try {
      this.staticDatabase = LEED_CREDIT_DATABASE;
      logger.info("Static LEED credit database loaded as fallback");
    } catch (error) {
      logger.error("Failed to load static LEED credit database:", error);
    }
  }

  async getCreditInfo(creditCode) {
    try {
      // Early return for invalid credit codes
      if (!creditCode || creditCode === "UNKNOWN" || creditCode === "unknown") {
        logger.debug(`Skipping credit lookup for invalid code: ${creditCode}`);
        return null;
      }

      // Check cache first
      if (this.isCacheValid() && this.cache.has(creditCode)) {
        logger.debug(`Credit info for ${creditCode} served from cache`);
        return this.cache.get(creditCode);
      }

      // Try to fetch from config service
      const creditInfo = await this.fetchCreditFromService(creditCode);
      if (creditInfo) {
        this.cache.set(creditCode, creditInfo);
        return creditInfo;
      }

      // Fallback to static database
      return this.getCreditFromStatic(creditCode);
    } catch (error) {
      logger.warn(
        `Failed to get credit info for ${creditCode}, using fallback:`,
        error.message
      );
      return this.getCreditFromStatic(creditCode);
    }
  }

  async getAllCredits() {
    try {
      // Check cache first
      if (this.isCacheValid() && this.cache.has("__ALL_CREDITS__")) {
        logger.debug("All credits served from cache");
        return this.cache.get("__ALL_CREDITS__");
      }

      // Try to fetch from config service
      const credits = await this.fetchAllCreditsFromService();
      if (credits && credits.length > 0) {
        // Cache individual credits and the full list
        const creditsMap = {};
        credits.forEach((credit) => {
          creditsMap[credit.creditCode] = credit;
          this.cache.set(credit.creditCode, credit);
        });

        this.cache.set("__ALL_CREDITS__", creditsMap);
        this.lastCacheUpdate = Date.now();

        logger.info(`Fetched ${credits.length} credits from config service`);
        return creditsMap;
      }

      // Fallback to static database
      return this.getAllCreditsFromStatic();
    } catch (error) {
      logger.warn(
        "Failed to get all credits from service, using fallback:",
        error.message
      );
      return this.getAllCreditsFromStatic();
    }
  }

  async fetchCreditFromService(creditCode) {
    try {
      // Skip fetching for invalid or placeholder credit codes
      if (!creditCode || creditCode === "UNKNOWN" || creditCode === "unknown") {
        logger.debug(
          `Skipping service fetch for invalid credit code: ${creditCode}`
        );
        return null;
      }

      logger.debug(`Fetching credit ${creditCode} from config service`);

      const response = await serviceCommunicator.get({
        service: "config-service",
        endpoint: `/leed-credits/${creditCode}`,
        timeout: 5000,
      });

      if (
        response.success &&
        response.data &&
        response.data.success &&
        response.data.data
      ) {
        const credit = response.data.data;
        logger.debug(`Successfully fetched credit ${creditCode} from service`);

        // Transform to match expected format
        return {
          creditCode: credit.creditCode,
          creditName: credit.creditName,
          category: credit.category,
          type: credit.type,
          maxPoints: credit.maxPoints,
          isRequired: credit.isRequired,
        };
      }

      logger.warn(`Credit ${creditCode} not found in config service`);
      return null;
    } catch (error) {
      if (error.response?.status === 404) {
        logger.debug(`Credit ${creditCode} not found in config service (404)`);
        return null;
      }

      logger.error(`Error fetching credit ${creditCode} from service:`, {
        message: error.message,
        status: error.response?.status,
      });
      throw error;
    }
  }

  async fetchAllCreditsFromService() {
    try {
      logger.debug("Fetching all credits from config service");

      const response = await serviceCommunicator.get({
        service: "config-service",
        endpoint: "/leed-credits",
        params: { limit: 1000 },
        timeout: 10000,
      });

      if (
        response.success &&
        response.data &&
        response.data.success &&
        response.data.data
      ) {
        const credits = response.data.data;
        logger.info(
          `Successfully fetched ${credits.length} credits from service`
        );

        // Transform to match expected format
        return credits.map((credit) => ({
          creditCode: credit.creditCode,
          creditName: credit.creditName,
          category: credit.category,
          type: credit.type,
          maxPoints: credit.maxPoints,
          isRequired: credit.isRequired,
        }));
      }

      logger.warn("No credits found in config service response");
      return null;
    } catch (error) {
      logger.error("Error fetching all credits from service:", {
        message: error.message,
        status: error.response?.status,
      });
      throw error;
    }
  }

  getCreditFromStatic(creditCode) {
    if (!this.staticDatabase) {
      logger.error("Static database not available and service fetch failed");
      return null;
    }

    // Skip lookup for invalid or placeholder credit codes
    if (!creditCode || creditCode === "UNKNOWN" || creditCode === "unknown") {
      logger.debug(
        `Skipping static lookup for invalid credit code: ${creditCode}`
      );
      return null;
    }

    const credit = this.staticDatabase[creditCode];
    if (credit) {
      logger.debug(`Credit ${creditCode} served from static fallback`);
      return credit;
    }

    logger.warn(`Credit ${creditCode} not found in static database`);
    return null;
  }

  getAllCreditsFromStatic() {
    if (!this.staticDatabase) {
      logger.error("Static database not available and service fetch failed");
      return {};
    }

    logger.info("Serving all credits from static fallback");
    return this.staticDatabase;
  }

  isCacheValid() {
    if (!this.lastCacheUpdate) {
      return false;
    }

    const now = Date.now();
    const cacheAge = now - this.lastCacheUpdate;
    return cacheAge < this.cacheTimeout;
  }

  clearCache() {
    this.cache.clear();
    this.lastCacheUpdate = null;
    logger.info("Credit cache cleared");
  }

  async seedConfigService() {
    try {
      logger.info("Seeding config service with LEED credits");

      const response = await serviceCommunicator.post({
        service: "config-service",
        endpoint: "/leed-credits/seed",
        payload: {},
        timeout: 30000,
      });

      if (response.success && response.data && response.data.success) {
        logger.info("Config service seeded successfully:", response.data.data);
        this.clearCache(); // Clear cache to force refresh
        return true;
      }

      logger.warn("Config service seeding failed:", response.data);
      return false;
    } catch (error) {
      logger.error("Error seeding config service:", {
        message: error.message,
        status: error.response?.status,
      });
      return false;
    }
  }
}

module.exports = DynamicCreditService;
