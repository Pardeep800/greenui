const Logger = require("@leed-ai/logger");
const Category = require("../models/Category");
const {
  getCategoryTypologyConfigs,
  getCreditTypologyConfigs,
} = require("../utils/typologyConfigs");

const logger = new Logger("category-seeder");

class CategorySeeder {
  constructor() {
    this.sampleCategories = [
      {
        categoryName: "Integrative Process",
        categoryCode: "IP",
        stage: "design",
        priority: 1,
        enabled: true,
        credits: [
          {
            creditCode: "IPPR1",
            creditName: "Integrative Project Planning and Design",
            category: "IP",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 0,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IPCR1",
            creditName: "Integrative Process",
            category: "IP",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Location and Transportation",
        categoryCode: "LT",
        stage: "design",
        priority: 2,
        enabled: true,
        credits: [
          {
            creditCode: "LTCR1",
            creditName: "LEED for Neighborhood Development Location",
            category: "LT",
            type: "Credit",
            maxPoints: 15,
            isRequired: false,
            points: 15,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR2",
            creditName: "Sensitive Land Protection",
            category: "LT",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR3",
            creditName: "High Priority Site",
            category: "LT",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR4",
            creditName: "Surrounding Density and Diverse Uses",
            category: "LT",
            type: "Credit",
            maxPoints: 5,
            isRequired: false,
            points: 5,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR5",
            creditName: "Access to Quality Transit",
            category: "LT",
            type: "Credit",
            maxPoints: 4,
            isRequired: false,
            points: 4,
            priority: 5,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR6",
            creditName: "Bicycle Facilities",
            category: "LT",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 6,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR7",
            creditName: "Reduced Parking Footprint",
            category: "LT",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 7,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "LTCR8",
            creditName: "Green Vehicles",
            category: "LT",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 8,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Sustainable Sites",
        categoryCode: "SS",
        stage: "design",
        priority: 3,
        enabled: true,
        credits: [
          {
            creditCode: "SSPR1",
            creditName: "Construction Activity Pollution Prevention",
            category: "SS",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 1,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR1",
            creditName: "Site Assessment",
            category: "SS",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR2",
            creditName: "Site Development - Protect or Restore Habitat",
            category: "SS",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR3",
            creditName: "Open Space",
            category: "SS",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR4",
            creditName: "Rainwater Management",
            category: "SS",
            type: "Credit",
            maxPoints: 3,
            isRequired: false,
            points: 3,
            priority: 5,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR5",
            creditName: "Heat Island Reduction",
            category: "SS",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 6,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "SSCR6",
            creditName: "Light Pollution Reduction",
            category: "SS",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 7,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Water Efficiency",
        categoryCode: "WE",
        stage: "design",
        priority: 4,
        enabled: true,
        credits: [
          {
            creditCode: "WEPR1",
            creditName: "Outdoor Water Use Reduction",
            category: "WE",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WEPR2",
            creditName: "Indoor Water Use Reduction",
            category: "WE",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WEPR3",
            creditName: "Building-Level Water Metering",
            category: "WE",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WECR1",
            creditName: "Outdoor Water Use Reduction",
            category: "WE",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WECR2",
            creditName: "Indoor Water Use Reduction",
            category: "WE",
            type: "Credit",
            maxPoints: 6,
            isRequired: false,
            points: 6,
            priority: 5,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WECR3",
            creditName: "Cooling Tower Water Use",
            category: "WE",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 6,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "WECR4",
            creditName: "Water Metering",
            category: "WE",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 7,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Energy and Atmosphere",
        categoryCode: "EA",
        stage: "design",
        priority: 5,
        enabled: true,
        credits: [
          {
            creditCode: "EAPR1",
            creditName: "Fundamental Commissioning and Verification",
            category: "EA",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 1,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EAPR2",
            creditName: "Minimum Energy Performance",
            category: "EA",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EAPR3",
            creditName: "Minimum Energy Performance (2024 update)",
            category: "EA",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            isUpdate: 2024,
            url: null,
            enabled: true,
          },
          {
            creditCode: "EAPR4",
            creditName: "Building-Level Energy Metering",
            category: "EA",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EAPR5",
            creditName: "Fundamental Refrigerant Management",
            category: "EA",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 5,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR1",
            creditName: "Enhanced Commissioning",
            category: "EA",
            type: "Credit",
            maxPoints: 6,
            isRequired: false,
            points: 6,
            priority: 6,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR2",
            creditName: "Optimize Energy Performance",
            category: "EA",
            type: "Credit",
            maxPoints: 16,
            isRequired: false,
            points: 16,
            priority: 7,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR3",
            creditName: "Optimize Energy Performance (2024 update)",
            category: "EA",
            type: "Credit",
            maxPoints: 0,
            isRequired: false,
            points: 0,
            priority: 8,
            stage: "design",
            applicableFor: "All",
            isUpdate: 2024,
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR4",
            creditName: "Advanced Energy Metering",
            category: "EA",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 9,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR5",
            creditName: "Demand Response",
            category: "EA",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 10,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR6",
            creditName: "Renewable Energy Production",
            category: "EA",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 11,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR7",
            creditName: "Enhanced Refrigerant Management",
            category: "EA",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 12,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "EACR8",
            creditName: "Green Power and Carbon Offsets",
            category: "EA",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 13,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Materials and Resources",
        categoryCode: "MR",
        stage: "construction",
        priority: 6,
        enabled: true,
        credits: [
          {
            creditCode: "MRPR1",
            creditName: "Storage and Collection of Recyclables",
            category: "MR",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRPR2",
            creditName: "Construction and Demolition Waste Management Planning",
            category: "MR",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 2,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRCR1",
            creditName: "Building Life-Cycle Impact Reduction",
            category: "MR",
            type: "Credit",
            maxPoints: 5,
            isRequired: false,
            points: 5,
            priority: 3,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRCR2",
            creditName:
              "Building Product Disclosure and Optimization - Environmental Product Declarations",
            category: "MR",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 4,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRCR3",
            creditName:
              "Building Product Disclosure and Optimization - Sourcing of Raw Materials",
            category: "MR",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 5,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRCR4",
            creditName:
              "Building Product Disclosure and Optimization - Material Ingredients",
            category: "MR",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 6,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "MRCR5",
            creditName: "Construction and Demolition Waste Management",
            category: "MR",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 7,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Indoor Environmental Quality",
        categoryCode: "IEQ",
        stage: "design",
        priority: 7,
        enabled: true,
        credits: [
          {
            creditCode: "IEQPR1",
            creditName: "Minimum Indoor Air Quality Performance",
            category: "IEQ",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQPR2",
            creditName: "Environmental Tobacco Smoke Control",
            category: "IEQ",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQPR3",
            creditName: "IEQ Prerequisite: Minimum Acoustic Performance",
            category: "IEQ",
            type: "Prerequisite",
            maxPoints: 0,
            isRequired: true,
            points: 0,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR1",
            creditName: "Enhanced Indoor Air Quality Strategies",
            category: "IEQ",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR2",
            creditName: "Low-Emitting Materials",
            category: "IEQ",
            type: "Credit",
            maxPoints: 3,
            isRequired: false,
            points: 3,
            priority: 5,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR3",
            creditName: "Construction Indoor Air Quality Management Plan",
            category: "IEQ",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 6,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR4",
            creditName: "Indoor Air Quality Assessment",
            category: "IEQ",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 7,
            stage: "construction",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR5",
            creditName: "Thermal Comfort",
            category: "IEQ",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 8,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR6",
            creditName: "Interior Lighting",
            category: "IEQ",
            type: "Credit",
            maxPoints: 2,
            isRequired: false,
            points: 2,
            priority: 9,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR7",
            creditName: "Daylight",
            category: "IEQ",
            type: "Credit",
            maxPoints: 3,
            isRequired: false,
            points: 3,
            priority: 10,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR8",
            creditName: "Quality Views",
            category: "IEQ",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 11,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "IEQCR9",
            creditName: "Acoustic Performance",
            category: "IEQ",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 12,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Innovation",
        categoryCode: "IN",
        stage: "design",
        priority: 8,
        enabled: true,
        credits: [
          {
            creditCode: "INCR1",
            creditName: "Innovation",
            category: "IN",
            type: "Credit",
            maxPoints: 5,
            isRequired: false,
            points: 5,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "INCR2",
            creditName: "LEED Accredited Professional",
            category: "IN",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
      {
        categoryName: "Regional Priority",
        categoryCode: "RP",
        stage: "design",
        priority: 9,
        enabled: true,
        credits: [
          {
            creditCode: "RPCR1",
            creditName: "Regional Priority",
            category: "RP",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 1,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "RPCR2",
            creditName: "Regional Priority",
            category: "RP",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 2,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "RPCR3",
            creditName: "Regional Priority",
            category: "RP",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 3,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
          {
            creditCode: "RPCR4",
            creditName: "Regional Priority",
            category: "RP",
            type: "Credit",
            maxPoints: 1,
            isRequired: false,
            points: 1,
            priority: 4,
            stage: "design",
            applicableFor: "All",
            url: null,
            enabled: true,
          },
        ],
      },
    ];
  }

  addCategoryPoints = (data, keyName = "points") => {
    if (data && Array.isArray(data)) {
      return data.map((category) => {
        let points = 0;
        if (category.credits && Array.isArray(category.credits)) {
          points = category.credits.reduce((total, credit) => {
            return total + (credit[keyName] || 0);
          }, 0);
        }
        return {
          ...category,
          [keyName]: points,
        };
      });
    }
    return data;
  };

  addTypologyConfigurations = (categories) => {
    return categories.map((category) => {
      const categoryTypologyConfigs = getCategoryTypologyConfigs(
        category.categoryCode
      );

      const creditsWithTypology = category.credits.map((credit) => {
        const creditTypologyConfigs = getCreditTypologyConfigs(
          credit.creditCode
        );
        return {
          ...credit,
          defaultPoints: credit.points,
          typologyConfigs: creditTypologyConfigs,
        };
      });

      return {
        ...category,
        defaultPoints: category.points || 0,
        typologyConfigs: categoryTypologyConfigs,
        credits: creditsWithTypology,
      };
    });
  };

  addDetailedStageCredits = (categories) => {
    return categories.map((category) => {
      const detailedCredits = [];

      category.credits.forEach((credit) => {
        if (credit.stage === "design") {
          const detailedCredit = {
            ...credit,
            creditCode: credit.creditCode,
            creditName: `${credit.creditName}`,
            stage: "detailed",
            priority: Math.min(credit.priority + 50, 99),
          };
          detailedCredits.push(detailedCredit);
        }
      });

      return {
        ...category,
        credits: [...category.credits, ...detailedCredits],
      };
    });
  };

  addConceptStageCredits = (categories) => {
    return categories.map((category) => {
      const conceptCredits = [];

      category.credits.forEach((credit) => {
        if (credit.stage === "design") {
          const conceptCredit = {
            ...credit,
            creditCode: credit.creditCode,
            creditName: `${credit.creditName}`,
            stage: "concept",
            priority: Math.min(credit.priority + 10, 99),
          };
          conceptCredits.push(conceptCredit);
        }
      });

      return {
        ...category,
        credits: [...category.credits, ...conceptCredits],
      };
    });
  };

  addSchematicStageCredits = (categories) => {
    return categories.map((category) => {
      const schematicCredits = [];

      category.credits.forEach((credit) => {
        if (credit.stage === "design") {
          const schematicCredit = {
            ...credit,
            creditCode: credit.creditCode,
            stage: "schematic",
            priority: Math.min(credit.priority + 30, 99),
          };
          schematicCredits.push(schematicCredit);
        }
      });

      return {
        ...category,
        credits: [...category.credits, ...schematicCredits],
      };
    });
  };

  addConstructionStageCredits = (categories) => {
    return categories.map((category) => {
      const constructionCredits = [];

      category.credits.forEach((credit) => {
        if (credit.stage === "design") {
          const hasConstructionVersion = category.credits.some(
            (existingCredit) =>
              existingCredit.stage === "construction" &&
              existingCredit.category === credit.category
          );

          if (!hasConstructionVersion) {
            const constructionCredit = {
              ...credit,
              creditCode: credit.creditCode,
              creditName: `${credit.creditName}`,
              stage: "construction",
              priority: Math.min(credit.priority + 70, 99),
            };
            constructionCredits.push(constructionCredit);
          }
        }
      });

      return {
        ...category,
        credits: [...category.credits, ...constructionCredits],
      };
    });
  };

  async seedCategories() {
    try {
      logger.info("Starting categories seeding...");

      await Category.deleteMany({});
      logger.info("Cleared existing categories");

      let insertedCount = 0;
      const categories = [];

      let categoriesWithAllStages = this.addDetailedStageCredits(
        this.sampleCategories
      );
      categoriesWithAllStages = this.addConceptStageCredits(
        categoriesWithAllStages
      );
      categoriesWithAllStages = this.addSchematicStageCredits(
        categoriesWithAllStages
      );
      categoriesWithAllStages = this.addConstructionStageCredits(
        categoriesWithAllStages
      );

      const categoriesWithTypology = this.addTypologyConfigurations(
        categoriesWithAllStages
      );

      for (const categoryData of categoriesWithTypology) {
        this.addCategoryPoints(categoryData);
        const category = new Category(categoryData);
        categories.push(category);
        await category.save();
        insertedCount++;
        logger.info(
          `Inserted category: ${category.categoryName} (${category.categoryCode}) with typology configs and all stage credits`
        );
      }

      logger.info(
        `Successfully seeded ${insertedCount} categories with credits (including all project stages) and typology configurations`
      );
      return categories;
    } catch (error) {
      logger.error("Error seeding categories:", error);
      throw error;
    }
  }

  async seedCategoriesIfEmpty() {
    try {
      const count = await Category.countDocuments();
      if (count === 0) {
        logger.info("No categories found, running seeder...");
        return await this.seedCategories();
      } else {
        logger.info(
          `Categories already exist (${count} found), skipping seeder`
        );
        return count;
      }
    } catch (error) {
      logger.error("Error checking categories:", error);
      throw error;
    }
  }

  async getStats() {
    try {
      const totalCategories = await Category.countDocuments();
      const pipeline = [
        { $unwind: "$credits" },
        {
          $group: {
            _id: "$credits.stage",
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ];

      const creditsByStage = await Category.aggregate(pipeline);
      const totalCredits = await Category.aggregate([
        { $unwind: "$credits" },
        { $count: "total" },
      ]);

      return {
        totalCategories,
        totalCredits: totalCredits.length > 0 ? totalCredits[0].total : 0,
        creditsByStage: creditsByStage.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
      };
    } catch (error) {
      logger.error("Error getting category stats:", error);
      throw error;
    }
  }
}

module.exports = new CategorySeeder();
