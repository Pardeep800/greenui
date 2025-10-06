const Logger = require("@leed-ai/logger");
const { leedCreditInstructions } = require("../config/leedCreditInstructions");

const logger = new Logger("floor-plan-detector");

class FloorPlanDetector {
  constructor() {
    this.floorPlanKeywords = [
      "floor plan",
      "floor plans",
      "floorplan",
      "floorplans",
      "site plan",
      "site plans",
      "layout",
      "blueprint",
      "blueprints",
      "architectural plan",
      "architectural plans",
      "building plan",
      "building plans",
      "space plan",
      "space plans",
      "plan view",
      "plan views",
      "elevation",
      "elevations",
      "section",
      "sections",
      "drawing",
      "drawings",
      "dwg",
      "cad",
      "autocad",
      // Technical drawings and schematics
      "bms",
      "schematic",
      "schematics",
      "mechanical",
      "hvac",
      "ac",
      "air conditioning",
      "ventilation",
      "schedule",
      "technical drawing",
      "technical drawings",
      "system drawing",
      "system drawings",
      "control drawing",
      "control drawings",
      "piping",
      "ductwork",
      // Additional patterns that are commonly used
      "plan",
      "plans",
    ];

    this.floorPlanFileExtensions = [
      "pdf",
      "jpg",
      "jpeg",
      "png",
      "tiff",
      "tif",
      "bmp",
      "dwg",
      "dxf",
    ];
  }

  isFloorPlan(filename, documentContent = null) {
    try {
      logger.info(`Checking if file is a floor plan: ${filename}`);

      const result =
        this.detectFloorPlanByFilename(filename) ||
        this.detectFloorPlanByContent(documentContent);

      logger.info(`Floor plan detection result for ${filename}: ${result}`);
      return result;
    } catch (error) {
      logger.error(`Error detecting floor plan for ${filename}:`, error);
      return false;
    }
  }

  detectFloorPlanByFilename(filename) {
    if (!filename) return false;

    const lowerFilename = filename.toLowerCase();
    logger.info(`Analyzing filename: "${filename}" -> "${lowerFilename}"`);

    // Check each keyword individually for better debugging
    const matchedKeywords = [];
    for (const keyword of this.floorPlanKeywords) {
      if (lowerFilename.includes(keyword.toLowerCase())) {
        matchedKeywords.push(keyword);
      }
    }

    const hasFloorPlanKeyword = matchedKeywords.length > 0;

    const hasCompatibleExtension = this.floorPlanFileExtensions.some((ext) =>
      lowerFilename.endsWith(`.${ext}`)
    );

    const isLikelyFloorPlan = hasFloorPlanKeyword && hasCompatibleExtension;

    logger.info(`Filename analysis for ${filename}:`, {
      hasFloorPlanKeyword,
      matchedKeywords,
      hasCompatibleExtension,
      isLikelyFloorPlan,
    });

    return isLikelyFloorPlan;
  }

  detectFloorPlanByContent(documentContent) {
    if (!documentContent || typeof documentContent !== "string") {
      return false;
    }

    const lowerContent = documentContent.toLowerCase();

    const contentKeywords = [
      "floor plan",
      "site plan",
      "architectural drawing",
      "building layout",
      "space allocation",
      "room layout",
      "scale:",
      "north arrow",
      "legend:",
      "drawing scale",
      "architectural scale",
      "plan north",
      "grid line",
      "dimension",
      "room number",
      "area calculation",
    ];

    const keywordMatches = contentKeywords.filter((keyword) =>
      lowerContent.includes(keyword)
    ).length;

    const isFloorPlanContent = keywordMatches >= 2;

    logger.info(`Content analysis results:`, {
      keywordMatches,
      isFloorPlanContent,
      totalKeywords: contentKeywords.length,
    });

    return isFloorPlanContent;
  }

  shouldUseImageAnalysis(filename) {
    if (!filename) return false;

    const imageExtensions = ["jpg", "jpeg", "png", "tiff", "tif", "bmp"];
    const lowerFilename = filename.toLowerCase();

    return imageExtensions.some((ext) => lowerFilename.endsWith(`.${ext}`));
  }

  getFloorPlanAnalysisInstructions(creditCode, filename) {
    const documentType = this.getDocumentType(filename);

    let baseInstructions = "";

    // Provide document-type specific instructions
    if (documentType.includes("BMS") || documentType.includes("Schematic")) {
      baseInstructions = `You are analyzing a Building Management System (BMS) schematic. Focus on:
        - Control system components and connections
        - Monitoring points and sensors
        - Automation sequences and logic
        - Energy management features
        - Indoor air quality monitoring systems
        - Temperature and humidity controls
        - Demand control ventilation systems
        - System integration and communication protocols`;
    } else if (documentType.includes("Mechanical")) {
      baseInstructions = `You are analyzing a mechanical schedule or drawing. Focus on:
        - Equipment specifications and capacities
        - Ventilation rates and air flow calculations
        - Filtration system specifications (MERV ratings)
        - Energy efficiency ratings and performance data
        - Equipment locations and installation details
        - System operating parameters
        - Maintenance access and requirements
        - Compliance with ASHRAE standards`;
    } else if (documentType.includes("AC") || documentType.includes("HVAC")) {
      baseInstructions = `You are analyzing HVAC/Air Conditioning plans. Focus on:
        - Ductwork layouts and sizing
        - Air handling unit locations and specifications
        - Diffuser and return air grille locations
        - Outdoor air intake positions
        - Exhaust system layouts
        - Zone boundaries and air distribution
        - System balancing and commissioning notes
        - Energy recovery ventilation systems`;
    } else {
      baseInstructions = `You are analyzing an architectural floor plan or technical drawing. Focus on:
        - Spatial layouts and room designations
        - Building systems integration
        - Equipment locations and specifications
        - Compliance indicators and annotations
        - Measurement data and calculations
        - System connections and pathways`;
    }

    const creditSpecificInstructions = leedCreditInstructions;

    return (
      baseInstructions +
      "\n\n" +
      (creditSpecificInstructions[creditCode] ||
        `Please analyze this ${documentType.toLowerCase()} document for any relevant information related to LEED ${creditCode} compliance requirements.`)
    );
  }

  getDocumentType(filename) {
    const name = filename.toLowerCase();

    if (name.includes("bms") && name.includes("schematic")) {
      return "BMS Schematic";
    } else if (
      name.includes("mechanical") &&
      (name.includes("schedule") || name.includes("drawing"))
    ) {
      return "Mechanical Schedule";
    } else if (
      name.includes("ac") &&
      name.includes("floor") &&
      name.includes("plan")
    ) {
      return "AC Floor Plans";
    } else if (name.includes("hvac")) {
      return "HVAC Drawing";
    } else if (name.includes("floor") && name.includes("plan")) {
      return "Floor Plan";
    } else if (name.includes("schematic")) {
      return "Technical Schematic";
    } else if (name.includes("mechanical")) {
      return "Mechanical Drawing";
    } else {
      return "Architectural Drawing";
    }
  }
}

module.exports = FloorPlanDetector;
