const Logger = require("@leed-ai/logger");
const logger = new Logger("typology-configs");

const SUPPORTED_TYPOLOGIES = [
  "office",
  "retail",
  "residential",
  "schools",
  "data_centres",
  "warehouse_and_distribution_centre",
  "core_and_shell",
  "healthcare",
  "education",
  "hospitality",
  "industrial",
  "mixed_use",
  "existing_buildings",
  "construction",
];

const CATEGORY_TYPOLOGY_CONFIGS = {
  IP: [
    { typology: "schools", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "office", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "retail", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "healthcare", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "residential", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "data_centres", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "warehouse_and_distribution_centre",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
    { typology: "core_and_shell", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "education", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "hospitality", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "industrial", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "mixed_use", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
    {
      typology: "construction",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
  ],
  LT: [
    { typology: "schools", points: 15, maxPoints: 16, isApplicable: true },
    { typology: "office", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "retail",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
    },
    { typology: "healthcare", points: 9, maxPoints: 16, isApplicable: true },
    { typology: "residential", points: 15, maxPoints: 16, isApplicable: true },
    {
      typology: "data_centres",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      notes: "Limited public transit relevance",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
    },
    {
      typology: "core_and_shell",
      points: 20,
      maxPoints: 20,
      isApplicable: true,
    }, // Updated from 16 to 20
    { typology: "education", points: 16, maxPoints: 16, isApplicable: true },
    { typology: "hospitality", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "industrial",
      points: 10,
      maxPoints: 16,
      isApplicable: true,
      notes: "Industrial locations may have limited transit",
    },
    { typology: "mixed_use", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 14,
      maxPoints: 16,
      isApplicable: true,
      notes: "Retrofit limitations",
    },
    {
      typology: "construction",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
    },
  ],
  SS: [
    { typology: "schools", points: 12, maxPoints: 12, isApplicable: true },
    { typology: "office", points: 10, maxPoints: 10, isApplicable: true },
    {
      typology: "retail",
      points: 10,
      maxPoints: 10,
      isApplicable: true,
    },
    { typology: "healthcare", points: 9, maxPoints: 10, isApplicable: true },
    { typology: "residential", points: 10, maxPoints: 10, isApplicable: true },
    {
      typology: "data_centres",
      points: 10,
      maxPoints: 10,
      isApplicable: true,
      notes: "Security requirements may limit some strategies",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 10,
      maxPoints: 10,
      isApplicable: true,
    },
    {
      typology: "core_and_shell",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
    }, // Updated from 10 to 11
    { typology: "education", points: 10, maxPoints: 10, isApplicable: true },
    { typology: "hospitality", points: 10, maxPoints: 10, isApplicable: true },
    {
      typology: "industrial",
      points: 8,
      maxPoints: 10,
      isApplicable: true,
      notes: "Industrial process constraints",
    },
    { typology: "mixed_use", points: 10, maxPoints: 10, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 8,
      maxPoints: 10,
      isApplicable: true,
      notes: "Site modification limitations",
    },
    {
      typology: "construction",
      points: 10,
      maxPoints: 10,
      isApplicable: true,
    },
  ],
  WE: [
    { typology: "schools", points: 12, maxPoints: 12, isApplicable: true },
    { typology: "office", points: 11, maxPoints: 11, isApplicable: true },
    {
      typology: "retail",
      points: 12,
      maxPoints: 12,
      isApplicable: true,
      notes: "May use fewer water features",
    }, // Updated from 9 to 11
    { typology: "healthcare", points: 11, maxPoints: 11, isApplicable: true },
    { typology: "residential", points: 11, maxPoints: 11, isApplicable: true },
    {
      typology: "data_centres",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
      notes: "High cooling water demands may limit efficiency strategies",
    }, // Updated from 8 to 11
    {
      typology: "warehouse_and_distribution_centre",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
      notes: "Limited water use beyond basic needs",
    }, // Updated from 9 to 11
    {
      typology: "core_and_shell",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
      notes: "Tenant improvements affect final performance",
    }, // Updated from 9 to 11
    { typology: "education", points: 11, maxPoints: 11, isApplicable: true },
    {
      typology: "hospitality",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
      notes: "High water use from guest services",
    },
    {
      typology: "industrial",
      points: 7,
      maxPoints: 11,
      isApplicable: true,
      notes: "Process water needs may limit efficiency",
    },
    { typology: "mixed_use", points: 11, maxPoints: 11, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 9,
      maxPoints: 11,
      isApplicable: true,
      notes: "Retrofit limitations",
    },
    {
      typology: "construction",
      points: 11,
      maxPoints: 11,
      isApplicable: true,
    },
  ],
  EA: [
    { typology: "schools", points: 31, maxPoints: 31, isApplicable: true }, // Updated from 33 to 31
    { typology: "office", points: 33, maxPoints: 33, isApplicable: true },
    {
      typology: "retail",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
      notes: "Variable operating schedules",
    }, // Updated from 30 to 33
    {
      typology: "healthcare",
      points: 35,
      maxPoints: 35,
      isApplicable: true,
      notes: "24/7 operations and life safety requirements",
    },
    { typology: "residential", points: 33, maxPoints: 33, isApplicable: true },
    {
      typology: "data_centres",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
      notes: "High energy density and cooling requirements",
    }, // Updated from 25 to 33
    {
      typology: "warehouse_and_distribution_centre",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
    }, // Updated from 31 to 33
    {
      typology: "core_and_shell",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
      notes: "Base building systems only",
    }, // Updated from 30 to 33
    { typology: "education", points: 33, maxPoints: 33, isApplicable: true },
    {
      typology: "hospitality",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
      notes: "Guest comfort requirements",
    },
    {
      typology: "industrial",
      points: 28,
      maxPoints: 33,
      isApplicable: true,
      notes: "Process energy requirements",
    },
    { typology: "mixed_use", points: 32, maxPoints: 33, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 30,
      maxPoints: 33,
      isApplicable: true,
      notes: "System upgrade limitations",
    },
    {
      typology: "construction",
      points: 33,
      maxPoints: 33,
      isApplicable: true,
    },
  ],
  MR: [
    { typology: "schools", points: 13, maxPoints: 13, isApplicable: true },
    { typology: "office", points: 13, maxPoints: 13, isApplicable: true },
    {
      typology: "retail",
      points: 13,
      maxPoints: 13,
      isApplicable: true,
      notes: "Limited control over product sourcing",
    },
    {
      typology: "healthcare",
      points: 19,
      maxPoints: 19,
      isApplicable: true,
      notes: "Infection control requirements may limit material choices",
    },
    { typology: "residential", points: 13, maxPoints: 13, isApplicable: true },
    {
      typology: "data_centres",
      points: 13,
      maxPoints: 13,
      isApplicable: true,
      notes: "Specialized equipment requirements",
    }, // Updated from 12 to 13
    {
      typology: "warehouse_and_distribution_centre",
      points: 13,
      maxPoints: 13,
      isApplicable: true,
    },
    {
      typology: "core_and_shell",
      points: 14,
      maxPoints: 14,
      isApplicable: true,
      notes: "Limited material scope",
    }, // Updated from 11 to 13
    { typology: "education", points: 13, maxPoints: 13, isApplicable: true },
    {
      typology: "hospitality",
      points: 13,
      maxPoints: 13,
      isApplicable: true,
      notes: "Durability and maintenance requirements",
    },
    {
      typology: "industrial",
      points: 12,
      maxPoints: 13,
      isApplicable: true,
      notes: "Process-specific material requirements",
    },
    { typology: "mixed_use", points: 13, maxPoints: 13, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 10,
      maxPoints: 13,
      isApplicable: true,
      notes: "Limited material replacement opportunities",
    },
    {
      typology: "construction",
      points: 13,
      maxPoints: 13,
      isApplicable: true,
    },
  ],
  IEQ: [
    {
      typology: "schools",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      specialRequirements:
        "Enhanced acoustic requirements for learning environments",
    },
    { typology: "office", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "retail",
      points: 15,
      maxPoints: 16,
      isApplicable: true,
      notes: "Public access may limit some strategies",
    }, // Updated from 14 to 16
    {
      typology: "healthcare",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      specialRequirements:
        "Enhanced air quality requirements for patient safety",
    },
    { typology: "residential", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "data_centres",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      notes: "Equipment cooling requirements prioritized",
    }, // Updated from 12 to 16
    {
      typology: "warehouse_and_distribution_centre",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      notes: "Limited occupancy areas",
    }, // Updated from 13 to 16
    {
      typology: "core_and_shell",
      points: 10,
      maxPoints: 16,
      isApplicable: true,
      notes: "Base building systems only",
    }, // Updated from 14 to 16
    {
      typology: "education",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      specialRequirements: "Enhanced learning environment requirements",
    },
    {
      typology: "hospitality",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
      notes: "Guest comfort prioritized",
    },
    {
      typology: "industrial",
      points: 12,
      maxPoints: 16,
      isApplicable: true,
      notes: "Process requirements may limit strategies",
    },
    { typology: "mixed_use", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 14,
      maxPoints: 16,
      isApplicable: true,
      notes: "System upgrade limitations",
    },
    {
      typology: "construction",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
    },
  ],
  IN: [
    { typology: "schools", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "office", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "retail", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "healthcare", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "residential", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "data_centres", points: 6, maxPoints: 6, isApplicable: true },
    {
      typology: "warehouse_and_distribution_centre",
      points: 6,
      maxPoints: 6,
      isApplicable: true,
    },
    { typology: "core_and_shell", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "education", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "hospitality", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "industrial", points: 6, maxPoints: 6, isApplicable: true },
    { typology: "mixed_use", points: 6, maxPoints: 6, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 6,
      maxPoints: 6,
      isApplicable: true,
    },
    {
      typology: "construction",
      points: 6,
      maxPoints: 6,
      isApplicable: true,
    },
  ],
  RP: [
    { typology: "schools", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "office", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "retail", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "healthcare", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "residential", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "data_centres", points: 4, maxPoints: 4, isApplicable: true },
    {
      typology: "warehouse_and_distribution_centre",
      points: 4,
      maxPoints: 4,
      isApplicable: true,
    },
    { typology: "core_and_shell", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "education", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "hospitality", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "industrial", points: 4, maxPoints: 4, isApplicable: true },
    { typology: "mixed_use", points: 4, maxPoints: 4, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 4,
      maxPoints: 4,
      isApplicable: true,
    },
    {
      typology: "construction",
      points: 4,
      maxPoints: 4,
      isApplicable: true,
    },
  ],
};

const CREDIT_TYPOLOGY_CONFIGS = {
  IEQCR7: [
    {
      typology: "schools",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements:
        "Enhanced daylight requirements for learning spaces - minimum 300 lux at desk height",
    },
    { typology: "office", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "retail",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements:
        "Flexible daylight requirements for retail display - may conflict with merchandising",
    },
    {
      typology: "healthcare",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements:
        "Balanced daylight for patient wellbeing - avoid glare in patient rooms",
    },
    { typology: "residential", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "data_centres",
      points: 0,
      maxPoints: 3,
      isApplicable: false,
      specialRequirements: "Daylight not applicable to server environments",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements: "Daylight in office areas only",
    },
    { typology: "core_and_shell", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "education",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements: "Enhanced daylight requirements for learning spaces",
    },
    { typology: "hospitality", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "industrial",
      points: 1,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements: "Limited to administrative areas",
    },
    { typology: "mixed_use", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Window modification limitations",
    },
    {
      typology: "construction",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
    },
  ],

  IEQCR9: [
    {
      typology: "schools",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
      specialRequirements:
        "Stringent acoustic standards for classrooms - RT60 ≤ 0.6 seconds",
    },
    { typology: "office", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "retail",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements:
        "Acoustic requirements may not apply to retail environments",
    },
    {
      typology: "healthcare",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
      specialRequirements:
        "Critical acoustic performance for patient care - enhanced privacy requirements",
    },
    { typology: "residential", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "data_centres",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements: "Limited occupancy areas",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements: "Industrial noise levels expected",
    },
    { typology: "core_and_shell", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "education",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
      specialRequirements:
        "Enhanced acoustic performance for learning environments",
    },
    {
      typology: "hospitality",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
      specialRequirements: "Guest comfort prioritized",
    },
    {
      typology: "industrial",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements: "Industrial noise levels expected",
    },
    { typology: "mixed_use", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
    {
      typology: "construction",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
  ],

  LTCR7: [
    { typology: "schools", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "office", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "retail",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements:
        "Retail typically requires more parking for customer access",
    },
    {
      typology: "healthcare",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements:
        "Healthcare facilities require adequate parking for accessibility and emergency access",
    },
    { typology: "residential", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "data_centres",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
      notes: "Limited staff parking needs",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
    { typology: "core_and_shell", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "education", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "hospitality",
      points: 0,
      maxPoints: 1,
      isApplicable: false,
      specialRequirements: "Guest parking requirements",
    },
    { typology: "industrial", points: 1, maxPoints: 1, isApplicable: true },
    { typology: "mixed_use", points: 1, maxPoints: 1, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
    {
      typology: "construction",
      points: 1,
      maxPoints: 1,
      isApplicable: true,
    },
  ],

  IEQCR2: [
    {
      typology: "schools",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements: "Enhanced VOC limits for children's health",
    },
    { typology: "office", points: 3, maxPoints: 3, isApplicable: true },
    { typology: "retail", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "healthcare",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements:
        "Stringent emissions requirements for patient safety",
    },
    { typology: "residential", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "data_centres",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Limited occupied areas",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Focus on office areas",
    },
    {
      typology: "core_and_shell",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Base building materials only",
    },
    {
      typology: "education",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
      specialRequirements: "Enhanced requirements for learning environments",
    },
    { typology: "hospitality", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "industrial",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Focus on administrative areas",
    },
    { typology: "mixed_use", points: 3, maxPoints: 3, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 2,
      maxPoints: 3,
      isApplicable: true,
      notes: "Limited material replacement",
    },
    {
      typology: "construction",
      points: 3,
      maxPoints: 3,
      isApplicable: true,
    },
  ],

  EACR2: [
    { typology: "schools", points: 16, maxPoints: 16, isApplicable: true },
    { typology: "office", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "retail",
      points: 14,
      maxPoints: 16,
      isApplicable: true,
      notes: "Variable schedules and lighting requirements",
    },
    {
      typology: "healthcare",
      points: 18,
      maxPoints: 35,
      isApplicable: true,
      notes: "24/7 operations and life safety systems limit efficiency gains",
    },
    { typology: "residential", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "data_centres",
      points: 8,
      maxPoints: 16,
      isApplicable: true,
      notes: "High energy density and cooling requirements",
    },
    {
      typology: "warehouse_and_distribution_centre",
      points: 15,
      maxPoints: 16,
      isApplicable: true,
    },
    {
      typology: "core_and_shell",
      points: 14,
      maxPoints: 16,
      isApplicable: true,
      notes: "Base building systems only",
    },
    { typology: "education", points: 16, maxPoints: 16, isApplicable: true },
    {
      typology: "hospitality",
      points: 17,
      maxPoints: 33,
      isApplicable: true,
      notes: "Guest comfort requirements",
    },
    {
      typology: "industrial",
      points: 12,
      maxPoints: 16,
      isApplicable: true,
      notes: "Process energy requirements",
    },
    { typology: "mixed_use", points: 15, maxPoints: 16, isApplicable: true },
    {
      typology: "existing_buildings",
      points: 14,
      maxPoints: 16,
      isApplicable: true,
      notes: "System limitations",
    },
    {
      typology: "construction",
      points: 16,
      maxPoints: 16,
      isApplicable: true,
    },
  ],
};

function getCategoryTypologyConfigs(categoryCode) {
  const configs = CATEGORY_TYPOLOGY_CONFIGS[categoryCode];
  if (!configs) {
    logger.warn(
      `No typology configurations found for category: ${categoryCode}`
    );
    return [];
  }
  return configs;
}

function getCreditTypologyConfigs(creditCode) {
  const configs = CREDIT_TYPOLOGY_CONFIGS[creditCode];
  if (!configs) {
    return [];
  }
  return configs;
}

function getSupportedTypologies() {
  return [...SUPPORTED_TYPOLOGIES];
}

function isValidTypology(typology) {
  return SUPPORTED_TYPOLOGIES.includes(typology);
}

function getCategoryTypologyPoints(categoryCode, typology) {
  const configs = getCategoryTypologyConfigs(categoryCode);
  return configs.find((config) => config.typology === typology) || null;
}

function getCreditTypologyPoints(creditCode, typology) {
  const configs = getCreditTypologyConfigs(creditCode);
  return configs.find((config) => config.typology === typology) || null;
}

function calculateTotalPointsForTypology(typology) {
  if (!isValidTypology(typology)) {
    logger.warn(`Invalid typology: ${typology}`);
    return 0;
  }

  let totalPoints = 0;
  Object.keys(CATEGORY_TYPOLOGY_CONFIGS).forEach((categoryCode) => {
    const config = getCategoryTypologyPoints(categoryCode, typology);
    if (config && config.isApplicable) {
      totalPoints += config.points;
    }
  });

  return totalPoints;
}

function getTypologySummary(typology) {
  if (!isValidTypology(typology)) {
    throw new Error(`Invalid typology: ${typology}`);
  }

  const summary = {
    typology,
    totalPoints: 0,
    totalMaxPoints: 0,
    categories: {},
    applicableCategories: 0,
    notApplicableCategories: 0,
  };

  Object.keys(CATEGORY_TYPOLOGY_CONFIGS).forEach((categoryCode) => {
    const config = getCategoryTypologyPoints(categoryCode, typology);
    if (config) {
      summary.categories[categoryCode] = config;
      summary.totalMaxPoints += config.maxPoints;

      if (config.isApplicable) {
        summary.totalPoints += config.points;
        summary.applicableCategories++;
      } else {
        summary.notApplicableCategories++;
      }
    }
  });

  return summary;
}

module.exports = {
  SUPPORTED_TYPOLOGIES,
  CATEGORY_TYPOLOGY_CONFIGS,
  CREDIT_TYPOLOGY_CONFIGS,
  getCategoryTypologyConfigs,
  getCreditTypologyConfigs,
  getSupportedTypologies,
  isValidTypology,
  getCategoryTypologyPoints,
  getCreditTypologyPoints,
  calculateTotalPointsForTypology,
  getTypologySummary,
};
