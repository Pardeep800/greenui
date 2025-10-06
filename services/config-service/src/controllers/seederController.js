const Logger = require("@leed-ai/logger");
const { ValidationError } = require("@leed-ai/errors");
const locationSeeder = require("../seeders/locationSeeder");
const categorySeeder = require("../seeders/categorySeeder");

const logger = new Logger("seeder-controller");

class SeederController {
  async seedAll(req, res, next) {
    try {
      logger.info("Starting location data seeding via API...");

      const result = await locationSeeder.seedAll();

      res.json({
        success: true,
        message: "Location data seeded successfully",
        data: result,
      });
    } catch (error) {
      logger.error("Error in seed all operation:", error);
      throw new ValidationError("Seeding failed", 500);
    }
  }

  async seedCountries(req, res, next) {
    try {
      logger.info("Starting countries seeding via API...");

      const count = await locationSeeder.seedCountries();

      res.json({
        success: true,
        message: "Countries seeded successfully",
        data: { countries: count },
      });
    } catch (error) {
      logger.error("Error in seed countries operation:", error);
      throw new ValidationError("Seeding countries failed", 500);
    }
  }

  async seedStates(req, res, next) {
    try {
      logger.info("Starting states seeding via API...");

      const count = await locationSeeder.seedStates();

      res.json({
        success: true,
        message: "States seeded successfully",
        data: { states: count },
      });
    } catch (error) {
      logger.error("Error in seed states operation:", error);
      throw new ValidationError("Seeding states failed", 500);
    }
  }

  async seedCities(req, res, next) {
    try {
      logger.info("Starting cities seeding via API...");

      const count = await locationSeeder.seedCities();

      res.json({
        success: true,
        message: "Cities seeded successfully",
        data: { cities: count },
      });
    } catch (error) {
      logger.error("Error in seed cities operation:", error);
      throw new ValidationError("Seeding cities failed", 500);
    }
  }

  async getStatus(req, res, next) {
    try {
      const status = await locationSeeder.getStatus();

      res.json({
        success: true,
        data: status,
      });
    } catch (error) {
      logger.error("Error getting seeder status:", error);
      throw new ValidationError("Seeding failed", 500);
    }
  }

  async clearAll(req, res, next) {
    try {
      logger.info("Clearing all location data via API...");

      const result = await locationSeeder.clearAll();

      res.json({
        success: true,
        message: "All location data cleared successfully",
        data: result,
      });
    } catch (error) {
      logger.error("Error clearing location data:", error);
      throw new ValidationError("Seeding failed", 500);
    }
  }

  async seedCategories(req, res, next) {
    try {
      logger.info("Starting categories seeding via API...");

      const count = await categorySeeder.seedCategories();

      res.json({
        success: true,
        message: "Categories seeded successfully",
        data: { categories: count },
      });
    } catch (error) {
      logger.error("Error in seed categories operation:", error);
      throw new ValidationError("Seeding categories failed", 500);
    }
  }

  async seedCategoriesIfEmpty(req, res, next) {
    try {
      logger.info("Starting conditional categories seeding via API...");

      const count = await categorySeeder.seedCategoriesIfEmpty();

      res.json({
        success: true,
        message: "Categories seeding completed",
        data: { categories: count },
      });
    } catch (error) {
      logger.error("Error in conditional seed categories operation:", error);
      throw new ValidationError("Conditional seeding categories failed", 500);
    }
  }

  async getCategoryStats(req, res, next) {
    try {
      logger.info("Getting category statistics via API...");

      const stats = await categorySeeder.getStats();

      res.json({
        success: true,
        message: "Category statistics retrieved successfully",
        data: stats,
      });
    } catch (error) {
      logger.error("Error getting category statistics:", error);
      throw new ValidationError("Getting category statistics failed", 500);
    }
  }
}

module.exports = new SeederController();
