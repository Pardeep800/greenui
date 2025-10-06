const Category = require("../models/Category");
const Logger = require("@leed-ai/logger");
const {
  NotFoundError,
  InternalServerError,
  ErrorCodes,
} = require("@leed-ai/errors");
const { LEED_CREDIT_DATABASE } = require("@leed-ai/utils");

const logger = new Logger("leed-credits-controller");

// Helper function to get category name
function getCategoryName(categoryCode) {
  const categoryMap = {
    IP: "Integrative Process",
    LT: "Location and Transportation",
    SS: "Sustainable Sites",
    WE: "Water Efficiency",
    EA: "Energy and Atmosphere",
    MR: "Materials and Resources",
    IEQ: "Indoor Environmental Quality",
    IN: "Innovation",
    RP: "Regional Priority",
  };

  return categoryMap[categoryCode] || categoryCode;
}

const leedCreditsController = {
  getCategoryName,

  async getLeedCredits(req, res) {
    try {
      const {
        leedVersion = "v4",
        category,
        type,
        enabled = true,
        page = 1,
        limit = 50,
        search,
      } = req.query;

      logger.info("Fetching LEED credits", {
        leedVersion,
        category,
        type,
        enabled,
        page,
        limit,
        search,
      });

      // Build aggregation pipeline
      const pipeline = [
        { $unwind: "$credits" },
        {
          $match: {
            "credits.leedVersion": leedVersion,
            "credits.enabled": enabled,
            ...(category && { "credits.category": category.toUpperCase() }),
            ...(type && { "credits.type": type }),
            ...(search && {
              $or: [
                { "credits.creditName": { $regex: search, $options: "i" } },
                { "credits.creditCode": { $regex: search, $options: "i" } },
              ],
            }),
          },
        },
        {
          $project: {
            creditCode: "$credits.creditCode",
            creditName: "$credits.creditName",
            category: "$credits.category",
            type: "$credits.type",
            maxPoints: "$credits.maxPoints",
            isRequired: "$credits.isRequired",
            leedVersion: "$credits.leedVersion",
            enabled: "$credits.enabled",
            stage: "$credits.stage",
            priority: "$credits.priority",
          },
        },
        { $sort: { category: 1, creditCode: 1 } },
      ];

      // Add pagination
      const skip = (page - 1) * limit;
      pipeline.push({ $skip: skip }, { $limit: parseInt(limit) });

      const credits = await Category.aggregate(pipeline);

      // Get total count for pagination
      const countPipeline = [
        { $unwind: "$credits" },
        {
          $match: {
            "credits.leedVersion": leedVersion,
            "credits.enabled": enabled,
            ...(category && { "credits.category": category.toUpperCase() }),
            ...(type && { "credits.type": type }),
            ...(search && {
              $or: [
                { "credits.creditName": { $regex: search, $options: "i" } },
                { "credits.creditCode": { $regex: search, $options: "i" } },
              ],
            }),
          },
        },
        { $count: "total" },
      ];

      const countResult = await Category.aggregate(countPipeline);
      const totalCredits = countResult[0]?.total || 0;

      logger.info("LEED credits fetched successfully", {
        totalCredits,
        returnedCredits: credits.length,
      });

      res.status(200).json({
        success: true,
        data: credits,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          totalItems: totalCredits,
          totalPages: Math.ceil(totalCredits / limit),
          hasNextPage: page * limit < totalCredits,
          hasPrevPage: page > 1,
        },
      });
    } catch (error) {
      logger.error("Error fetching LEED credits:", error);
      res.status(500).json({
        success: false,
        error: new InternalServerError("Failed to fetch LEED credits"),
      });
    }
  },

  async getLeedCredit(req, res) {
    try {
      const { creditCode } = req.params;

      logger.info("Fetching LEED credit by code", { creditCode });

      const result = await Category.aggregate([
        { $unwind: "$credits" },
        {
          $match: {
            "credits.creditCode": creditCode.toUpperCase(),
            "credits.enabled": true,
          },
        },
        {
          $project: {
            creditCode: "$credits.creditCode",
            creditName: "$credits.creditName",
            category: "$credits.category",
            type: "$credits.type",
            maxPoints: "$credits.maxPoints",
            isRequired: "$credits.isRequired",
            leedVersion: "$credits.leedVersion",
            enabled: "$credits.enabled",
            stage: "$credits.stage",
            priority: "$credits.priority",
          },
        },
      ]);

      if (!result || result.length === 0) {
        return res.status(404).json({
          success: false,
          error: new NotFoundError(`Credit with code ${creditCode} not found`),
        });
      }

      logger.info("LEED credit fetched successfully", { creditCode });

      res.status(200).json({
        success: true,
        data: result[0],
      });
    } catch (error) {
      logger.error("Error fetching LEED credit:", error);
      res.status(500).json({
        success: false,
        error: new InternalServerError("Failed to fetch LEED credit"),
      });
    }
  },

  async getLeedCreditsByCategory(req, res) {
    try {
      const { categoryCode } = req.params;

      logger.info("Fetching LEED credits by category", { categoryCode });

      const credits = await Category.aggregate([
        { $unwind: "$credits" },
        {
          $match: {
            "credits.category": categoryCode.toUpperCase(),
            "credits.enabled": true,
          },
        },
        {
          $project: {
            creditCode: "$credits.creditCode",
            creditName: "$credits.creditName",
            category: "$credits.category",
            type: "$credits.type",
            maxPoints: "$credits.maxPoints",
            isRequired: "$credits.isRequired",
            leedVersion: "$credits.leedVersion",
            enabled: "$credits.enabled",
            stage: "$credits.stage",
            priority: "$credits.priority",
          },
        },
        { $sort: { type: -1, creditCode: 1 } }, // Prerequisites first, then credits
      ]);

      logger.info("LEED credits by category fetched successfully", {
        categoryCode,
        count: credits.length,
      });

      res.status(200).json({
        success: true,
        data: credits,
      });
    } catch (error) {
      logger.error("Error fetching LEED credits by category:", error);
      res.status(500).json({
        success: false,
        error: new InternalServerError(
          "Failed to fetch LEED credits by category"
        ),
      });
    }
  },

  async seedLeedCredits(req, res) {
    try {
      logger.info("Starting LEED credits seeding process");

      // Group credits by category
      const categoriesMap = {};

      Object.values(LEED_CREDIT_DATABASE).forEach((credit) => {
        logger.debug("Processing credit:", {
          creditCode: credit.creditCode,
          category: credit.category,
          type: credit.type,
        });

        const categoryCode = credit.category;
        if (!categoriesMap[categoryCode]) {
          const categoryName = getCategoryName(categoryCode);
          logger.debug("Creating new category:", {
            categoryCode,
            categoryName,
          });

          categoriesMap[categoryCode] = {
            categoryCode,
            categoryName: categoryName,
            leedVersion: "v4",
            stage: "detailed",
            points: 0,
            priority: 0,
            enabled: true,
            credits: [],
          };
        }

        // Transform credit to match our schema
        const transformedCredit = {
          creditCode: credit.creditCode,
          creditName: credit.creditName,
          category: credit.category,
          type: credit.type,
          maxPoints: credit.maxPoints || 0,
          isRequired: credit.isRequired || false,
          leedVersion: "v4",
          points: credit.maxPoints || 0,
          priority: credit.type === "Prerequisite" ? 100 : 50,
          stage: "detailed",
          enabled: true,
        };

        logger.debug("Transformed credit:", transformedCredit);
        categoriesMap[categoryCode].credits.push(transformedCredit);
        categoriesMap[categoryCode].points += credit.maxPoints || 0;
      });

      // Clear existing data and insert new categories with credits
      await Category.deleteMany({});

      const categoriesToInsert = Object.values(categoriesMap);

      await Category.insertMany(categoriesToInsert);

      logger.info("LEED credits seeded successfully", {
        categoriesCount: categoriesToInsert.length,
        creditsCount: Object.keys(LEED_CREDIT_DATABASE).length,
      });
      res.status(200).json({
        success: true,
        message: "LEED credits seeded successfully",
        data: {
          categoriesSeeded: categoriesToInsert.length,
          creditsSeeded: Object.keys(LEED_CREDIT_DATABASE).length,
        },
      });
    } catch (error) {
      logger.error("Error seeding LEED credits:", error);
      res.status(500).json({
        success: false,
        error: new InternalServerError("Failed to seed LEED credits"),
      });
    }
  },
};

module.exports = leedCreditsController;
