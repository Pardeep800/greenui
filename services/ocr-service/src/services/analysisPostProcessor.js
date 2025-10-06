const Logger = require("@leed-ai/logger");
const {
  applyCreditSpecificRules,
  getCreditInfo,
} = require("../utils/creditScoring");

const logger = new Logger("analysis-post-processor");

class AnalysisPostProcessor {
  constructor() {
    this.logger = logger;
  }

  async processAnalysisResult(
    analysisResult,
    creditCode,
    filename,
    context = {}
  ) {
    try {
      logger.info(
        `Post-processing analysis for ${creditCode || "null"}:${filename}`
      );

      if (!analysisResult) {
        logger.warn(
          `No analysis result to process for ${creditCode || "null"}:${filename}`
        );
        return await this.createDefaultResult(creditCode, filename, "unknown");
      }

      // Handle null or invalid credit codes gracefully
      if (!creditCode) {
        logger.warn(`No credit code provided for analysis of ${filename}`);
        return await this.createDefaultResult(null, filename, "unknown");
      }

      const creditInfo = await getCreditInfo(creditCode);

      if (!creditInfo) {
        logger.warn(`Unknown credit code: ${creditCode}`);
        return await this.createDefaultResult(creditCode, filename, "unknown");
      }

      const aiCompliance = analysisResult.compliance || "unknown";
      const { apComments = [], enhancementFlags = {} } = context;

      // Check if AP professional comments indicate points should be achieved
      const apIndicatesPointsAchieved = apComments.some(
        (comment) =>
          (comment.analysisStatus === "points_not_achieved" &&
            comment.commentText.toLowerCase().includes("give") &&
            comment.commentText.toLowerCase().includes("point")) ||
          comment.commentText.toLowerCase().includes("should be achieved") ||
          comment.commentText.toLowerCase().includes("docs are ok") ||
          comment.commentText.toLowerCase().includes("compliance is met")
      );

      let scoringResult;

      if (apIndicatesPointsAchieved && enhancementFlags.useAPComments) {
        // Override standard scoring based on AP professional guidance
        logger.info(`🎯 AP Professional override detected for ${creditCode}`, {
          apComments: apComments.map((c) => ({
            status: c.analysisStatus,
            text: c.commentText,
          })),
          creditMaxPoints: creditInfo.maxPoints,
        });

        scoringResult = {
          pointsTargeted: creditInfo.maxPoints,
          pointsAchieved: creditInfo.maxPoints, // Award full points based on AP guidance
          status: "pass",
          compliance: "compliant",
        };
      } else {
        // Standard scoring rules
        scoringResult = await applyCreditSpecificRules(creditCode, [
          {
            filename: filename,
            compliance: aiCompliance,
          },
        ]);
      }

      logger.info(`Applied scoring rules for ${creditCode}:`, {
        aiCompliance,
        scoringResult,
        creditType: creditInfo.type,
        apOverride: apIndicatesPointsAchieved && enhancementFlags.useAPComments,
      });

      const processedResult = {
        ...analysisResult,
        pointsTargeted: scoringResult.pointsTargeted,
        pointsAchieved: scoringResult.pointsAchieved,
        compliance: scoringResult.compliance,
        status: scoringResult.status,
        creditInfo: {
          code: creditInfo.creditCode,
          name: creditInfo.creditName,
          type: creditInfo.type,
          category: creditInfo.category,
          maxPoints: creditInfo.maxPoints,
          isRequired: creditInfo.isRequired,
        },
        metadata: {
          ...analysisResult.metadata,
          postProcessedAt: new Date().toISOString(),
          appliedScoringRules: true,
          originalCompliance: aiCompliance,
        },
      };

      logger.info(`Post-processing completed for ${creditCode}:${filename}`, {
        pointsTargeted: processedResult.pointsTargeted,
        pointsAchieved: processedResult.pointsAchieved,
        status: processedResult.status,
        compliance: processedResult.compliance,
      });

      return processedResult;
    } catch (error) {
      logger.error(
        `Failed to post-process analysis for ${creditCode}:${filename}:`,
        {
          error: error.message,
          stack: error.stack,
        }
      );

      return await this.createDefaultResult(
        creditCode,
        filename,
        "unknown",
        error.message
      );
    }
  }

  async processMultipleResults(analysisResults, creditCode) {
    try {
      logger.info(`Processing multiple results for ${creditCode}`, {
        resultCount: analysisResults.length,
        analysisResults: analysisResults.map((r) => ({
          filename: r.filename,
          compliance: r.compliance,
          pointsTargeted: r.pointsTargeted,
          pointsAchieved: r.pointsAchieved,
        })),
      });

      const fileResults = analysisResults.map((result) => ({
        filename: result.filename || "unknown",
        compliance: result.compliance || "unknown",
        pointsTargeted: result.pointsTargeted || 0,
        pointsAchieved: result.pointsAchieved || 0,
      }));

      const scoringResult = await applyCreditSpecificRules(
        creditCode,
        fileResults
      );

      logger.info(`Aggregated scoring for ${creditCode}:`, scoringResult);

      return scoringResult;
    } catch (error) {
      logger.error(`Failed to process multiple results for ${creditCode}:`, {
        error: error.message,
        stack: error.stack,
      });

      return await this.createDefaultScoringResult(creditCode, "unknown");
    }
  }

  async createDefaultResult(
    creditCode,
    filename,
    compliance = "unknown",
    errorMessage = null
  ) {
    // Only try to get credit info if we have a valid credit code
    const creditInfo = creditCode ? await getCreditInfo(creditCode) : null;
    const defaultScoring = await this.createDefaultScoringResult(
      creditCode,
      compliance
    );

    return {
      gapAnalysis: errorMessage
        ? `Error processing analysis: ${errorMessage}`
        : "Analysis could not be completed",
      recommendations:
        "Default - Please review the document and try again, or consult with a LEED professional",
      scoreCard: "Unable to generate scorecard",
      summary: "Analysis incomplete",
      compliance: compliance,
      pointsTargeted: defaultScoring.pointsTargeted,
      pointsAchieved: defaultScoring.pointsAchieved,
      status: defaultScoring.status,
      creditInfo: creditInfo
        ? {
            code: creditInfo.creditCode,
            name: creditInfo.creditName,
            type: creditInfo.type,
            category: creditInfo.category,
            maxPoints: creditInfo.maxPoints,
            isRequired: creditInfo.isRequired,
          }
        : null,
      metadata: {
        processedAt: new Date().toISOString(),
        postProcessedAt: new Date().toISOString(),
        appliedScoringRules: true,
        isDefault: true,
        errorMessage: errorMessage,
      },
    };
  }

  async createDefaultScoringResult(creditCode, compliance) {
    // Only try to get credit info if we have a valid credit code
    const creditInfo = creditCode ? await getCreditInfo(creditCode) : null;

    if (!creditInfo) {
      return {
        pointsTargeted: 0,
        pointsAchieved: 0,
        status: "n/a",
        compliance: "unknown",
      };
    }

    if (creditInfo.type === "Prerequisite") {
      return {
        pointsTargeted: 0,
        pointsAchieved: 0,
        status: compliance === "compliant" ? "pass" : "fail",
        compliance: compliance,
      };
    }

    return {
      pointsTargeted: creditInfo.maxPoints,
      pointsAchieved: compliance === "compliant" ? creditInfo.maxPoints : 0,
      status: compliance === "compliant" ? "pass" : "fail",
      compliance: compliance,
    };
  }

  validateAnalysisResult(analysisResult) {
    if (!analysisResult || typeof analysisResult !== "object") {
      return false;
    }

    const requiredFields = ["gapAnalysis", "recommendations", "compliance"];
    return requiredFields.every((field) =>
      analysisResult.hasOwnProperty(field)
    );
  }

  fixComplianceStatus(compliance, creditType) {
    const complianceMap = {
      pass: "compliant",
      fail: "non-compliant",
      failed: "non-compliant",
      passing: "compliant",
      failing: "non-compliant",
      yes: "compliant",
      no: "non-compliant",
      true: "compliant",
      false: "non-compliant",
    };

    const normalized = (compliance || "").toLowerCase();
    return complianceMap[normalized] || compliance || "unknown";
  }
}

module.exports = AnalysisPostProcessor;
