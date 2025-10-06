const Logger = require("@leed-ai/logger");
const Category = require("../models/Category");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("construction-credits-script");

async function addConstructionCredits() {
  try {
    logger.info("Starting to add missing construction stage credits...");

    // Find all categories and add missing construction credits
    const categories = await Category.find({});

    for (const category of categories) {
      const designCredits = category.credits.filter(
        (credit) => credit.stage === "design"
      );
      const existingConstructionCodes = category.credits
        .filter((credit) => credit.stage === "construction")
        .map((credit) => credit.category);

      const newConstructionCredits = [];

      for (const designCredit of designCredits) {
        // Check if this category already has construction credits
        const hasConstructionCredits = existingConstructionCodes.includes(
          designCredit.category
        );

        if (!hasConstructionCredits) {
          // Create construction stage version
          const constructionCredit = {
            creditId: uuidv4(),
            creditCode: designCredit.creditCode.replace(/^([A-Z]+)/, "$1CO"), // Add 'CO' for construction
            creditName: `${designCredit.creditName} (Construction Phase)`,
            leedVersion: designCredit.leedVersion || "v4",
            category: designCredit.category,
            type: designCredit.type,
            maxPoints: designCredit.maxPoints,
            isRequired: designCredit.isRequired,
            points: designCredit.points,
            defaultPoints: designCredit.defaultPoints,
            typologyConfigs: designCredit.typologyConfigs || [],
            priority: Math.min(designCredit.priority + 70, 99),
            stage: "construction",
            applicableFor: designCredit.applicableFor || "All",
            enabled: designCredit.enabled !== false,
            url: designCredit.url || null,
            aiEngine: designCredit.aiEngine || null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          newConstructionCredits.push(constructionCredit);
        }
      }

      if (newConstructionCredits.length > 0) {
        // Add new construction credits to the category
        category.credits.push(...newConstructionCredits);
        await category.save();

        logger.info(
          `Added ${newConstructionCredits.length} construction credits to category: ${category.categoryName} (${category.categoryCode})`
        );
      } else {
        logger.info(
          `Category ${category.categoryName} (${category.categoryCode}) already has construction credits or no design credits to convert`
        );
      }
    }

    logger.info("Successfully added missing construction stage credits");

    // Get stats
    const pipeline = [
      { $unwind: "$credits" },
      { $match: { "credits.stage": "construction" } },
      { $group: { _id: "$categoryCode", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ];

    const constructionStats = await Category.aggregate(pipeline);

    logger.info("Construction credits by category:");
    constructionStats.forEach((stat) => {
      logger.info(`${stat._id}: ${stat.count} credits`);
    });

    return constructionStats;
  } catch (error) {
    logger.error("Error adding construction credits:", error);
    throw error;
  }
}

module.exports = { addConstructionCredits };

// Run the script if called directly
if (require.main === module) {
  addConstructionCredits()
    .then(() => {
      logger.info("Script completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      logger.error("Script failed:", error);
      process.exit(1);
    });
}
