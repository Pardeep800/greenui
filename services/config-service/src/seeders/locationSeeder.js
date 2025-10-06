const fs = require("fs").promises;
const path = require("path");
const Logger = require("@leed-ai/logger");
const Country = require("../models/Country");
const State = require("../models/State");
const City = require("../models/City");

const logger = new Logger("location-seeder");

class LocationSeeder {
  constructor() {
    this.dataPath = path.join(__dirname, "../data/json");
  }

  async seedCountries() {
    try {
      logger.info("Starting countries seeding...");

      const countriesData = await fs.readFile(
        path.join(this.dataPath, "countries.json"),
        "utf8"
      );
      const countries = JSON.parse(countriesData);

      // Clear existing countries
      await Country.deleteMany({});
      logger.info("Cleared existing countries");

      // Insert countries in batches
      const batchSize = 100;
      let insertedCount = 0;

      for (let i = 0; i < countries.length; i += batchSize) {
        const batch = countries.slice(i, i + batchSize);
        await Country.insertMany(batch);
        insertedCount += batch.length;
        logger.info(`Inserted ${insertedCount}/${countries.length} countries`);
      }

      logger.info(`Successfully seeded ${insertedCount} countries`);
      return insertedCount;
    } catch (error) {
      logger.error("Error seeding countries:", error);
      throw error;
    }
  }

  async seedStates() {
    try {
      logger.info("Starting states seeding...");

      const statesData = await fs.readFile(
        path.join(this.dataPath, "states.json"),
        "utf8"
      );
      const states = JSON.parse(statesData);

      // Clear existing states
      await State.deleteMany({});
      logger.info("Cleared existing states");

      // Insert states in batches
      const batchSize = 500;
      let insertedCount = 0;

      for (let i = 0; i < states.length; i += batchSize) {
        const batch = states.slice(i, i + batchSize);
        await State.insertMany(batch);
        insertedCount += batch.length;
        logger.info(`Inserted ${insertedCount}/${states.length} states`);
      }

      logger.info(`Successfully seeded ${insertedCount} states`);
      return insertedCount;
    } catch (error) {
      logger.error("Error seeding states:", error);
      throw error;
    }
  }

  async seedCities() {
    try {
      logger.info("Starting cities seeding...");

      const citiesData = await fs.readFile(
        path.join(this.dataPath, "cities.json"),
        "utf8"
      );
      const cities = JSON.parse(citiesData);

      // Clear existing cities
      await City.deleteMany({});
      logger.info("Cleared existing cities");

      // Insert cities in batches (smaller batch size due to large data)
      const batchSize = 1000;
      let insertedCount = 0;

      for (let i = 0; i < cities.length; i += batchSize) {
        const batch = cities.slice(i, i + batchSize);
        await City.insertMany(batch);
        insertedCount += batch.length;
        logger.info(`Inserted ${insertedCount}/${cities.length} cities`);
      }

      logger.info(`Successfully seeded ${insertedCount} cities`);
      return insertedCount;
    } catch (error) {
      logger.error("Error seeding cities:", error);
      throw error;
    }
  }

  async seedAll() {
    try {
      logger.info("Starting complete location data seeding...");
      const startTime = Date.now();

      // Check if data files exist
      const requiredFiles = ["countries.json", "states.json", "cities.json"];
      for (const file of requiredFiles) {
        const filePath = path.join(this.dataPath, file);
        try {
          await fs.access(filePath);
        } catch (error) {
          throw new Error(
            `Required data file not found: ${filePath}. Please download from GitHub repository.`
          );
        }
      }

      // Seed in order: countries -> states -> cities
      const countriesCount = await this.seedCountries();
      const statesCount = await this.seedStates();
      const citiesCount = await this.seedCities();

      const endTime = Date.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);

      logger.info(`Location data seeding completed successfully!`);
      logger.info(
        `Countries: ${countriesCount}, States: ${statesCount}, Cities: ${citiesCount}`
      );
      logger.info(`Total time: ${duration} seconds`);

      return {
        success: true,
        countries: countriesCount,
        states: statesCount,
        cities: citiesCount,
        duration: `${duration}s`,
      };
    } catch (error) {
      logger.error("Error in complete seeding:", error);
      throw error;
    }
  }

  async getStatus() {
    try {
      const [countriesCount, statesCount, citiesCount] = await Promise.all([
        Country.countDocuments(),
        State.countDocuments(),
        City.countDocuments(),
      ]);

      return {
        countries: countriesCount,
        states: statesCount,
        cities: citiesCount,
        total: countriesCount + statesCount + citiesCount,
      };
    } catch (error) {
      logger.error("Error getting seeder status:", error);
      throw error;
    }
  }

  async clearAll() {
    try {
      logger.info("Clearing all location data...");

      await Promise.all([
        Country.deleteMany({}),
        State.deleteMany({}),
        City.deleteMany({}),
      ]);

      logger.info("All location data cleared successfully");
      return { success: true, message: "All location data cleared" };
    } catch (error) {
      logger.error("Error clearing location data:", error);
      throw error;
    }
  }
}

module.exports = new LocationSeeder();
