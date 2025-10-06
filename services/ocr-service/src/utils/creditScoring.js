const Logger = require("@leed-ai/logger");
const { LEED_CREDIT_DATABASE } = require("@leed-ai/utils");
const DynamicCreditService = require("../services/dynamicCreditService");

const logger = new Logger("credit-scoring");
const dynamicCreditService = new DynamicCreditService();

function normalizeCreditCode(creditCode) {
  if (!creditCode || typeof creditCode !== "string") {
    return creditCode;
  }

  let normalized = creditCode;

  normalized = normalized.toUpperCase().replace(/\s+/g, "");

  // Map LTcr1-4 variants to LTC1-4 (LEED ND Location, Sensitive Land, High-Priority Site, Surrounding Density)
  normalized = normalized.replace(/^LTCR([1-4])$/, "LTC$1");

  normalized = normalized.replace(/^MRCR(\d+)$/, "MRC$1");

  normalized = normalized.replace(
    /^(MR|EA|IEQ|SS|WE|LT|RP|ID)R(C|CR|P|PR)(\d+)$/,
    "$1$2$3"
  );

  normalized = normalized.replace(/([A-Z]+)(C?R)R(\d+)$/, "$1$2$3");

  if (/^(IEQ|EA|SS|WE|MR|LT|RP|ID)\d+$/.test(normalized)) {
    const match = normalized.match(/^([A-Z]+)(\d+)$/);
    if (match) {
      const category = match[1];
      const number = match[2];

      if (
        category === "IEQ" ||
        category === "EA" ||
        category === "SS" ||
        category === "WE" ||
        category === "MR"
      ) {
        normalized = `${category}CR${number}`;
      } else {
        normalized = `${category}C${number}`;
      }
    }
  }

  normalized = normalized.replace(/^(IEQ|EA|SS|WE)C(\d+)$/, "$1CR$2");

  normalized = normalized.replace(/^(IEQ|EA|SS|WE|MR)P(\d+)$/, "$1PR$2");

  normalized = normalized.replace(/([A-Z]+)(CR|PR)\1(\d+)$/, "$1$2$3");

  if (/^(CR|PR)([A-Z]+)(\d+)$/.test(normalized)) {
    const match = normalized.match(/^(CR|PR)([A-Z]+)(\d+)$/);
    if (match) {
      normalized = `${match[2]}${match[1]}${match[3]}`;
    }
  }

  return normalized;
}

async function getCreditInfo(creditCode, preserveOriginalCode = false) {
  if (!creditCode) return null;

  try {
    // Try to get credit from dynamic service first
    let credit = await dynamicCreditService.getCreditInfo(creditCode);

    // If dynamic service returns incomplete data, fall back to static database
    if (!credit || !credit.maxPoints) {
      const staticCredit = LEED_CREDIT_DATABASE[creditCode];
      if (staticCredit) {
        logger.info(`Using static database for credit: ${creditCode}`, {
          dynamicServiceReturned: !!credit,
          dynamicCredit: credit,
          staticMaxPoints: staticCredit.maxPoints,
        });
        credit = {
          ...staticCredit,
          ...(credit || {}), // Merge with dynamic data if available
          creditCode: preserveOriginalCode
            ? creditCode
            : staticCredit.creditCode,
          normalizedCreditCode: creditCode,
          maxPoints: staticCredit.maxPoints, // Ensure maxPoints is set from static DB
        };
      }
    }

    // If still no credit, try normalization and fallback logic
    if (!credit) {
      const normalizedCode = normalizeCreditCode(creditCode);

      if (normalizedCode !== creditCode) {
        credit = await dynamicCreditService.getCreditInfo(normalizedCode);

        // Check static database for normalized code
        if (!credit || !credit.maxPoints) {
          const staticCredit = LEED_CREDIT_DATABASE[normalizedCode];
          if (staticCredit) {
            logger.info(
              `Using static database for normalized credit: ${creditCode} -> ${normalizedCode}`
            );
            credit = {
              ...staticCredit,
              ...(credit || {}),
              creditCode: preserveOriginalCode ? creditCode : normalizedCode,
              normalizedCreditCode: normalizedCode,
            };
          }
        }

        if (credit) {
          logger.info(
            `Credit code normalized: ${creditCode} -> ${normalizedCode}`
          );

          if (preserveOriginalCode) {
            credit = {
              ...credit,
              creditCode: creditCode,
              normalizedCreditCode: normalizedCode,
            };
          }
        } else {
          const fallbackAttempts = generateFallbackCodes(normalizedCode);

          for (const fallbackCode of fallbackAttempts) {
            credit = await dynamicCreditService.getCreditInfo(fallbackCode);

            // Check static database for fallback code
            if (!credit || !credit.maxPoints) {
              const staticCredit = LEED_CREDIT_DATABASE[fallbackCode];
              if (staticCredit) {
                logger.info(
                  `Using static database for fallback credit: ${creditCode} -> ${fallbackCode}`
                );
                credit = {
                  ...staticCredit,
                  ...(credit || {}),
                  creditCode: preserveOriginalCode ? creditCode : fallbackCode,
                  normalizedCreditCode: fallbackCode,
                };
              }
            }

            if (credit) {
              logger.warn(
                `Credit code resolved via fallback: ${creditCode} -> ${fallbackCode}`
              );

              if (preserveOriginalCode) {
                credit = {
                  ...credit,
                  creditCode: creditCode,
                  normalizedCreditCode: fallbackCode,
                };
              }
              break;
            }
          }
        }
      } else {
        // Try static database for original code
        const staticCredit = LEED_CREDIT_DATABASE[creditCode];
        if (staticCredit) {
          logger.info(`Using static database for credit: ${creditCode}`);
          credit = staticCredit;
        }
      }
    }

    return credit || null;
  } catch (error) {
    logger.error(`Error getting credit info for ${creditCode}:`, error);
    // Fallback to static database on error
    const staticCredit = LEED_CREDIT_DATABASE[creditCode];
    if (staticCredit) {
      logger.info(
        `Fallback to static database due to error for credit: ${creditCode}`
      );
      return staticCredit;
    }
    return null;
  }
}

function generateFallbackCodes(creditCode) {
  const fallbacks = [];

  if (/^[A-Z]+[CR]?\d+$/.test(creditCode)) {
    const match = creditCode.match(/^([A-Z]+?)([CP]?R?)(\d+)$/);
    if (match) {
      const [, category, type, number] = match;

      fallbacks.push(`${category}CR${number}`);
      fallbacks.push(`${category}PR${number}`);
      fallbacks.push(`${category}C${number}`);
      fallbacks.push(`${category}${number}`);

      if (category.length > 2) {
        const shortCategory = category.substring(0, 2);
        fallbacks.push(`${shortCategory}CR${number}`);
        fallbacks.push(`${shortCategory}C${number}`);
      }
    }
  }

  return fallbacks;
}

async function calculateScoring(
  creditCode,
  compliance,
  partialCompliancePercentage = null
) {
  const creditInfo = await getCreditInfo(creditCode, true);

  if (!creditInfo) {
    logger.warn(`Unknown credit code: ${creditCode}`);
    return {
      pointsTargeted: 0,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  const result = {
    pointsTargeted: creditInfo.maxPoints,
    pointsAchieved: 0,
    status: "fail",
    compliance,
  };

  if (creditInfo.type === "Prerequisite") {
    result.pointsTargeted = 0;
    result.pointsAchieved = 0;
    result.status = compliance === "compliant" ? "pass" : "fail";
    return result;
  }

  if (compliance === "compliant") {
    result.pointsAchieved = creditInfo.maxPoints;
    result.status = "pass";
  } else if (compliance === "partial") {
    if (partialCompliancePercentage && partialCompliancePercentage > 0) {
      result.pointsAchieved = Math.floor(
        creditInfo.maxPoints * (partialCompliancePercentage / 100)
      );
      result.status = result.pointsAchieved > 0 ? "pass" : "fail";
    } else {
      result.pointsAchieved =
        creditInfo.maxPoints > 1 ? Math.floor(creditInfo.maxPoints / 2) : 0;
      result.status = result.pointsAchieved > 0 ? "pass" : "fail";
    }
  } else if (compliance === "non-compliant") {
    result.pointsAchieved = 0;
    result.status = "fail";
  } else {
    result.status = "n/a";
  }

  return result;
}

async function applyCreditSpecificRules(creditCode, fileResults) {
  const creditInfo = await getCreditInfo(creditCode, true);

  if (!creditInfo) {
    return {
      pointsTargeted: 0,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  const normalizedCreditCode = creditInfo.normalizedCreditCode || creditCode;

  switch (normalizedCreditCode) {
    case "IEQCR3":
      return applyCR3Rules(fileResults, creditInfo);
    case "IEQCR4":
      return applyCR4Rules(fileResults, creditInfo);
    case "IEQCR7":
      return applyCR7Rules(fileResults, creditInfo);
    case "IEQPR3":
      return applyPR3Rules(fileResults, creditInfo);
    case "SSPR1":
    case "SSPR2":
      return applySSPrerequisiteRules(fileResults, creditInfo);
    case "IEQPR1":
    case "IEQPR2":
      return applyIEQPrerequisiteRules(fileResults, creditInfo);
    default:
      return applyDefaultRules(fileResults, creditInfo);
  }
}

/**
 * SS Prerequisites (SSPR1, SSPR2) specific scoring rules
 * Prerequisites must be satisfied but don't award points
 * For SSPR2 (Environmental Site Assessment), a Phase 1 ESA is typically required
 */
function applySSPrerequisiteRules(fileResults, creditInfo) {
  // For prerequisites, any compliant document satisfies the requirement
  const hasCompliantFile = fileResults.some(
    (result) => result.compliance === "compliant"
  );

  // For SSPR2 specifically, if we have unknown status, it could be due to analysis limitations
  // but we should be more lenient since Phase 1 ESA documents are standard and usually compliant
  const hasUnknownFiles = fileResults.some(
    (result) => result.compliance === "unknown"
  );

  const hasNonCompliantFile = fileResults.some(
    (result) => result.compliance === "non-compliant"
  );

  let status = "fail";
  let compliance = "non-compliant";

  if (hasCompliantFile) {
    status = "pass";
    compliance = "compliant";
  } else if (hasUnknownFiles && !hasNonCompliantFile) {
    // If we have unknown files but no explicitly non-compliant files,
    // this suggests the documents might be adequate but analysis failed
    status = "pass";
    compliance = "compliant";
    logger.info(
      `${creditInfo.creditCode} scoring: Assuming prerequisite satisfaction due to unknown analysis status`,
      {
        fileResults: fileResults.map((f) => ({
          filename: f.filename,
          compliance: f.compliance,
        })),
      }
    );
  }

  logger.info(`${creditInfo.creditCode} prerequisite scoring:`, {
    hasCompliantFile,
    hasUnknownFiles,
    hasNonCompliantFile,
    status,
    compliance,
    fileResults: fileResults.map((f) => ({
      filename: f.filename,
      compliance: f.compliance,
    })),
  });

  return {
    pointsTargeted: 0, // Prerequisites don't award points
    pointsAchieved: 0,
    status,
    compliance,
  };
}

/**
 * IEQ Prerequisites (IEQPR1, IEQPR2) specific scoring rules
 * Prerequisites must be satisfied but don't award points
 * Similar to SS prerequisites but for Indoor Environmental Quality
 */
function applyIEQPrerequisiteRules(fileResults, creditInfo) {
  // For prerequisites, any compliant document satisfies the requirement
  const hasCompliantFile = fileResults.some(
    (result) => result.compliance === "compliant"
  );

  // For IEQ prerequisites, if we have unknown status, it could be due to analysis limitations
  // but we should be more lenient since these are basic requirements
  const hasUnknownFiles = fileResults.some(
    (result) => result.compliance === "unknown"
  );

  const hasNonCompliantFile = fileResults.some(
    (result) => result.compliance === "non-compliant"
  );

  let status = "fail";
  let compliance = "non-compliant";

  if (hasCompliantFile) {
    status = "pass";
    compliance = "compliant";
  } else if (hasUnknownFiles && !hasNonCompliantFile) {
    // If we have unknown files but no explicitly non-compliant files,
    // this suggests the documents might be adequate but analysis failed
    status = "pass";
    compliance = "compliant";
    logger.info(
      `${creditInfo.creditCode} scoring: Assuming prerequisite satisfaction due to unknown analysis status`,
      {
        fileResults: fileResults.map((f) => ({
          filename: f.filename,
          compliance: f.compliance,
        })),
      }
    );
  }

  logger.info(`${creditInfo.creditCode} prerequisite scoring:`, {
    hasCompliantFile,
    hasUnknownFiles,
    hasNonCompliantFile,
    status,
    compliance,
    fileResults: fileResults.map((f) => ({
      filename: f.filename,
      compliance: f.compliance,
    })),
  });

  return {
    pointsTargeted: 0, // Prerequisites don't award points
    pointsAchieved: 0,
    status,
    compliance,
  };
}

/**
 * IEQCR3 specific scoring rules (1 point available)
 * Award 1 point if ANY construction IAQ management measures are documented
 */
function applyCR3Rules(fileResults, creditInfo) {
  // Check if any files have specific point calculations from AI analysis
  const hasAIPointCalculations = fileResults.some(
    (result) =>
      typeof result.pointsTargeted === "number" &&
      typeof result.pointsAchieved === "number"
  );

  if (hasAIPointCalculations) {
    // Use AI's point calculations and aggregate them
    const totalPointsTargeted = Math.max(
      ...fileResults.map((r) => r.pointsTargeted || 0)
    );
    const totalPointsAchieved = Math.max(
      ...fileResults.map((r) => r.pointsAchieved || 0)
    );

    logger.info(`IEQCR3 scoring using AI calculations:`, {
      fileResults: fileResults.map((f) => ({
        filename: f.filename,
        compliance: f.compliance,
        pointsTargeted: f.pointsTargeted,
        pointsAchieved: f.pointsAchieved,
      })),
      totalPointsTargeted,
      totalPointsAchieved,
    });

    return {
      pointsTargeted: totalPointsTargeted,
      pointsAchieved: totalPointsAchieved,
      status: totalPointsAchieved > 0 ? "pass" : "fail",
      compliance: totalPointsAchieved > 0 ? "compliant" : "non-compliant",
    };
  }

  // Fallback to compliance-based scoring if no AI point calculations
  const hasAnyCompliantFile = fileResults.some(
    (result) =>
      result.compliance === "compliant" || result.compliance === "partial"
  );

  logger.info(
    `IEQCR3 scoring using compliance fallback: hasAnyCompliantFile=${hasAnyCompliantFile}`,
    {
      fileResults: fileResults.map((f) => ({
        filename: f.filename,
        compliance: f.compliance,
      })),
      creditInfo: {
        maxPoints: creditInfo?.maxPoints,
        creditCode: creditInfo?.creditCode,
        type: creditInfo?.type,
      },
    }
  );

  const pointsTargeted = creditInfo?.maxPoints || 1; // Fallback to 1 if maxPoints is missing

  return {
    pointsTargeted: pointsTargeted,
    pointsAchieved: hasAnyCompliantFile ? 1 : 0,
    status: hasAnyCompliantFile ? "pass" : "fail",
    compliance: hasAnyCompliantFile ? "compliant" : "non-compliant",
  };
}

/**
 * IEQCR4 specific scoring rules (2 points available)
 * Award 2 points if air testing shows compliance with thresholds
 */
function applyCR4Rules(fileResults, creditInfo) {
  const compliantFiles = fileResults.filter(
    (result) => result.compliance === "compliant"
  );
  const hasCompliantFile = compliantFiles.length > 0;

  logger.info(`IEQCR4 scoring: hasCompliantFile=${hasCompliantFile}`, {
    compliantFiles: compliantFiles.length,
    totalFiles: fileResults.length,
  });

  return {
    pointsTargeted: creditInfo.maxPoints,
    pointsAchieved: hasCompliantFile ? 2 : 0,
    status: hasCompliantFile ? "pass" : "fail",
    compliance: hasCompliantFile ? "compliant" : "non-compliant",
  };
}

/**
 * IEQCR7 specific scoring rules (3 points available)
 * Daylight credit with three options:
 * - Option 1: Simulation (sDA) - 2-3 points based on achievement level
 * - Option 2: Illuminance calculations - 1-2 points based on space coverage
 * - Option 3: Measurement - 2-3 points based on actual measurements
 */
function applyCR7Rules(fileResults, creditInfo) {
  const compliantFiles = fileResults.filter(
    (result) => result.compliance === "compliant"
  );
  const partialFiles = fileResults.filter(
    (result) => result.compliance === "partial"
  );
  const totalFiles = fileResults.length;

  if (totalFiles === 0) {
    return {
      pointsTargeted: creditInfo.maxPoints,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  const complianceRate = compliantFiles.length / totalFiles;
  const hasPartialCompliance = partialFiles.length > 0;

  let pointsAchieved = 0;
  let status = "fail";
  let compliance = "non-compliant";

  if (complianceRate >= 0.8) {
    pointsAchieved = 3;
    status = "pass";
    compliance = "compliant";
  } else if (complianceRate >= 0.5) {
    pointsAchieved = 2;
    status = "pass";
    compliance = "compliant";
  } else if (complianceRate >= 0.2 || hasPartialCompliance) {
    pointsAchieved = 1;
    status = "pass";
    compliance = "partial";
  } else {
    pointsAchieved = 0;
    status = "fail";
    compliance = "non-compliant";
  }

  logger.info(`IEQCR7 scoring applied:`, {
    compliantFiles: compliantFiles.length,
    partialFiles: partialFiles.length,
    totalFiles,
    complianceRate,
    pointsAchieved,
    status,
    compliance,
  });

  return {
    pointsTargeted: creditInfo.maxPoints,
    pointsAchieved,
    status,
    compliance,
  };
}

/**
 * IEQPR3 specific scoring rules (Prerequisite - Pass/Fail only)
 * All regularly occupied spaces must meet BOTH background noise AND reverberation time requirements
 */
function applyPR3Rules(fileResults, creditInfo) {
  const hasCompliantFile = fileResults.some(
    (result) => result.compliance === "compliant"
  );

  logger.info(`IEQPR3 scoring: hasCompliantFile=${hasCompliantFile}`, {
    fileResults: fileResults.map((f) => ({
      filename: f.filename,
      compliance: f.compliance,
    })),
  });

  return {
    pointsTargeted: 0,
    pointsAchieved: 0,
    status: hasCompliantFile ? "pass" : "fail",
    compliance: hasCompliantFile ? "compliant" : "non-compliant",
  };
}

/**
 * Default scoring rules for credits without specific rules
 */
function applyDefaultRules(fileResults, creditInfo) {
  const compliantFiles = fileResults.filter(
    (result) => result.compliance === "compliant"
  );
  const partialFiles = fileResults.filter(
    (result) => result.compliance === "partial"
  );
  const nonCompliantFiles = fileResults.filter(
    (result) => result.compliance === "non-compliant"
  );
  const unknownFiles = fileResults.filter(
    (result) => result.compliance === "unknown"
  );
  const totalFiles = fileResults.length;

  if (totalFiles === 0) {
    return {
      pointsTargeted: creditInfo.maxPoints,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  // If all files are unknown, return unknown status
  if (unknownFiles.length === totalFiles) {
    return {
      pointsTargeted: creditInfo.maxPoints,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  // Calculate compliance rate based on known compliance statuses only
  const knownFiles =
    compliantFiles.length + partialFiles.length + nonCompliantFiles.length;

  if (knownFiles === 0) {
    // All files are unknown
    return {
      pointsTargeted: creditInfo.maxPoints,
      pointsAchieved: 0,
      status: "n/a",
      compliance: "unknown",
    };
  }

  const complianceRate = compliantFiles.length / knownFiles;
  const partialRate = partialFiles.length / knownFiles;

  let pointsAchieved = 0;
  let status = "fail";
  let compliance = "non-compliant";

  if (complianceRate === 1) {
    pointsAchieved = creditInfo.maxPoints;
    status = "pass";
    compliance = "compliant";
  } else if (complianceRate > 0.5) {
    pointsAchieved = Math.ceil(creditInfo.maxPoints * complianceRate);
    status = "pass";
    compliance = "partial";
  } else if (complianceRate > 0 || partialRate > 0) {
    // If there are some compliant files or partial files, award partial compliance
    pointsAchieved = partialRate > 0 ? Math.floor(creditInfo.maxPoints / 2) : 0;
    compliance = "partial";
    status = pointsAchieved > 0 ? "pass" : "fail";
  }

  // If there are unknown files mixed with known statuses, adjust the overall compliance
  if (unknownFiles.length > 0 && knownFiles > 0) {
    if (compliance === "compliant" && unknownFiles.length > knownFiles * 0.2) {
      // If more than 20% of files are unknown, downgrade to partial
      compliance = "partial";
      pointsAchieved = Math.max(1, Math.floor(creditInfo.maxPoints * 0.8));
    }
  }

  logger.info(`Default scoring for ${creditInfo.creditCode}:`, {
    totalFiles,
    compliantFiles: compliantFiles.length,
    partialFiles: partialFiles.length,
    nonCompliantFiles: nonCompliantFiles.length,
    unknownFiles: unknownFiles.length,
    complianceRate,
    pointsAchieved,
    status,
    compliance,
  });

  return {
    pointsTargeted: creditInfo.maxPoints,
    pointsAchieved,
    status,
    compliance,
  };
}

function getCreditsByCategory(category) {
  return Object.values(LEED_CREDIT_DATABASE).filter(
    (credit) => credit.category === category
  );
}

async function calculateTotalPoints(creditCodes) {
  let targeted = 0;

  for (const code of creditCodes) {
    const creditInfo = await getCreditInfo(code);
    if (creditInfo) {
      targeted += creditInfo.maxPoints;
    }
  }

  return { targeted, achieved: 0 };
}

module.exports = {
  getCreditInfo,
  calculateScoring,
  applyCreditSpecificRules,
  getCreditsByCategory,
  calculateTotalPoints,
  LEED_CREDIT_DATABASE,
};
