const mongoose = require("mongoose");
const axios = require("axios");

// Credit subdoc
const creditSchema = new mongoose.Schema(
  {
    points_targeted: { type: Number, default: 0, min: 0 },
    points_achieved: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

// scorecard: { [category]: { [credit]: creditSchema } }
const scorecardSchema = new mongoose.Schema(
  {
    projectId: { type: String, required: true, index: true, unique: true },
    organizationId: { type: String, required: true },
    scorecard: {
      type: Map,
      of: {
        type: Map,
        of: creditSchema,
      },
      default: () => new Map(),
    },
  },
  {
    timestamps: true,
    collection: "scorecards",
  }
);

// Explicit unique index safeguard (in addition to field `unique: true`)
scorecardSchema.index({ projectId: 1 }, { unique: true });

scorecardSchema.methods.summary = async function () {
  const out = { scorecard: {}, overall: { achieved: 0 } };

  // Fetch credit and category data from config service
  const configData = await this.fetchConfigData();
  const categoryNames = configData.categories;
  const creditNames = configData.credits;

  console.log('Scorecard summary - config data:', {
    categoryNamesCount: Object.keys(categoryNames).length,
    creditNamesCount: Object.keys(creditNames).length,
    sampleCategory: Object.keys(categoryNames)[0],
    sampleCredit: Object.keys(creditNames)[0]
  });

  for (const [catCode, catMap] of this.scorecard.entries()) {
    let catTargeted = 0;
    let catAchieved = 0;
    const credits = {};

    for (const [creditCode, credit] of catMap.entries()) {
      const targeted = Number(credit.points_targeted) || 0;
      const achieved = Number(credit.points_achieved) || 0;

      // Get credit information from config service
      const creditInfo = creditNames[creditCode] || {};

      console.log(`Processing credit ${creditCode}:`, {
        creditInfo,
        hasCreditInfo: !!creditInfo.creditName,
        creditName: credit.credit_name || creditInfo.creditName || creditCode,
        points: creditInfo.points || targeted
      });

      credits[creditCode] = {
        achieved,
        credit_name: credit.credit_name || creditInfo.creditName || creditCode,
        points: creditInfo.points || targeted
      };
      catTargeted += targeted;
      catAchieved += achieved;
    }

    out.scorecard[catCode] = {
      category_name: categoryNames[catCode] || catCode,
      achieved: catAchieved,
      credits
    };
    out.overall.achieved += catAchieved;
  }

  return out;
};


// Method to fetch credit and category data from config service
scorecardSchema.methods.fetchConfigData = async function () {
  try {
    const configServiceUrl = process.env.CONFIG_SERVICE_URL || 'http://localhost:3008';

    // Fetch categories
    const categoriesResponse = await axios.get(`${configServiceUrl}/categories?leedVersion=v4&stage=construction`);
    const categories = {};

    if (categoriesResponse.data.success && categoriesResponse.data.data) {
      categoriesResponse.data.data.forEach(category => {
        categories[category.categoryCode] = category.categoryName;
      });
    }

    // Fetch all credits
    const creditsResponse = await axios.get(`${configServiceUrl}/credits?limit=0&stage=construction`);
    const credits = {};

    if (creditsResponse.data.success && creditsResponse.data.data) {
      creditsResponse.data.data.forEach(credit => {
        credits[credit.creditCode] = {
          creditName: credit.creditName,
          points: credit.points,
          stage: credit.stage,
          enabled: credit.enabled,
          category: credit.category
        };
      });
    }

    console.log('Config service data fetched:', {
      categoriesCount: Object.keys(categories).length,
      creditsCount: Object.keys(credits).length,
      sampleCategory: Object.keys(categories)[0],
      sampleCredit: Object.keys(credits)[0]
    });

    return { categories, credits };
  } catch (error) {
    console.warn('Failed to fetch config data, using fallback:', error.message);

    // Fallback data
    return {
      categories: {
        'IEQ': 'Indoor Environmental Quality',
        'LT': 'Location & Transportation',
        'SS': 'Sustainable Sites',
        'WE': 'Water Efficiency',
        'EA': 'Energy & Atmosphere',
        'MR': 'Materials & Resources',
        'IN': 'Innovation',
        'GEN': 'General'
      },
      credits: {}
    };
  }
};


scorecardSchema.statics.getSummaryByProject = async function (projectId) {
  console.log("getSummaryByProject", projectId);
  const doc = await this.findOne({ projectId });
  return doc ? await doc.summary() : null;
};

scorecardSchema.statics.updateWithDeduplication = async function (
  projectId,
  scorecardData,
  options = {}
) {
  try {
    console.log("🔍 SCORECARD SIMPLE UPDATE:", {
      projectId,
      source: options.source,
      creditsToUpdate: Object.keys(scorecardData).reduce(
        (acc, cat) => acc + Object.keys(scorecardData[cat]).length,
        0
      ),
    });

    // Find existing document
    let existingDoc = await this.findOne({ projectId });

    if (!existingDoc) {
      console.log(`Creating new scorecard for project: ${projectId}`);

      // Convert plain object to Map structure
      const scorecardMap = new Map();
      Object.entries(scorecardData).forEach(([categoryCode, categoryData]) => {
        const categoryMap = new Map();
        Object.entries(categoryData).forEach(([creditCode, creditData]) => {
          categoryMap.set(creditCode, {
            points_targeted: creditData.points_targeted || 0,
            points_achieved: creditData.points_achieved || 0,
          });
        });
        scorecardMap.set(categoryCode, categoryMap);
      });

      return await this.create({
        projectId,
        organizationId: options.organizationId,
        scorecard: scorecardMap,
      });
    }

    // Simple direct update - just replace the values
    Object.entries(scorecardData).forEach(([categoryCode, categoryData]) => {
      if (!existingDoc.scorecard.has(categoryCode)) {
        existingDoc.scorecard.set(categoryCode, new Map());
      }

      const existingCategory = existingDoc.scorecard.get(categoryCode);

      Object.entries(categoryData).forEach(([creditCode, creditData]) => {
        const newTargeted = creditData.points_targeted || 0;
        const newAchieved = creditData.points_achieved || 0;

        existingCategory.set(creditCode, {
          points_targeted: newTargeted,
          points_achieved: newAchieved,
        });
      });
    });

    // Ensure organizationId is set when updating existing document
    if (options.organizationId && !existingDoc.organizationId) {
      existingDoc.organizationId = options.organizationId;
    }

    await existingDoc.save();
    console.log(`✅ Simple scorecard scorecardData`, scorecardData);
    return existingDoc;
  } catch (error) {
    console.error("Error updating scorecard:", error);
    throw error;
  }
};

scorecardSchema.statics.getPrerequisitesStatus = async function (projectId) {
  const doc = await this.findOne({ projectId });
  if (!doc) return null;

  const prerequisites = {
    total: 0,
    passed: 0,
    failed: 0,
    details: [],
  };

  for (const [catCode, catMap] of doc.scorecard.entries()) {
    for (const [creditCode, credit] of catMap.entries()) {
      // Check if it's a prerequisite (typically contains 'prereq' or 'PR')
      if (
        creditCode.toLowerCase().includes("prereq") ||
        creditCode.toLowerCase().includes("pr")
      ) {
        prerequisites.total++;
        const achieved = Number(credit.points_achieved) || 0;
        const targeted = Number(credit.points_targeted) || 0;

        if (achieved > 0) {
          prerequisites.passed++;
        } else {
          prerequisites.failed++;
        }

        prerequisites.details.push({
          category: catCode,
          credit: creditCode,
          targeted,
          achieved,
          status: achieved > 0 ? "passed" : "failed",
        });
      }
    }
  }

  return prerequisites;
};

scorecardSchema.statics.getOverallStatus = async function (projectId) {
  const doc = await this.findOne({ projectId });
  if (!doc) return null;

  const summary = doc.summary();
  const prerequisites = await this.getPrerequisitesStatus(projectId);

  return {
    projectId,
    summary,
    prerequisites,
    certificationLevel: this.determineCertificationLevel(
      summary.overall.achieved
    ),
    lastUpdated: doc.updatedAt,
  };
};

scorecardSchema.statics.determineCertificationLevel = function (points) {
  if (points >= 80) return "Platinum";
  if (points >= 60) return "Gold";
  if (points >= 50) return "Silver";
  if (points >= 40) return "Certified";
  return "Not Certified";
};

module.exports = mongoose.model("Scorecard", scorecardSchema);
