const creditNames = {
  // Integrative Process
  IPPR1: "Integrative Project Planning and Design",
  IPCR1: "Integrative Process",

  // Location & Transportation
  LTCR1: "LEED for Neighborhood Development Location",
  LTCR2: "Sensitive Land Protection",
  LTCR3: "High Priority Site",
  LTCR4: "Surrounding Density and Diverse Uses",
  LTCR5: "Access to Quality Transit",
  LTCR6: "Bicycle Facilities",
  LTCR7: "Reduced Parking Footprint",
  LTCR8: "Green Vehicles",

  // Sustainable Sites
  SSPR1: "Construction Activity Pollution Prevention",
  SSCR1: "Site Assessment",
  SSCR2: "Site Development - Protect or Restore Habitat",
  SSCR3: "Open Space",
  SSCR4: "Rainwater Management",
  SSCR5: "Heat Island Reduction",
  SSCR6: "Light Pollution Reduction",

  // Water Efficiency
  WEPR1: "Outdoor Water Use Reduction",
  WEPR2: "Indoor Water Use Reduction",
  WEPR3: "Building-Level Water Metering",
  WECR1: "Outdoor Water Use Reduction",
  WECR2: "Indoor Water Use Reduction",
  WECR3: "Cooling Tower Water Use",
  WECR4: "Water Metering",

  // Energy & Atmosphere
  EAPR1: "Fundamental Commissioning and Verification",
  EAPR2: "Minimum Energy Performance",
  EAPR3: "Minimum Energy Performance (2024 update)",
  EAPR4: "Building-Level Energy Metering",
  EAPR5: "Fundamental Refrigerant Management",
  EACR1: "Enhanced Commissioning",
  EACR2: "Optimize Energy Performance",
  EACR3: "Optimize Energy Performance (2024 update)",
  EACR4: "Advanced Energy Metering",
  EACR5: "Demand Response",
  EACR6: "Renewable Energy Production",
  EACR7: "Enhanced Refrigerant Management",
  EACR8: "Green Power and Carbon Offsets",

  // Materials & Resources
  MRPR1: "Storage and Collection of Recyclables",
  MRPR2: "Construction and Demolition Waste Management Planning",
  MRCR1: "Building Life-Cycle Impact Reduction",
  MRCR2:
    "Building Product Disclosure and Optimization - Environmental Product Declarations",
  MRCR3:
    "Building Product Disclosure and Optimization - Sourcing of Raw Materials",
  MRCR4: "Building Product Disclosure and Optimization - Material Ingredients",
  MRCR5: "Construction and Demolition Waste Management",

  // Indoor Environmental Quality
  IEQPR1: "Minimum Indoor Air Quality Performance",
  IEQPR2: "Environmental Tobacco Smoke Control",
  IEQPR3: "Minimum Acoustic Performance",
  IEQCR1: "Enhanced Indoor Air Quality Strategies",
  IEQCR2: "Low-Emitting Materials",
  IEQCR3: "Construction Indoor Air Quality Management Plan",
  IEQCR4: "Indoor Air Quality Assessment",
  IEQCR5: "Thermal Comfort",
  IEQCR6: "Interior Lighting",
  IEQCR7: "Daylight",
  IEQCR8: "Quality Views",
  IEQCR9: "Acoustic Performance",

  // Innovation
  INCR1: "Innovation",
  INCR2: "LEED Accredited Professional",

  // Regional Priority
  RPCR1: "Regional Priority",
  RPCR2: "Regional Priority",
  RPCR3: "Regional Priority",
  RPCR4: "Regional Priority",
};

const categoryMap = {
  IP: {
    name: "Integrative Process",
    description: "Integrative design and planning process",
    prerequisites: [],
  },
  LT: {
    name: "Location and Transportation",
    description: "Sustainable site selection and transportation options",
    prerequisites: [],
  },
  SS: {
    name: "Sustainable Sites",
    description: "Site development and land use",
    prerequisites: [
      { name: "Construction Activity Pollution Prevention", met: true },
    ],
  },
  WE: {
    name: "Water Efficiency",
    description: "Water conservation and management",
    prerequisites: [
      { name: "Outdoor Water Use Reduction", met: true },
      { name: "Indoor Water Use Reduction", met: true },
      { name: "Building-Level Water Metering", met: true },
    ],
  },
  EA: {
    name: "Energy and Atmosphere",
    description: "Energy efficiency and renewable energy",
    prerequisites: [
      { name: "Fundamental Commissioning and Verification", met: true },
      { name: "Minimum Energy Performance", met: true },
      { name: "Building-Level Energy Metering", met: true },
      { name: "Fundamental Refrigerant Management", met: true },
    ],
  },
  MR: {
    name: "Materials and Resources",
    description: "Material selection and waste management",
    prerequisites: [
      { name: "Storage and Collection of Recyclables", met: true },
      {
        name: "Construction and Demolition Waste Management Planning",
        met: true,
      },
    ],
  },
  IEQ: {
    name: "Indoor Environmental Quality",
    description: "Indoor air quality and comfort",
    prerequisites: [
      { name: "Minimum Indoor Air Quality Performance", met: true },
      { name: "Environmental Tobacco Smoke Control", met: true },
      { name: "Minimum Acoustic Performance", met: true },
    ],
  },
  IN: {
    name: "Innovation",
    description: "Innovation in design and regional priority",
    prerequisites: [],
  },
  RP: {
    name: "Regional Priority",
    description: "Regional environmental priorities",
    prerequisites: [],
  },
};

module.exports = { creditNames, categoryMap };
