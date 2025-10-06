const Logger = require("@leed-ai/logger");
const { ServiceCommunicator } = require("@leed-ai/event-bus");
const { categoryMappings } = require("../utils/categoryMappings");
const { getCreditInfo } = require("../utils/creditScoring");

const logger = new Logger("dynamic-prompt-manager");

class DynamicPromptManager {
  constructor() {
    this.serviceCommunicator = new ServiceCommunicator();
    this.promptCache = new Map();
    this.cacheTimeout = 5 * 60 * 1000; // 5 minutes cache
  }

  /**
   * Normalize credit codes using the same comprehensive logic as creditScoring.js
   */
  async normalizeCreditCode(creditCode) {
    // Validate input
    if (!creditCode || typeof creditCode !== "string") {
      logger.warn(
        `Invalid creditCode passed to normalizeCreditCode: ${creditCode}`
      );
      return {
        normalizedCode: null,
        originalCode: creditCode,
        isValid: false,
      };
    }

    // Use the getCreditInfo function to get the normalized credit code
    // This ensures we use the same normalization logic consistently
    const creditInfo = await getCreditInfo(creditCode, true); // Preserve original code for consistency

    if (creditInfo) {
      // For prompts, we use the normalized version for lookup but keep original for display
      return {
        normalizedCode:
          creditInfo.normalizedCreditCode || creditInfo.creditCode,
        originalCode: creditInfo.creditCode,
        isValid: true,
      };
    }

    // If no credit info found, return original but mark as invalid
    return {
      normalizedCode: creditCode,
      originalCode: creditCode,
      isValid: false,
    };
  }

  async getPromptForCredit(creditCode, token, categoryCode = null) {
    try {
      // Validate creditCode parameter
      if (!creditCode || typeof creditCode !== "string") {
        logger.error(`Invalid credit code provided: ${creditCode}`, {
          creditCode,
          type: typeof creditCode,
        });
        return null;
      }

      // Normalize the credit code using the same logic as creditScoring
      const { normalizedCode, originalCode, isValid } =
        await this.normalizeCreditCode(creditCode);

      // If credit code is invalid, return null to avoid database lookups
      if (!isValid || !normalizedCode) {
        logger.warn(
          `Invalid or unknown credit code: ${originalCode}, skipping prompt lookup`
        );
        return null;
      }

      const cacheKey = `${categoryCode || "unknown"}-${normalizedCode}`;
      const cached = this.promptCache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
        logger.info(
          `Using cached prompt for credit: ${originalCode}${originalCode !== normalizedCode ? ` (normalized: ${normalizedCode})` : ""}`
        );
        return cached.prompt;
      }

      let prompt = null;

      if (categoryCode) {
        // First try with original credit code (e.g., MRCR2)
        prompt = await this.fetchPromptFromDocumentService(
          categoryCode,
          originalCode, // Use original code first for API calls
          token
        );

        // If not found and codes are different, try with normalized code
        if (!prompt && originalCode !== normalizedCode) {
          prompt = await this.fetchPromptFromDocumentService(
            categoryCode,
            normalizedCode, // Fall back to normalized code
            token
          );
        }
      }

      if (!prompt) {
        // First try with original credit code
        prompt = await this.tryFetchPromptWithCategoryMapping(
          originalCode, // Use original code first for API calls
          token
        );

        // If not found and codes are different, try with normalized code
        if (!prompt && originalCode !== normalizedCode) {
          prompt = await this.tryFetchPromptWithCategoryMapping(
            normalizedCode, // Fall back to normalized code
            token
          );
        }
      }

      if (!prompt) {
        logger.warn(
          `No dynamic prompt found for credit: ${originalCode}${originalCode !== normalizedCode ? ` (normalized: ${normalizedCode})` : ""}, using fallback`
        );
        prompt = this.getFallbackPrompt(normalizedCode);
      }

      this.promptCache.set(cacheKey, {
        prompt,
        timestamp: Date.now(),
      });

      logger.info(
        `Retrieved prompt for credit: ${originalCode}${originalCode !== normalizedCode ? ` (tried both ${originalCode} and ${normalizedCode})` : ""}`
      );
      return prompt;
    } catch (error) {
      logger.error(`Failed to get prompt for credit: ${creditCode}`, error);

      try {
        const { normalizedCode, isValid } =
          await this.normalizeCreditCode(creditCode);
        if (isValid && normalizedCode) {
          return this.getFallbackPrompt(normalizedCode);
        }
      } catch (normalizationError) {
        logger.error(
          `Failed to normalize credit code in error handler: ${creditCode}`,
          normalizationError
        );
      }

      return this.getFallbackPrompt("unknown");
    }
  }

  async fetchPromptFromDocumentService(categoryCode, creditCode, token) {
    try {
      logger.info(
        `Fetching prompt from document service for ${categoryCode}/${creditCode}`,
        {
          hasToken: !!token,
          tokenLength: token ? token.length : 0,
          tokenPreview: token ? `${token.substring(0, 20)}...` : "null",
        }
      );

      if (!token) {
        logger.warn(
          `No auth token provided for fetching prompt ${categoryCode}/${creditCode}`
        );
        return null;
      }

      const response = await this.serviceCommunicator.get({
        service: "document-service",
        endpoint: `/leed/prompts/${categoryCode}/${creditCode}`,
        token,
        timeout: 10000,
      });

      logger.info(
        `Document service response for ${categoryCode}/${creditCode}`,
        {
          success: response.success,
          hasData: !!response.data,
          hasPromptContent: !!response.data?.data?.promptContent,
          status: response.status,
        }
      );

      if (response.success && response.data?.data?.promptContent) {
        logger.info(
          `Successfully fetched prompt from document service for ${categoryCode}/${creditCode}`,
          {
            version: response.data.data.version || "unknown",
            isDefault: response.data.data.isDefault || false,
            leedVersion: response.data.data.leedVersion || "unknown",
          }
        );
        return response.data.data.promptContent;
      } else {
        logger.warn(
          `No prompt content found in response for ${categoryCode}/${creditCode}`,
          {
            success: response.success,
            hasData: !!response.data,
            hasPromptContent: !!response.data?.data?.promptContent,
          }
        );
      }

      return null;
    } catch (error) {
      logger.warn(
        `Failed to fetch prompt from document service for ${categoryCode}/${creditCode}:`,
        {
          message: error.message,
          code: error.code,
          status: error.status,
        }
      );
      return null;
    }
  }

  async tryFetchPromptWithCategoryMapping(creditCode, token) {
    // Validate creditCode parameter
    if (!creditCode || typeof creditCode !== "string") {
      logger.error(
        `Invalid credit code in tryFetchPromptWithCategoryMapping: ${creditCode}`,
        {
          creditCode,
          type: typeof creditCode,
        }
      );
      return null;
    }

    const categoryCode = categoryMappings[creditCode.toUpperCase()];
    if (categoryCode) {
      return await this.fetchPromptFromDocumentService(
        categoryCode,
        creditCode,
        token
      );
    }

    return null;
  }

  async getPromptsForMultipleCredits(credits, token, categoryMappings = {}) {
    const prompts = {};

    for (const credit of credits) {
      const categoryCode =
        categoryMappings[credit] || this.getCategoryFromCredit(credit);
      prompts[credit] = await this.getPromptForCredit(
        credit,
        token,
        categoryCode
      );
    }

    return prompts;
  }

  getCategoryFromCredit(creditCode) {
    return categoryMappings[creditCode.toUpperCase()] || null;
  }

  getFallbackPrompt(creditCode) {
    return `You are a LEED AP BD+C expert. Analyze documents for credit: ${creditCode} (LEED v4/v4.1 BD+C). Extract ONLY the information requested below and return STRICT JSON matching the schema. Do not add extra keys, prose, or explanations.

REQUIRED OUTPUT (strict JSON):
{
  "gapAnalysis": "detailed gap analysis identifying compliance issues",
  "recommendations": "specific recommendations to achieve compliance",
  "scoreCard": "scoring details and compliance assessment",
  "pointsTargeted": number,
  "pointsAchieved": number,
  "summary": "brief summary of document analysis and findings",
  "compliance": "compliant|partial|non-compliant|unknown",
  "analysisSummary": string, 
  "requirements": string[], 
  "pointsAvailable": number, 
  "executiveSummary": string, 
  "overallAssessment": string, 
  "keyFindings": string[], 
  "criticalRecommendations": string[], 
  "importantRecommendations": string[], 
  "suggestedRecommendations": string[], 
  "implementationStrategy": string, 
  "monitoringPlan": string, 
  "calculations": {
    "methodology": string, 
    "inputs": [{ "name": string, "value": string|number, "unit": string }], 
    "results": [{ "name": string, "value": string|number, "unit": string }], 
    "assumptions": string[]
  },
  "fileAnalysis": {
    "files": [{ "filename": string, "type": string, "role": string, "notes": string }]
  },
  "compliancePath": { "narrative": string },
  "analysisResults": string,
  "complianceAnalysis": string,
  "findings": string[],
  "conclusion": string,
  "hvacProtectionMeasures": string,
  "sourceControlMeasures": string,
  "pathwayInterruption": string,
  "hvacFilterInfo": string,
  "hvacFilterRating": string,
  "filterReplacementDates": string[]
}

STRICT INSTRUCTIONS:
- Populate every field above if evidence exists; if unknown, return an empty string "" or empty array [] (do NOT invent data).
- Use precise values from the documents. Include units on inputs/results.
- "compliance" field is CRITICAL and must be one of: "compliant", "partial", "non-compliant", or "unknown".
- "pointsAvailable" must reflect the credit; "pointsAchieved" must align with your compliance conclusion.
- Provide detailed "gapAnalysis" explaining what requirements are met/not met.
- Include specific "recommendations" for achieving compliance if non-compliant or partial.
- For IEQCR3, ensure moisture protection (absorptive materials), HVAC protection, filtration rating (e.g., MERV 8/F5), and replacement dates are extracted when present.
- For EA modeling credits, include baseline/proposed summary, percent improvement, unmet load hours (if present) within calculations/results.
- For water/low-emitting/materials credits, include calculators/logs in fileAnalysis.files with role.

Return JSON only.`;
  }

  clearCache() {
    this.promptCache.clear();
    logger.info("Prompt cache cleared");
  }

  getCacheSize() {
    return this.promptCache.size;
  }

  async refreshPromptCache(creditCode, token, categoryCode = null) {
    const cacheKey = `${categoryCode || "unknown"}-${creditCode}`;
    this.promptCache.delete(cacheKey);
    return await this.getPromptForCredit(creditCode, token, categoryCode);
  }
}

module.exports = DynamicPromptManager;
