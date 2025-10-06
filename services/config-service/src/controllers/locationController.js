const Logger = require("@leed-ai/logger");
const Country = require("../models/Country");
const State = require("../models/State");
const City = require("../models/City");

const logger = new Logger("location-controller");

class LocationController {
  // Get all countries
  async getCountries(req, res, next) {
    try {
      const { page = 1, limit = 50, search } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      if (search) {
        query = {
          $or: [{ name: { $regex: search, $options: "i" } }],
        };
      }

      const [countries, total] = await Promise.all([
        Country.find(query)
          .select("id name phonecode iso2 iso3 capital currency region")
          .skip(skip)
          .limit(parseInt(limit))
          .sort({ name: 1 }),
        Country.countDocuments(query),
      ]);

      res.json({
        success: true,
        data: countries,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error("Error fetching countries:", error);
      next(error);
    }
  }

  // Get country by ID or code
  async getCountry(req, res, next) {
    console.log("Fetching country with identifier:", req.params.identifier);
    try {
      const { identifier } = req.params;

      let query = { id: parseInt(identifier) };

      const country = await Country.findOne(query);

      if (!country) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Country not found",
            code: "COUNTRY_NOT_FOUND",
          },
        });
      }

      res.json({
        success: true,
        data: country,
      });
    } catch (error) {
      logger.error("Error fetching country:", error);
      next(error);
    }
  }

  // Get states by country
  async getStatesByCountry(req, res, next) {
    try {
      const { countryId } = req.params;
      const { page = 1, limit = 1000, search } = req.query;
      const skip = (page - 1) * limit;

      let countryQuery = { id: parseInt(countryId) };

      const country = await Country.findOne(countryQuery);
      if (!country) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Country not found",
            code: "COUNTRY_NOT_FOUND",
          },
        });
      }

      let query = { country_id: country.id };
      if (search) {
        query.name = { $regex: search, $options: "i" };
      }

      const [states, total] = await Promise.all([
        State.find(query)
          .select(
            "id name state_code country_code country_name latitude longitude"
          )
          .skip(skip)
          .limit(parseInt(limit))
          .sort({ name: 1 }),
        State.countDocuments(query),
      ]);

      res.json({
        success: true,
        data: states,
        country: {
          id: country.id,
          name: country.name,
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error("Error fetching states:", error);
      next(error);
    }
  }

  // Get state by ID or code
  async getState(req, res, next) {
    try {
      const { identifier } = req.params;

      let query;
      if (isNaN(identifier)) {
        query = { state_code: identifier.toUpperCase() };
      } else {
        query = { id: parseInt(identifier) };
      }

      const state = await State.findOne(query);

      if (!state) {
        return res.status(404).json({
          success: false,
          error: {
            message: "State not found",
            code: "STATE_NOT_FOUND",
          },
        });
      }

      res.json({
        success: true,
        data: state,
      });
    } catch (error) {
      logger.error("Error fetching state:", error);
      next(error);
    }
  }

  // Get cities by state
  async getCitiesByState(req, res, next) {
    try {
      const { stateId } = req.params;
      const { page = 1, limit = 1000, search } = req.query;
      const skip = (page - 1) * limit;

      let stateQuery;
      if (isNaN(stateId)) {
        stateQuery = { state_code: stateId.toUpperCase() };
      } else {
        stateQuery = { id: parseInt(stateId) };
      }

      const state = await State.findOne(stateQuery);
      if (!state) {
        return res.status(404).json({
          success: false,
          error: {
            message: "State not found",
            code: "STATE_NOT_FOUND",
          },
        });
      }

      let query = { state_id: state.id };
      if (search) {
        query.name = { $regex: search, $options: "i" };
      }

      const [cities, total] = await Promise.all([
        City.find(query)
          .select(
            "id name state_code state_name country_code country_name latitude longitude"
          )
          .skip(skip)
          .limit(parseInt(limit))
          .sort({ name: 1 }),
        City.countDocuments(query),
      ]);

      res.json({
        success: true,
        data: cities,
        state: {
          id: state.id,
          name: state.name,
          state_code: state.state_code,
          country_name: state.country_name,
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error("Error fetching cities:", error);
      next(error);
    }
  }

  // Get cities by country
  async getCitiesByCountry(req, res, next) {
    try {
      const { countryId } = req.params;
      const { page = 1, limit = 1000, search } = req.query;
      const skip = (page - 1) * limit;

      let countryQuery = { id: parseInt(countryId) };

      const country = await Country.findOne(countryQuery);
      if (!country) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Country not found",
            code: "COUNTRY_NOT_FOUND",
          },
        });
      }

      let query = { country_id: country.id };
      if (search) {
        query.name = { $regex: search, $options: "i" };
      }

      const [cities, total] = await Promise.all([
        City.find(query)
          .select(
            "id name state_code state_name country_code country_name latitude longitude"
          )
          .skip(skip)
          .limit(parseInt(limit))
          .sort({ name: 1 }),
        City.countDocuments(query),
      ]);

      res.json({
        success: true,
        data: cities,
        country: {
          id: country.id,
          name: country.name,
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error("Error fetching cities by country:", error);
      next(error);
    }
  }

  // Get city by ID
  async getCity(req, res, next) {
    try {
      const { cityId } = req.params;

      const city = await City.findOne({ id: parseInt(cityId) });

      if (!city) {
        return res.status(404).json({
          success: false,
          error: {
            message: "City not found",
            code: "CITY_NOT_FOUND",
          },
        });
      }

      res.json({
        success: true,
        data: city,
      });
    } catch (error) {
      logger.error("Error fetching city:", error);
      next(error);
    }
  }

  // Get cities by state and country code
  async getCitiesByStateAndCountry(req, res, next) {
    try {
      const { stateId, countryCode } = req.params;
      const { page = 1, limit = 1000, search } = req.query;
      const skip = (page - 1) * limit;

      // Build state query
      let stateQuery;
      if (isNaN(stateId)) {
        stateQuery = { state_code: stateId.toUpperCase() };
      } else {
        stateQuery = { id: parseInt(stateId) };
      }

      // Find state - use findOne instead of find
      const state = await State.findOne(stateQuery);
      if (!state) {
        return res.status(404).json({
          success: false,
          error: {
            message: "State not found",
            code: "STATE_NOT_FOUND",
          },
        });
      }

      // Build country query - use parseInt for numeric countryCode
      let countryQuery;
      if (isNaN(countryCode)) {
        countryQuery = { iso2: countryCode.toUpperCase() };
      } else {
        countryQuery = { id: parseInt(countryCode) };
      }

      const country = await Country.findOne(countryQuery);
      if (!country) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Country not found",
            code: "COUNTRY_NOT_FOUND",
          },
        });
      }

      // Build cities query
      let query = {
        state_id: state.id,
        country_id: country.id,
      };
      if (search) {
        query.name = { $regex: search, $options: "i" };
      }

      const [cities, total] = await Promise.all([
        City.find(query)
          .select(
            "id name state_code state_name country_code country_name latitude longitude"
          )
          .skip(skip)
          .limit(parseInt(limit))
          .sort({ name: 1 }),
        City.countDocuments(query),
      ]);

      res.json({
        success: true,
        data: cities,
        state: {
          id: state.id,
          name: state.name,
          state_code: state.state_code,
          country_name: state.country_name,
        },
        country: {
          id: country.id,
          name: country.name,
          country_code: country.country_code,
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error("Error fetching cities by state and country:", error);
      next(error);
    }
  }

  // Search across all locations
  async searchLocations(req, res, next) {
    try {
      const { q: query, type = "all", limit = 20 } = req.query;

      if (!query || query.length < 2) {
        return res.status(400).json({
          success: false,
          error: {
            message: "Search query must be at least 2 characters",
            code: "INVALID_SEARCH_QUERY",
          },
        });
      }

      const searchRegex = { $regex: query, $options: "i" };
      const results = {};

      if (type === "all" || type === "countries") {
        results.countries = await Country.find({
          $or: [{ name: searchRegex }],
        })
          .select("id name")
          .limit(parseInt(limit))
          .sort({ name: 1 });
      }

      if (type === "all" || type === "states") {
        results.states = await State.find({
          name: searchRegex,
        })
          .select("id name state_code country_name country_code")
          .limit(parseInt(limit))
          .sort({ name: 1 });
      }

      if (type === "all" || type === "cities") {
        results.cities = await City.find({
          name: searchRegex,
        })
          .select("id name state_name country_name country_code")
          .limit(parseInt(limit))
          .sort({ name: 1 });
      }

      res.json({
        success: true,
        data: results,
        query: query,
      });
    } catch (error) {
      logger.error("Error searching locations:", error);
      next(error);
    }
  }
}

module.exports = new LocationController();
