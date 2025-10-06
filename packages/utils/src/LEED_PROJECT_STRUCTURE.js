const LEED_PROJECT_STRUCTURE = {
  IP: {
    name: "1. IP",
    subfolders: {
      IPPR1: "1. IPPR1 Integrative Project Planning and Design",
      IPCR1: "2. IPCR1 Integrative Process",
    },
  },
  LT: {
    name: "2. LT",
    subfolders: {
      LTCR1: "1. LTPR1 LEED for Neighborhood Development Location",
      LTCR2: "2. LTCR2 Sensitive Land Protection",
      LTCR3: "3. LTCR3 High Priority Site",
      LTCR4: "4. LTCR4 Surrounding Density and Diverse Uses",
      LTCR5: "5. LTCR5 Access to Quality Transit",
      LTCR6: "6. LTCR6 Bicycle Facilities",
      LTCR7: "7. LTCR7 Reduced Parking Footprint",
      LTCR8: "8. LTCR8 Green Vehicles",
    },
  },
  SS: {
    name: "3. SS",
    subfolders: {
      SSPR1: "1. SSPR1 Construction Activity Pollution Prevention",
      SSCR1: "2. SSCR1 Site Assessment",
      SSCR2: "3. SSCR2 Site Development - Protect or Restore Habitat",
      SSCR3: "4. SSCR3 Open Space",
      SSCR4: "5. SSCR4 Rainwater Management",
      SSCR5: {
        name: "6. SSCR5 Heat Island Reduction",
        subfolders: {
          CD: {
            name: "CD",
            subfolders: {
              Photographs:
                "1.PHOTOGRAPHS OF INSTALLED HARDSCAPE PAVERS LANDSCAPE AREA AND ROOF PAVERS COATING",
              Cutsheets: "cutsheets",
            },
          },
          DD: "DD",
          Upload: "Upload",
        },
      },
      SSCR6: "7. SSCR6 Light Pollution Reduction",
      SSCR7: "8. SSCR7 Site Master Plan",
      SSCR8: "9. SSCR8 Places of Respite",
      SSCR9: "10. SSCR9 Direct Exterior Access",
      SSCR10: "11. SSCR10 Joint Use of Facilities",
      SSCR11: "12. SSCR11 Tenant Design and Construction Guidelines",
    },
  },
  WE: {
    name: "4. WE",
    subfolders: {
      WEPR1: {
        name: "1. WEPR1 Outdoor Water Use Reduction",
        subfolders: {
          CondensateCalc: "Condensate Calculation",
          Upload: {
            name: "Upload",
            subfolders: {
              CondensateCalc: "Condensate Calculation",
            },
          },
        },
      },
      WEPR2: {
        name: "2. WEPR2 Indoor Water Use Reduction",
        subfolders: {
          CD: "CD",
          Upload: "Upload",
        },
      },
      WEPR3: "3. WEPR3 Building-Level Water Metering",
      WECR1: "3. WECR1 Building-Level Water Metering",
      WECR2: "4. WECR2 Outdoor Water Use Reduction",
      WECR3: "5. WECR3 Indoor Water Use Reduction",
      WECR4: "6. WECR4 Cooling Tower Water Use",
      WECR5: {
        name: "7. WECR5 Water Metering",
        subfolders: {
          Upload: "Upload",
        },
      },
      WECR6: "8. WECR6 Rainwater Management",
      WECR7: "9. WECR7 Wastewater Treatment",
      WECR8: "10. WECR8 Process Water Use Reduction",
      WECR9: "11. WECR9 Water Quality Monitoring",
    },
  },
  EA: {
    name: "5. EA",
    subfolders: {
      EAPR1: "1. EAPR1 Fundamental commissioning and verification",
      EAPR2: {
        name: "2. EAPR2 Minimum Energy Performance",
        subfolders: {
          SimulationIO: "Simulation IO",
          Upload: "Upload",
        },
      },
      EAPR3: "3. EAPR3 Building-Level Energy Metering",
      EAPR4: {
        name: "4. EAPR4 Fundamental Refrigerant Management",
        subfolders: {
          upload: "upload",
        },
      },
      EACR1: {
        name: "5. EACR1 Enhanced Commissioning",
        subfolders: {
          EnhancedCx: "Enhanced Commissioning - Dubai College",
        },
      },
      EACR2: "6. EACR2 Optimize Energy Performance",
      EACR3: {
        name: "7. EACR3 Advanced Energy Metering",
        subfolders: {
          Upload: "Upload",
        },
      },
      EACR4: {
        name: "8. EACR4 Demand Response",
        subfolders: {
          Upload: "Upload",
        },
      },
      EACR5: {
        name: "9. EACR5 Renewable Energy Production",
        subfolders: {
          Upload: "Upload",
        },
      },
      EACR6: {
        name: "10. EACR6 Enhanced Refrigerant Management",
        subfolders: {
          upload: "upload",
        },
      },
      EACR7: {
        name: "11. EACR7 Green Power and Carbon Offsets",
        subfolders: {
          Upload: "Upload",
        },
      },
      EACR8: "12. EACR8 Energy Storage",
      EACR9: "13. EACR9 Building Automation Systems",
      EACR10: "14. EACR10 Load Management",
      EACR11: "15. EACR11 Energy Performance Monitoring",
      EACR12: "16. EACR12 Distributed Generation",
      EACR13: "17. EACR13 Grid Harmonization",
    },
  },
  MR: {
    name: "6. MR",
    subfolders: {
      MRPR1: {
        name: "1. MRPR1 Storage and Collection of Recyclables",
        subfolders: {
          Upload: "Upload",
        },
      },
      MRPR2: {
        name: "2. MRPR2 Construction and Demolition Waste Management Planning",
        subfolders: {
          Upload: {
            name: "Upload",
            subfolders: {
              MonthlyWaste: "MONTHLY WASTE SUMMARY REPORTS",
            },
          },
        },
      },
      MRCR1: "3. MRCR1 Building Life-Cycle Impact Reduction",
      MRCR2: {
        name: "4. MRCR2 Building product disclosure and optimization - environmental product declarations",
        subfolders: {
          EPD: "EPD",
        },
      },
      MRCR3:
        "5. MRCR3 Building product disclosure and optimization - Sourcing of Raw Materials",
      MRCR4:
        "6. MRCR4 Building product disclosure and optimization - Material Ingredients",
      MRCR5: "7. MRCR5 Construction and Demolition Waste Management",
      MRCR6: "8. MRCR6 PBT Source Reduction - Mercury",
      MRCR7: "9. MRCR7 PBT Source Reduction - Lead, Cadmium and Copper",
      MRCR8: "10. MRCR8 Furniture and Medical Furnishings",
      MRCR9: "11. MRCR9 Design for Flexibility",
      MRCR10: "12. MRCR10 Material Disclosure and Assessment",
      MRCR11: "13. MRCR11 Sustainable Procurement",
    },
  },
  IEQ: {
    name: "7. IEQ",
    subfolders: {
      IEQPR1: {
        name: "1. IEQPR1 Minimum Indoor Air Quality Performance",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQPR2: {
        name: "2. IEQPR2 Environmental Tobacco Smoke Control",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQPR3: {
        name: "3. IEQPR3 IEQ Prerequisite: Minimum Acoustic Performance",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQCR1: {
        name: "4. IEQCR1 Enhanced Indoor Air Quality Strategies",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQCR2: {
        name: "5. IEQCR2 Low-Emitting Materials",
        subfolders: {
          Adhesives: "ADHESIVES & SEALANTS",
          Flooring: "FLOORING",
          Paints: "PAINTS AND COATINGS",
          WallPanels: "WALL PANELS",
        },
      },
      IEQCR3: "6. IEQCR3 Construction Indoor Air Quality Management Plan",
      IEQCR4: "7. IEQCR4 Indoor Air Quality Assessment",
      IEQCR5: {
        name: "8. IEQCR5 Thermal Comfort",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQCR6: {
        name: "9. IEQCR6 Interior Lighting",
        subfolders: {
          LightingQuality: "Lighting Quality",
          Upload: "Upload",
        },
      },
      IEQCR7: {
        name: "10. IEQCR7 Daylight",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQCR8: {
        name: "11. IEQCR8 Quality Views",
        subfolders: {
          Upload: "Upload",
        },
      },
      IEQCR9: "12. IEQCR9 Acoustic Performance",
      IEQCR10: "13. IEQCR10 Mold Prevention",
      IEQCR11: "14. IEQCR11 Enhanced Classroom Acoustics",
      IEQCR12: "15. IEQCR12 Low-Emitting Materials",
      NotTargeting: {
        name: "not targeting",
        subfolders: {
          IEQCR5Alt: {
            name: "8. IEQCR5 Thermal Comfort",
            subfolders: {
              Upload: "Upload",
            },
          },
          IEQCR6Alt: {
            name: "9. IEQCR6 Interior Lighting",
            subfolders: {
              LightingQuality: "Lighting Quality",
              Upload: "Upload",
            },
          },
        },
      },
    },
  },
  IN: {
    name: "8. IN",
    subfolders: {
      INCR1: "1. INCR1 Innovation",
      INCR2: "2. INCR2 LEED Accredited Professional",
      INCR3: "3. INCR3 Innovation Credit",
      INCR4: "4. INCR4 Innovation Credit",
      INCR5: "5. INCR5 Innovation Credit",
      INCR6: "6. INCR6 Pilot Credit",
      INCR7: "7. INCR7 Additional Innovation",
    },
  },
  RP: {
    name: "9. RP",
    subfolders: {
      RPCR1: {
        name: "1. RPCR1 Regional Priority",
        subfolders: {
          Upload: "Upload",
        },
      },
      RPCR2: {
        name: "2. RPCR2 Regional Priority",
        subfolders: {
          Upload: "Upload",
        },
      },
      RPCR3: {
        name: "3. RPCR3 Regional Priority",
        subfolders: {
          Upload: "Upload",
        },
      },
      RPCR4: {
        name: "4. RPCR4 Regional Priority",
        subfolders: {
          Upload: "Upload",
        },
      },
    },
  },
};

module.exports = {
  LEED_PROJECT_STRUCTURE,
};
