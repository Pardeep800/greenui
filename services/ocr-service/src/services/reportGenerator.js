const Logger = require("@leed-ai/logger");
const ChatGPTService = require("./chatgptService");
const AnalysisPostProcessor = require("./analysisPostProcessor");
const AdvancedDocxService = require("./advancedDocxService");
const documentStorageService = require("./documentStorageService");

const logger = new Logger("report-generator");

const { creditNames, categoryMap } = require("../utils/creditNames");
const { compliancePaths } = require("../utils/compliancePaths");
const { defaultRequirements } = require("../utils/defaultRequirements");

class ReportGenerator {
  constructor() {
    this.chatgptService = new ChatGPTService();
    this.postProcessor = new AnalysisPostProcessor();
    this.advancedDocxService = new AdvancedDocxService();
    this.documentStorageService = documentStorageService;
  }

  async generateFinalReport(creditResults, credits) {
    try {
      logger.info("Generating final comprehensive report", {
        creditsProcessed: credits.length,
        totalFiles: this.countTotalFiles(creditResults),
      });

      const reportSections = {
        executiveSummary: await this.generateExecutiveSummary(creditResults),
        creditAnalysis: this.generateCreditAnalysis(creditResults),
        complianceOverview: this.generateComplianceOverview(creditResults),
        recommendations: this.generateRecommendations(creditResults),
        scorecard: this.generateScorecard(creditResults),
        metadata: this.generateMetadata(creditResults),
      };

      // Collect post-processed compliance results from scorecard generation
      const postProcessedCompliance =
        this.getPostProcessedCompliance(creditResults);

      const individualCreditResults =
        await this.generateIndividualCreditResults(
          creditResults,
          credits,
          postProcessedCompliance
        );

      const finalReport = {
        id: `leed_analysis_report`,
        generatedAt: new Date().toISOString(),
        credits: credits,
        ...reportSections,
        ...individualCreditResults,
      };

      logger.info("Final report generated successfully", {
        reportId: finalReport.id,
        totalPointsTargeted: finalReport.scorecard?.totalPointsTargeted || 0,
        totalPointsAchieved: finalReport.scorecard?.totalPointsAchieved || 0,
        individualCredits: Object.keys(individualCreditResults).length,
      });

      return finalReport;
    } catch (error) {
      logger.error("Failed to generate final report:", error);
      throw error;
    }
  }

  async generateExecutiveSummary(creditResults) {
    try {
      const summaryData = this.prepareSummaryData(creditResults);

      const summary =
        await this.chatgptService.generateSummaryReport(creditResults);

      return {
        ...summary,
        projectOverview: {
          creditsAssessed: Object.keys(creditResults).length,
          documentsProcessed: this.countTotalFiles(creditResults),
          overallScore: this.calculateOverallScore(creditResults),
        },
      };
    } catch (error) {
      logger.error("Failed to generate executive summary:", error);
      return this.generateFallbackSummary(creditResults);
    }
  }

  generateCreditAnalysis(creditResults) {
    const analysis = {};

    Object.entries(creditResults).forEach(([credit, files]) => {
      const creditAnalysis = {
        credit,
        filesAnalyzed: Object.keys(files).length,
        results: {},
        summary: {
          compliantFiles: 0,
          nonCompliantFiles: 0,
          partialComplianceFiles: 0,
          unknownFiles: 0,
        },
        detailedAnalysis: {
          gapAnalysis: [],
          recommendations: [],
          scoreCardDetails: {},
        },
      };

      let creditGaps = [];
      let creditRecommendations = [];
      let creditScoreDetails = {};

      Object.entries(files).forEach(([filename, fileData]) => {
        const compliance = fileData.analysis?.compliance || "unknown";

        if (compliance === "compliant") {
          creditAnalysis.summary.compliantFiles++;
        } else if (compliance === "non-compliant") {
          creditAnalysis.summary.nonCompliantFiles++;
        } else if (compliance === "partial") {
          creditAnalysis.summary.partialComplianceFiles++;
        } else {
          creditAnalysis.summary.unknownFiles++;
        }

        const fileResult = {
          filename: fileData.filename,
          compliance,
          pointsTargeted: fileData.analysis?.pointsTargeted || 0,
          pointsAchieved: fileData.analysis?.pointsAchieved || 0,
          gapAnalysis:
            fileData.analysis?.gapAnalysis || "No gap analysis available",
          recommendations:
            fileData.analysis?.recommendations ||
            "No recommendations available",
          processedAt: fileData.processedAt,
          detailedBreakdown: {
            complianceStatus: compliance,
            complianceReasons: this.extractComplianceReasons(fileData.analysis),
            improvementAreas: this.extractImprovementAreas(fileData.analysis),
            strengths: this.extractStrengths(fileData.analysis),
            criticalIssues: this.extractCriticalIssues(fileData.analysis),
          },
        };

        creditAnalysis.results[filename] = fileResult;

        if (fileData.analysis?.gapAnalysis) {
          creditGaps.push({
            filename: filename,
            gap: fileData.analysis.gapAnalysis,
            compliance: compliance,
            severity: this.determineSeverity(compliance),
          });
        }

        if (fileData.analysis?.recommendations) {
          creditRecommendations.push({
            filename: filename,
            recommendation: fileData.analysis.recommendations,
            compliance: compliance,
            priority: this.determinePriority(compliance),
          });
        }
      });

      creditAnalysis.detailedAnalysis = {
        gapAnalysis: this.generateCreditGapAnalysis(creditGaps, credit),
        recommendations: this.generateCreditRecommendations(
          creditRecommendations,
          credit
        ),
        scoreCardDetails: this.generateCreditScoreCardDetails(files, credit),
        complianceSummary: this.generateComplianceSummary(
          creditAnalysis.summary,
          credit
        ),
        nextSteps: this.generateNextSteps(
          creditGaps,
          creditRecommendations,
          credit
        ),
      };

      creditAnalysis.overallCompliance = this.determineCreditCompliance(
        creditAnalysis.summary
      );
      analysis[credit] = creditAnalysis;
    });

    return analysis;
  }

  generateComplianceOverview(creditResults) {
    const overview = {
      totalCredits: Object.keys(creditResults).length,
      compliantCredits: 0,
      nonCompliantCredits: 0,
      partialComplianceCredits: 0,
      unknownCredits: 0,
      complianceRate: 0,
      creditDetails: {},
    };

    Object.entries(creditResults).forEach(([credit, files]) => {
      const creditCompliance = this.calculateCreditCompliance(files);
      overview.creditDetails[credit] = creditCompliance;

      switch (creditCompliance.overallStatus) {
        case "compliant":
          overview.compliantCredits++;
          break;
        case "non-compliant":
          overview.nonCompliantCredits++;
          break;
        case "partial":
          overview.partialComplianceCredits++;
          break;
        default:
          overview.unknownCredits++;
      }
    });

    overview.complianceRate =
      overview.totalCredits > 0
        ? Math.round((overview.compliantCredits / overview.totalCredits) * 100)
        : 0;

    return overview;
  }

  generateRecommendations(creditResults) {
    const recommendations = {
      critical: [],
      important: [],
      suggested: [],
      review: [],
      byCredit: {},
      summary: {
        totalRecommendations: 0,
        criticalCount: 0,
        importantCount: 0,
        suggestedCount: 0,
        reviewCount: 0,
      },
      detailedAnalysis: {
        timeframePriorities: {
          immediate: [],
          shortTerm: [],
          mediumTerm: [],
          longTerm: [],
        },
        categoryBreakdown: {
          documentation: [],
          testing: [],
          implementation: [],
          process: [],
          general: [],
        },
      },
    };

    Object.entries(creditResults).forEach(([credit, files]) => {
      const creditRecommendations = [];

      Object.values(files).forEach((file) => {
        if (file.analysis?.recommendations) {
          const recItem = {
            filename: file.filename,
            recommendations: file.analysis.recommendations,
            compliance: file.analysis.compliance,
            priority: this.determinePriority(file.analysis.compliance),
            category: this.categorizeRecommendation(
              file.analysis.recommendations
            ),
            timeframe: this.determineTimeframe(file.analysis.compliance),
            estimatedEffort: this.estimateEffort(file.analysis.recommendations),
            expectedImpact: this.estimateImpact(file.analysis.compliance),
          };

          creditRecommendations.push(recItem);
        }
      });

      recommendations.byCredit[credit] = creditRecommendations;

      creditRecommendations.forEach((item) => {
        // Log the item for debugging
        logger.debug(`Processing recommendation item:`, {
          filename: item.filename,
          priority: item.priority,
          compliance: item.compliance,
          recommendations: item.recommendations ? "present" : "missing",
        });

        // Validate and fix priority before using it
        let finalPriority = item.priority;
        if (!recommendations[finalPriority]) {
          logger.warn(
            `Unknown priority type: ${finalPriority}, defaulting to 'review'`
          );
          finalPriority = "review";
        }

        const recWithCredit = {
          credit,
          filename: item.filename,
          recommendation: item.recommendations,
          priority: finalPriority,
          category: item.category,
          timeframe: item.timeframe,
          estimatedEffort: item.estimatedEffort,
          expectedImpact: item.expectedImpact,
        };

        // Ensure recommendations array exists and is an array
        if (!Array.isArray(recommendations[finalPriority])) {
          logger.error(
            `Priority array ${finalPriority} is not an array, reinitializing`
          );
          recommendations[finalPriority] = [];
        }

        recommendations[finalPriority].push(recWithCredit);
        recommendations.summary.totalRecommendations++;

        // Ensure the count property exists before incrementing
        const countProperty = `${finalPriority}Count`;
        if (recommendations.summary[countProperty] !== undefined) {
          recommendations.summary[countProperty]++;
        } else {
          logger.warn(`Unknown priority count property: ${countProperty}`);
          if (!recommendations.summary.reviewCount)
            recommendations.summary.reviewCount = 0;
          recommendations.summary.reviewCount++;
        }

        // Add to timeframe priorities with safety checks
        const timeframePriorities =
          recommendations.detailedAnalysis.timeframePriorities;
        if (item.timeframe === "immediate") {
          if (Array.isArray(timeframePriorities.immediate)) {
            timeframePriorities.immediate.push(recWithCredit);
          }
        } else if (item.timeframe === "short-term") {
          if (Array.isArray(timeframePriorities.shortTerm)) {
            timeframePriorities.shortTerm.push(recWithCredit);
          }
        } else if (item.timeframe === "medium-term") {
          if (Array.isArray(timeframePriorities.mediumTerm)) {
            timeframePriorities.mediumTerm.push(recWithCredit);
          }
        } else {
          if (Array.isArray(timeframePriorities.longTerm)) {
            timeframePriorities.longTerm.push(recWithCredit);
          }
        }

        // Add to category breakdown with safety checks
        const categoryBreakdown =
          recommendations.detailedAnalysis.categoryBreakdown;
        const categoryArray = categoryBreakdown[item.category];
        if (Array.isArray(categoryArray)) {
          categoryArray.push(recWithCredit);
        } else {
          logger.warn(
            `Category ${item.category} array not found, defaulting to general`
          );
          if (Array.isArray(categoryBreakdown.general)) {
            categoryBreakdown.general.push(recWithCredit);
          }
        }
      });
    });

    recommendations.insights = {
      mostCriticalCredits: this.identifyMostCriticalCredits(creditResults),
      quickWins: recommendations.suggested.filter(
        (r) => r.estimatedEffort === "low"
      ),
      highImpactActions: recommendations.critical
        .concat(recommendations.important)
        .filter((r) => r.expectedImpact === "high"),
      resourceIntensiveActions: recommendations.critical
        .concat(recommendations.important)
        .filter((r) => r.estimatedEffort === "high"),
    };

    return recommendations;
  }

  async generateScorecard(creditResults) {
    const scorecard = {
      totalPointsTargeted: 0,
      totalPointsAchieved: 0,
      efficiencyRate: 0,
      creditScores: {},
      summary: {
        maxPossibleScore: 0,
        currentScore: 0,
        potentialScore: 0,
      },
    };

    for (const [credit, files] of Object.entries(creditResults)) {
      const creditScore = {
        credit,
        pointsTargeted: 0,
        pointsAchieved: 0,
        filesContributing: 0,
        bestCase: 0,
        detailedBreakdown: {
          fileScores: [],
          complianceDistribution: {
            compliant: 0,
            nonCompliant: 0,
            partial: 0,
            unknown: 0,
          },
          averageCompliance: 0,
          riskLevel: "unknown",
        },
      };

      const fileResults = [];
      Object.values(files).forEach((file) => {
        if (file.analysis) {
          const fileCompliance = file.analysis.compliance || "unknown";
          fileResults.push({
            filename: file.filename || "unknown",
            compliance: fileCompliance,
          });

          creditScore.detailedBreakdown.fileScores.push({
            filename: file.filename,
            pointsTargeted: file.analysis.pointsTargeted || 0,
            pointsAchieved: file.analysis.pointsAchieved || 0,
            compliance: fileCompliance,
            gapSeverity: this.determineSeverity(fileCompliance),
          });

          if (fileCompliance === "compliant") {
            creditScore.detailedBreakdown.complianceDistribution.compliant++;
          } else if (fileCompliance === "non-compliant") {
            creditScore.detailedBreakdown.complianceDistribution.nonCompliant++;
          } else if (fileCompliance === "partial") {
            creditScore.detailedBreakdown.complianceDistribution.partial++;
          } else {
            creditScore.detailedBreakdown.complianceDistribution.unknown++;
          }

          creditScore.pointsTargeted = Math.max(
            creditScore.pointsTargeted,
            file.analysis.pointsTargeted || 0
          );
          creditScore.pointsAchieved = Math.max(
            creditScore.pointsAchieved,
            file.analysis.pointsAchieved || 0
          );
          creditScore.filesContributing++;
        }
      });

      const totalFiles = creditScore.detailedBreakdown.fileScores.length;
      if (totalFiles > 0) {
        const compliantFiles =
          creditScore.detailedBreakdown.complianceDistribution.compliant;
        creditScore.detailedBreakdown.averageCompliance = Math.round(
          (compliantFiles / totalFiles) * 100
        );

        const nonCompliantFiles =
          creditScore.detailedBreakdown.complianceDistribution.nonCompliant;
        if (nonCompliantFiles === 0) {
          creditScore.detailedBreakdown.riskLevel = "low";
        } else if (nonCompliantFiles <= totalFiles * 0.3) {
          creditScore.detailedBreakdown.riskLevel = "medium";
        } else {
          creditScore.detailedBreakdown.riskLevel = "high";
        }
      }

      if (fileResults.length > 0) {
        const creditLevelScoring =
          await this.postProcessor.processMultipleResults(fileResults, credit);

        creditScore.pointsTargeted = Math.max(
          creditScore.pointsTargeted,
          creditLevelScoring.pointsTargeted
        );
        creditScore.pointsAchieved = Math.max(
          creditScore.pointsAchieved,
          creditLevelScoring.pointsAchieved
        );

        logger.debug(`Credit-level scoring for ${credit}:`, {
          fileCount: fileResults.length,
          creditLevelScoring,
          finalScore: {
            targeted: creditScore.pointsTargeted,
            achieved: creditScore.pointsAchieved,
          },
          detailedBreakdown: creditScore.detailedBreakdown,
        });
      }

      scorecard.creditScores[credit] = creditScore;
      scorecard.totalPointsTargeted += creditScore.pointsTargeted;
      scorecard.totalPointsAchieved += creditScore.pointsAchieved;
    }

    scorecard.efficiencyRate =
      scorecard.totalPointsTargeted > 0
        ? Math.round(
            (scorecard.totalPointsAchieved / scorecard.totalPointsTargeted) *
              100
          )
        : 0;

    scorecard.summary = {
      maxPossibleScore: scorecard.totalPointsTargeted,
      currentScore: scorecard.totalPointsAchieved,
      potentialScore: scorecard.totalPointsTargeted,
    };

    logger.info("Generated scorecard:", {
      totalCredits: Object.keys(creditResults).length,
      totalPointsTargeted: scorecard.totalPointsTargeted,
      totalPointsAchieved: scorecard.totalPointsAchieved,
      efficiencyRate: scorecard.efficiencyRate,
    });

    return scorecard;
  }

  generateMetadata(creditResults) {
    let totalTokensUsed = 0;
    let totalCost = 0;
    const processingTimes = [];

    Object.values(creditResults).forEach((files) => {
      Object.values(files).forEach((file) => {
        if (file.analysis?.metadata) {
          totalTokensUsed += file.analysis.metadata.tokensUsed || 0;
          totalCost += file.analysis.metadata.cost || 0;
        }
      });
    });

    return {
      processingStatistics: {
        totalFiles: this.countTotalFiles(creditResults),
        totalCredits: Object.keys(creditResults).length,
        totalTokensUsed,
        totalCost: Math.round(totalCost * 100) / 100,
        averageProcessingTime:
          processingTimes.length > 0
            ? processingTimes.reduce((a, b) => a + b, 0) /
              processingTimes.length
            : 0,
      },
      technicalDetails: {
        aiModel: "gpt-4o",
        serviceVersion: "1.0.0",
        processingMethod: "document-extraction-and-analysis",
        generatedAt: new Date().toISOString(),
      },
    };
  }

  countTotalFiles(creditResults) {
    return Object.values(creditResults).reduce(
      (total, files) => total + Object.keys(files).length,
      0
    );
  }

  calculateOverallScore(creditResults) {
    const scorecard = this.generateScorecard(creditResults);
    return {
      achieved: scorecard.totalPointsAchieved,
      targeted: scorecard.totalPointsTargeted,
      percentage: scorecard.efficiencyRate,
    };
  }

  calculateCreditCompliance(files) {
    const statuses = Object.values(files)
      .map((file) => file.analysis?.compliance || "unknown")
      .filter((status) => status !== "unknown");

    const compliant = statuses.filter((s) => s === "compliant").length;
    const nonCompliant = statuses.filter((s) => s === "non-compliant").length;
    const partial = statuses.filter((s) => s === "partial").length;

    let overallStatus = "unknown";
    if (compliant > 0 && nonCompliant === 0 && partial === 0) {
      overallStatus = "compliant";
    } else if (compliant === 0 && nonCompliant > 0) {
      overallStatus = "non-compliant";
    } else if (compliant > 0 || partial > 0) {
      overallStatus = "partial";
    }

    return {
      overallStatus,
      fileStatuses: {
        compliant,
        nonCompliant,
        partial,
        unknown: files.length - statuses.length,
      },
      totalFiles: Object.keys(files).length,
    };
  }

  determineCreditCompliance(summary) {
    if (summary.compliantFiles > 0 && summary.nonCompliantFiles === 0) {
      return "compliant";
    } else if (summary.compliantFiles === 0 && summary.nonCompliantFiles > 0) {
      return "non-compliant";
    } else if (
      summary.compliantFiles > 0 ||
      summary.partialComplianceFiles > 0
    ) {
      return "partial";
    }
    return "unknown";
  }

  determineRecommendationPriority(compliance) {
    switch (compliance) {
      case "non-compliant":
        return "critical";
      case "partial":
        return "important";
      case "compliant":
        return "suggested";
      default:
        return "important";
    }
  }

  determineTimeframe(compliance) {
    switch (compliance) {
      case "non-compliant":
        return "immediate";
      case "partial":
        return "short-term";
      case "compliant":
        return "medium-term";
      default:
        return "short-term";
    }
  }

  estimateEffort(recommendation) {
    let recText = "";
    if (typeof recommendation === "string") {
      recText = recommendation.toLowerCase();
    } else if (Array.isArray(recommendation)) {
      recText = recommendation.join(" ").toLowerCase();
    } else if (typeof recommendation === "object" && recommendation !== null) {
      recText = JSON.stringify(recommendation).toLowerCase();
    } else {
      recText = String(recommendation).toLowerCase();
    }

    if (
      recText.includes("implement") ||
      recText.includes("establish") ||
      recText.includes("develop") ||
      recText.includes("design")
    ) {
      return "high";
    }

    if (
      recText.includes("update") ||
      recText.includes("revise") ||
      recText.includes("enhance") ||
      recText.includes("training")
    ) {
      return "medium";
    }

    if (
      recText.includes("document") ||
      recText.includes("record") ||
      recText.includes("label") ||
      recText.includes("organize")
    ) {
      return "low";
    }

    return "medium";
  }

  estimateImpact(compliance) {
    switch (compliance) {
      case "non-compliant":
        return "high";
      case "partial":
        return "medium";
      case "compliant":
        return "low";
      default:
        return "medium";
    }
  }

  identifyMostCriticalCredits(creditResults) {
    const creditCriticality = [];

    Object.entries(creditResults).forEach(([credit, files]) => {
      let criticalCount = 0;
      let totalFiles = 0;

      Object.values(files).forEach((file) => {
        if (file.analysis?.compliance === "non-compliant") {
          criticalCount++;
        }
        totalFiles++;
      });

      const criticalityScore =
        totalFiles > 0 ? (criticalCount / totalFiles) * 100 : 0;

      creditCriticality.push({
        credit,
        criticalityScore,
        criticalFiles: criticalCount,
        totalFiles,
      });
    });

    return creditCriticality
      .filter((c) => c.criticalityScore > 0)
      .sort((a, b) => b.criticalityScore - a.criticalityScore)
      .slice(0, 3);
  }

  generateFallbackSummary(creditResults) {
    return {
      executiveSummary: "Analysis completed with basic processing",
      overallCompliance: "partial",
      totalPointsTargeted: 0,
      totalPointsAchieved: 0,
      complianceRate: "0%",
      keyFindings: ["Basic analysis completed"],
      strategicRecommendations: [
        "Review results and consult LEED professional",
      ],
      riskAssessment: "Unable to assess risks with basic processing",
      nextSteps: ["Complete detailed analysis"],
      metadata: {
        generatedAt: new Date().toISOString(),
        tokensUsed: 0,
        cost: 0,
      },
    };
  }

  extractComplianceReasons(analysis) {
    if (!analysis) return [];

    const reasons = [];
    if (analysis.gapAnalysis) {
      const gapText = analysis.gapAnalysis.toLowerCase();
      if (gapText.includes("lacks") || gapText.includes("missing")) {
        reasons.push("Missing required documentation");
      }
      if (
        gapText.includes("does not meet") ||
        gapText.includes("non-compliant")
      ) {
        reasons.push("Does not meet LEED requirements");
      }
      if (gapText.includes("partially") || gapText.includes("some")) {
        reasons.push("Partial compliance achieved");
      }
    }
    return reasons.length > 0 ? reasons : ["Analysis completed"];
  }

  extractImprovementAreas(analysis) {
    if (!analysis || !analysis.recommendations) return [];

    const areas = [];

    let recText = "";
    if (typeof analysis.recommendations === "string") {
      recText = analysis.recommendations.toLowerCase();
    } else if (Array.isArray(analysis.recommendations)) {
      recText = analysis.recommendations.join(" ").toLowerCase();
    } else if (typeof analysis.recommendations === "object") {
      recText = JSON.stringify(analysis.recommendations).toLowerCase();
    } else {
      recText = String(analysis.recommendations).toLowerCase();
    }

    if (recText.includes("document") || recText.includes("report")) {
      areas.push("Documentation improvements needed");
    }
    if (recText.includes("implement") || recText.includes("establish")) {
      areas.push("Implementation of additional measures");
    }
    if (recText.includes("testing") || recText.includes("measurement")) {
      areas.push("Testing and verification requirements");
    }
    if (recText.includes("training") || recText.includes("procedure")) {
      areas.push("Process and training enhancements");
    }

    return areas.length > 0 ? areas : ["General improvements recommended"];
  }

  extractStrengths(analysis) {
    if (!analysis) return [];

    const strengths = [];
    if (analysis.compliance === "compliant") {
      strengths.push("Meets LEED requirements");
    }
    if (analysis.gapAnalysis) {
      const gapText = analysis.gapAnalysis.toLowerCase();
      if (gapText.includes("demonstrates") || gapText.includes("includes")) {
        strengths.push("Good documentation practices");
      }
      if (gapText.includes("compliant") || gapText.includes("meets")) {
        strengths.push("Compliance achieved in key areas");
      }
    }
    return strengths;
  }

  extractCriticalIssues(analysis) {
    if (!analysis) return [];

    const issues = [];
    if (analysis.compliance === "non-compliant") {
      issues.push("Non-compliance with LEED requirements");
    }
    if (analysis.gapAnalysis) {
      const gapText = analysis.gapAnalysis.toLowerCase();
      if (gapText.includes("critical") || gapText.includes("major")) {
        issues.push("Critical compliance gaps identified");
      }
      if (gapText.includes("fails") || gapText.includes("unable")) {
        issues.push("Failure to meet minimum requirements");
      }
    }
    return issues;
  }

  determineSeverity(compliance) {
    switch (compliance) {
      case "non-compliant":
        return "high";
      case "partial":
        return "medium";
      case "compliant":
        return "low";
      default:
        return "unknown";
    }
  }

  determinePriority(compliance) {
    // Ensure compliance is a valid string
    if (!compliance || typeof compliance !== "string") {
      logger.warn(
        `Invalid compliance value: ${compliance}, defaulting to 'review'`
      );
      return "review";
    }

    const normalizedCompliance = compliance.toLowerCase().trim();

    switch (normalizedCompliance) {
      case "non-compliant":
        return "critical";
      case "partial":
        return "important";
      case "compliant":
        return "suggested";
      default:
        logger.warn(
          `Unknown compliance value: ${compliance}, defaulting to 'review'`
        );
        return "review";
    }
  }

  generateCreditGapAnalysis(gaps, credit) {
    if (!gaps || gaps.length === 0) {
      return {
        summary: "No significant gaps identified",
        details: [],
        overallRisk: "low",
      };
    }

    const highSeverityGaps = gaps.filter((g) => g.severity === "high");
    const mediumSeverityGaps = gaps.filter((g) => g.severity === "medium");

    return {
      summary: `${gaps.length} gap(s) identified for ${credit}`,
      details: gaps.map((gap) => ({
        filename: gap.filename,
        description: gap.gap,
        severity: gap.severity,
        complianceImpact: gap.compliance,
      })),
      overallRisk:
        highSeverityGaps.length > 0
          ? "high"
          : mediumSeverityGaps.length > 0
            ? "medium"
            : "low",
      criticalGaps: highSeverityGaps.length,
      moderateGaps: mediumSeverityGaps.length,
    };
  }

  generateCreditRecommendations(recommendations, credit) {
    if (!recommendations || recommendations.length === 0) {
      return {
        summary: "No specific recommendations required",
        actions: [],
        timeframe: "immediate",
      };
    }

    const criticalActions = recommendations.filter(
      (r) => r.priority === "critical"
    );
    const importantActions = recommendations.filter(
      (r) => r.priority === "important"
    );

    return {
      summary: `${recommendations.length} recommendation(s) for ${credit}`,
      actions: recommendations.map((rec) => ({
        filename: rec.filename,
        description: rec.recommendation,
        priority: rec.priority,
        category: this.categorizeRecommendation(rec.recommendation),
      })),
      timeframe:
        criticalActions.length > 0
          ? "immediate"
          : importantActions.length > 0
            ? "short-term"
            : "long-term",
      criticalActions: criticalActions.length,
      importantActions: importantActions.length,
    };
  }

  categorizeRecommendation(recommendation) {
    let recText = "";
    if (typeof recommendation === "string") {
      recText = recommendation.toLowerCase();
    } else if (Array.isArray(recommendation)) {
      recText = recommendation.join(" ").toLowerCase();
    } else if (typeof recommendation === "object" && recommendation !== null) {
      recText = JSON.stringify(recommendation).toLowerCase();
    } else {
      recText = String(recommendation).toLowerCase();
    }

    if (recText.includes("document") || recText.includes("report")) {
      return "documentation";
    }
    if (recText.includes("test") || recText.includes("measure")) {
      return "testing";
    }
    if (recText.includes("implement") || recText.includes("install")) {
      return "implementation";
    }
    if (recText.includes("train") || recText.includes("procedure")) {
      return "process";
    }
    return "general";
  }

  generateCreditScoreCardDetails(files, credit) {
    const fileScores = Object.values(files).map((file) => ({
      filename: file.filename,
      pointsTargeted: file.analysis?.pointsTargeted || 0,
      pointsAchieved: file.analysis?.pointsAchieved || 0,
      compliance: file.analysis?.compliance || "unknown",
    }));

    const totalTargeted = Math.max(
      ...fileScores.map((f) => f.pointsTargeted),
      0
    );
    const totalAchieved = Math.max(
      ...fileScores.map((f) => f.pointsAchieved),
      0
    );

    return {
      creditCode: credit,
      totalPointsTargeted: totalTargeted,
      totalPointsAchieved: totalAchieved,
      efficiencyRate:
        totalTargeted > 0
          ? Math.round((totalAchieved / totalTargeted) * 100)
          : 0,
      fileBreakdown: fileScores,
      status:
        totalAchieved === totalTargeted
          ? "achieved"
          : totalAchieved > 0
            ? "partial"
            : "not-achieved",
    };
  }

  generateComplianceSummary(summary, credit) {
    const total =
      summary.compliantFiles +
      summary.nonCompliantFiles +
      summary.partialComplianceFiles +
      summary.unknownFiles;

    return {
      creditCode: credit,
      totalFiles: total,
      compliantFiles: summary.compliantFiles,
      nonCompliantFiles: summary.nonCompliantFiles,
      partialComplianceFiles: summary.partialComplianceFiles,
      unknownFiles: summary.unknownFiles,
      complianceRate:
        total > 0 ? Math.round((summary.compliantFiles / total) * 100) : 0,
      overallStatus: this.determineCreditCompliance(summary),
    };
  }

  generateNextSteps(gaps, recommendations, credit) {
    const steps = [];

    const criticalGaps = gaps.filter((g) => g.severity === "high");
    const criticalRecs = recommendations.filter(
      (r) => r.priority === "critical"
    );

    if (criticalGaps.length > 0) {
      steps.push({
        step: 1,
        action: "Address critical compliance gaps",
        description: `Review and resolve ${criticalGaps.length} critical gap(s) identified`,
        timeframe: "immediate",
        priority: "high",
      });
    }

    if (criticalRecs.length > 0) {
      steps.push({
        step: steps.length + 1,
        action: "Implement critical recommendations",
        description: `Execute ${criticalRecs.length} critical recommendation(s)`,
        timeframe: "short-term",
        priority: "high",
      });
    }

    steps.push({
      step: steps.length + 1,
      action: "Conduct follow-up review",
      description: "Review implementation and verify compliance improvements",
      timeframe: "medium-term",
      priority: "medium",
    });

    if (steps.length === 1) {
      steps.push({
        step: 2,
        action: "Continue monitoring",
        description:
          "Maintain current compliance status and monitor for any changes",
        timeframe: "ongoing",
        priority: "low",
      });
    }

    return steps;
  }

  async getPostProcessedCompliance(creditResults) {
    const postProcessedCompliance = {};

    for (const credit of Object.keys(creditResults)) {
      const creditFiles = creditResults[credit];
      if (!creditFiles) continue;

      const fileResults = Object.values(creditFiles).map((file) => ({
        filename: file.filename,
        compliance: file.analysis?.compliance || "unknown",
      }));

      if (fileResults.length > 0) {
        const creditLevelScoring =
          await this.postProcessor.processMultipleResults(fileResults, credit);

        postProcessedCompliance[credit] = {
          compliance: creditLevelScoring.compliance,
          status: creditLevelScoring.status,
          pointsTargeted: creditLevelScoring.pointsTargeted,
          pointsAchieved: creditLevelScoring.pointsAchieved,
        };

        logger.info(`Post-processed compliance for ${credit}:`, {
          compliance: creditLevelScoring.compliance,
          status: creditLevelScoring.status,
          pointsTargeted: creditLevelScoring.pointsTargeted,
          pointsAchieved: creditLevelScoring.pointsAchieved,
          fullCreditLevelScoring: creditLevelScoring,
        });
      }
    }

    return postProcessedCompliance;
  }

  async generateIndividualCreditResults(
    creditResults,
    credits,
    postProcessedCompliance = {}
  ) {
    const individualResults = {};

    for (const creditCode of credits) {
      const creditFiles = creditResults[creditCode];
      if (!creditFiles) return;

      const isPrerequisite = creditCode.includes("PR");
      const creditType = isPrerequisite ? "Prerequisite" : "Credit";

      const fileCompliances = Object.values(creditFiles).map(
        (file) => file.analysis?.compliance || "unknown"
      );

      const compliantFiles = fileCompliances.filter(
        (c) => c === "compliant"
      ).length;
      const nonCompliantFiles = fileCompliances.filter(
        (c) => c === "non-compliant"
      ).length;
      const partialFiles = fileCompliances.filter(
        (c) => c === "partial"
      ).length;
      const totalFiles = fileCompliances.length;

      let overallStatus = "unknown";
      let status = "n/a";

      // Use post-processed compliance if available, otherwise calculate from files
      if (postProcessedCompliance[creditCode]) {
        overallStatus = postProcessedCompliance[creditCode].compliance;
        status = postProcessedCompliance[creditCode].status;
        logger.info(
          `Using post-processed compliance for ${creditCode}: ${overallStatus}`
        );
      } else {
        // Fallback to original logic if post-processed compliance not available
        if (isPrerequisite) {
          if (compliantFiles > 0 && nonCompliantFiles === 0) {
            overallStatus = "compliant";
            status = "pass";
          } else if (nonCompliantFiles > 0) {
            overallStatus = "non-compliant";
            status = "fail";
          } else {
            overallStatus = "unknown";
            status = "n/a";
          }
        } else {
          if (
            compliantFiles > 0 &&
            nonCompliantFiles === 0 &&
            partialFiles === 0
          ) {
            overallStatus = "compliant";
            status = "pass";
          } else if (compliantFiles === 0 && nonCompliantFiles > 0) {
            overallStatus = "non-compliant";
            status = "fail";
          } else if (compliantFiles > 0 || partialFiles > 0) {
            overallStatus = "partial";
            status = "partial";
          } else {
            overallStatus = "unknown";
            status = "n/a";
          }
        }
      }

      // Use post-processed points if available, otherwise calculate them
      let creditScore;
      if (postProcessedCompliance[creditCode]) {
        creditScore = {
          pointsTargeted:
            postProcessedCompliance[creditCode].pointsTargeted || 0,
          pointsAchieved:
            postProcessedCompliance[creditCode].pointsAchieved || 0,
        };
      } else {
        creditScore = await this.calculateCreditPoints(creditFiles, creditCode);
      }

      // Ensure we have valid point values, fallback to credit database if needed
      if (!creditScore.pointsTargeted || creditScore.pointsTargeted === 0) {
        try {
          const { getCreditInfo } = require("../utils/creditScoring");
          const creditInfo = await getCreditInfo(creditCode);
          if (creditInfo && creditInfo.maxPoints) {
            creditScore.pointsTargeted = creditInfo.maxPoints;
            // If we had compliance but no points achieved, award points for compliant credits
            if (
              overallStatus === "compliant" &&
              creditScore.pointsAchieved === 0
            ) {
              creditScore.pointsAchieved = creditInfo.maxPoints;
            }
          }
        } catch (error) {
          logger.warn(`Failed to get credit info for ${creditCode}:`, error);
        }
      }

      // Ensure we never have null values
      creditScore.pointsTargeted = creditScore.pointsTargeted || 0;
      creditScore.pointsAchieved = creditScore.pointsAchieved || 0;

      logger.info(`Final credit score for ${creditCode}:`, {
        creditScore,
        overallStatus,
        status,
        postProcessedAvailable: !!postProcessedCompliance[creditCode],
        postProcessedData: postProcessedCompliance[creditCode],
      });

      const detailedGaps = this.generateDetailedGaps(creditFiles, creditCode);

      const detailedRecommendations = this.generateDetailedRecommendations(
        creditFiles,
        creditCode
      );

      const fileAnalysis = {};
      Object.entries(creditFiles).forEach(([filename, fileData]) => {
        fileAnalysis[filename] = {
          filename: fileData.filename,
          compliance: fileData.analysis?.compliance || "unknown",
          pointsTargeted: fileData.analysis?.pointsTargeted || 0,
          pointsAchieved: fileData.analysis?.pointsAchieved || 0,
          gapAnalysis:
            fileData.analysis?.gapAnalysis || "No gap analysis available",
          recommendations:
            fileData.analysis?.recommendations ||
            "No recommendations available",
          processedAt: fileData.processedAt,

          detailedBreakdown: {
            complianceStatus: fileData.analysis?.compliance || "unknown",
            complianceReasons: this.extractComplianceReasons(fileData.analysis),
            improvementAreas: this.extractImprovementAreas(fileData.analysis),
            strengths: this.extractStrengths(fileData.analysis),
            criticalIssues: this.extractCriticalIssues(fileData.analysis),
            riskLevel: this.determineSeverity(
              fileData.analysis?.compliance || "unknown"
            ),
          },
        };
      });

      individualResults[creditCode] = {
        credit: creditCode,
        creditName: this.getCreditFullName(creditCode),
        creditType: creditType,
        isPrerequisite: isPrerequisite,

        overallCompliance: overallStatus,
        status: status,
        pointsTargeted: creditScore.pointsTargeted,
        pointsAchieved: creditScore.pointsAchieved,
        efficiencyRate:
          creditScore.pointsTargeted > 0
            ? Math.round(
                (creditScore.pointsAchieved / creditScore.pointsTargeted) * 100
              )
            : 0,

        filesAnalyzed: totalFiles,
        fileAnalysis: fileAnalysis,

        summary: {
          compliantFiles: compliantFiles,
          nonCompliantFiles: nonCompliantFiles,
          partialComplianceFiles: partialFiles,
          unknownFiles:
            totalFiles - (compliantFiles + nonCompliantFiles + partialFiles),
          totalFiles: totalFiles,
          complianceRate:
            totalFiles > 0
              ? Math.round((compliantFiles / totalFiles) * 100)
              : 0,
        },

        detailedAnalysis: {
          gapAnalysis: detailedGaps,
          recommendations: detailedRecommendations,
          keyFindings: this.generateKeyFindings(creditFiles, creditCode),
          riskAssessment: this.generateRiskAssessment(
            creditFiles,
            creditCode,
            overallStatus
          ),
          nextSteps: this.generateCreditNextSteps(
            creditFiles,
            creditCode,
            overallStatus
          ),
          complianceBreakdown: this.generateComplianceBreakdown(
            creditFiles,
            creditCode
          ),
        },

        scorecard: {
          creditCode: creditCode,
          creditName: this.getCreditFullName(creditCode),
          type: creditType,
          status: status,
          pointsTargeted: creditScore.pointsTargeted,
          pointsAchieved: creditScore.pointsAchieved,
          filesContributing: totalFiles,
          performance: this.getCreditPerformance(overallStatus, creditScore),
          summary: this.generateCreditSummary(
            creditFiles,
            creditCode,
            overallStatus
          ),
        },

        processedAt: new Date().toISOString(),
        metadata: {
          filesProcessed: totalFiles,
          avgProcessingTime: this.calculateAverageProcessingTime(creditFiles),
          tokensUsed: this.calculateTotalTokens(creditFiles),
          lastUpdated: new Date().toISOString(),
        },
      };
    }

    return individualResults;
  }

  async calculateCreditPoints(creditFiles, creditCode) {
    let maxTargeted = 0;
    let maxAchieved = 0;

    Object.values(creditFiles).forEach((file) => {
      if (file.analysis) {
        maxTargeted = Math.max(maxTargeted, file.analysis.pointsTargeted || 0);
        maxAchieved = Math.max(maxAchieved, file.analysis.pointsAchieved || 0);
      }
    });

    const fileResults = Object.values(creditFiles).map((file) => ({
      filename: file.filename || "unknown",
      compliance: file.analysis?.compliance || "unknown",
    }));

    try {
      const creditLevelScoring =
        await this.postProcessor.processMultipleResults(
          fileResults,
          creditCode
        );
      maxTargeted = Math.max(
        maxTargeted,
        creditLevelScoring.pointsTargeted || 0
      );
      maxAchieved = Math.max(
        maxAchieved,
        creditLevelScoring.pointsAchieved || 0
      );

      logger.info(`Credit level scoring for ${creditCode}:`, {
        fileResults,
        creditLevelScoring,
        finalMaxTargeted: maxTargeted,
        finalMaxAchieved: maxAchieved,
      });
    } catch (error) {
      logger.warn(
        `Failed to apply credit-level scoring for ${creditCode}:`,
        error
      );
    }

    // If we still don't have targeted points, fall back to credit database
    if (maxTargeted === 0) {
      try {
        const { getCreditInfo } = require("../utils/creditScoring");
        const creditInfo = await getCreditInfo(creditCode);
        if (creditInfo && creditInfo.maxPoints) {
          maxTargeted = creditInfo.maxPoints;
          logger.info(`Using fallback credit info for ${creditCode}:`, {
            creditInfo,
            maxTargeted,
          });
        }
      } catch (error) {
        logger.warn(
          `Failed to get fallback credit info for ${creditCode}:`,
          error
        );
      }
    }

    return {
      pointsTargeted: maxTargeted,
      pointsAchieved: maxAchieved,
    };
  }

  generateDetailedGaps(creditFiles, creditCode) {
    const gaps = [];
    const gapTexts = new Set();

    Object.entries(creditFiles).forEach(([filename, fileData]) => {
      if (fileData.analysis?.gapAnalysis) {
        const gapText = fileData.analysis.gapAnalysis;
        if (!gapTexts.has(gapText)) {
          gapTexts.add(gapText);
          gaps.push({
            filename: filename,
            description: gapText,
            severity: this.determineSeverity(
              fileData.analysis?.compliance || "unknown"
            ),
            compliance: fileData.analysis?.compliance || "unknown",
            category: this.categorizeGap(gapText),
            impact: this.assessGapImpact(
              gapText,
              fileData.analysis?.compliance
            ),
            urgency: this.determineUrgency(fileData.analysis?.compliance),
          });
        }
      }
    });

    return {
      totalGaps: gaps.length,
      criticalGaps: gaps.filter((g) => g.severity === "high").length,
      moderateGaps: gaps.filter((g) => g.severity === "medium").length,
      minorGaps: gaps.filter((g) => g.severity === "low").length,
      gaps: gaps,
      overallRisk: this.assessOverallRisk(gaps),
      summary:
        gaps.length > 0
          ? `${gaps.length} compliance gap(s) identified for ${creditCode}`
          : `No significant gaps identified for ${creditCode}`,
    };
  }

  generateDetailedRecommendations(creditFiles, creditCode) {
    const recommendations = [];
    const recTexts = new Set();

    Object.entries(creditFiles).forEach(([filename, fileData]) => {
      if (fileData.analysis?.recommendations) {
        let recText;

        if (typeof fileData.analysis.recommendations === "string") {
          recText = fileData.analysis.recommendations;
        } else if (Array.isArray(fileData.analysis.recommendations)) {
          recText = fileData.analysis.recommendations.join(" ");
        } else if (
          typeof fileData.analysis.recommendations === "object" &&
          fileData.analysis.recommendations !== null
        ) {
          recText = JSON.stringify(fileData.analysis.recommendations);
        } else {
          recText = String(fileData.analysis.recommendations);
        }

        if (!recTexts.has(recText)) {
          recTexts.add(recText);
          recommendations.push({
            filename: filename,
            description: recText,
            priority: this.determinePriority(
              fileData.analysis?.compliance || "unknown"
            ),
            category: this.categorizeRecommendation(recText),
            timeframe: this.determineTimeframe(
              fileData.analysis?.compliance || "unknown"
            ),
            effort: this.estimateEffort(recText),
            impact: this.estimateImpact(
              fileData.analysis?.compliance || "unknown"
            ),
            costEstimate: this.estimateCost(recText),
            implementationSteps: this.generateImplementationSteps(recText),
          });
        }
      }
    });

    return {
      totalRecommendations: recommendations.length,
      criticalRecommendations: recommendations.filter(
        (r) => r.priority === "critical"
      ).length,
      importantRecommendations: recommendations.filter(
        (r) => r.priority === "important"
      ).length,
      suggestedRecommendations: recommendations.filter(
        (r) => r.priority === "suggested"
      ).length,
      recommendations: recommendations,
      priorityMatrix: this.createPriorityMatrix(recommendations),
      summary:
        recommendations.length > 0
          ? `${recommendations.length} recommendation(s) identified for ${creditCode}`
          : `No specific recommendations required for ${creditCode}`,
    };
  }

  getCreditFullName(creditCode) {
    return creditNames[creditCode] || creditCode;
  }

  generateKeyFindings(creditFiles, creditCode) {
    const findings = [];
    const compliantFiles = Object.values(creditFiles).filter(
      (f) => f.analysis?.compliance === "compliant"
    ).length;
    const nonCompliantFiles = Object.values(creditFiles).filter(
      (f) => f.analysis?.compliance === "non-compliant"
    ).length;
    const totalFiles = Object.values(creditFiles).length;

    if (compliantFiles > 0) {
      findings.push(
        `${compliantFiles} out of ${totalFiles} files demonstrate compliance with ${creditCode} requirements`
      );
    }

    if (nonCompliantFiles > 0) {
      findings.push(
        `${nonCompliantFiles} files require additional work to meet ${creditCode} compliance standards`
      );
    }

    Object.values(creditFiles).forEach((file) => {
      if (file.analysis?.gapAnalysis) {
        const gapText = file.analysis.gapAnalysis.toLowerCase();
        if (gapText.includes("demonstrates") || gapText.includes("compliant")) {
          if (!findings.some((f) => f.includes("strong documentation"))) {
            findings.push(
              "Strong documentation practices identified in several areas"
            );
          }
        }
        if (gapText.includes("lacks") || gapText.includes("missing")) {
          if (!findings.some((f) => f.includes("documentation gaps"))) {
            findings.push("Documentation gaps identified that need attention");
          }
        }
      }
    });

    return findings.length > 0
      ? findings
      : ["Analysis completed for all submitted documents"];
  }

  generateRiskAssessment(creditFiles, creditCode, overallStatus) {
    let riskLevel = "low";
    let riskFactors = [];

    const nonCompliantFiles = Object.values(creditFiles).filter(
      (f) => f.analysis?.compliance === "non-compliant"
    ).length;
    const totalFiles = Object.values(creditFiles).length;

    if (overallStatus === "non-compliant") {
      riskLevel = "high";
      riskFactors.push(
        "Credit non-compliance may impact overall LEED certification level"
      );
      riskFactors.push(
        "Immediate action required to address compliance issues"
      );
    } else if (overallStatus === "partial") {
      riskLevel = "medium";
      riskFactors.push("Partial compliance achieved, but improvements needed");
      riskFactors.push("Risk of point loss if issues are not addressed");
    } else if (overallStatus === "compliant") {
      riskLevel = "low";
      riskFactors.push("Credit compliance achieved successfully");
      riskFactors.push("Continue monitoring to maintain compliance status");
    }

    if (nonCompliantFiles > totalFiles * 0.5) {
      riskFactors.push("Majority of files require compliance improvements");
    }

    return {
      level: riskLevel,
      factors: riskFactors,
      impact: this.assessRiskImpact(riskLevel, creditCode),
      mitigation: this.generateRiskMitigation(riskLevel, overallStatus),
    };
  }

  generateCreditNextSteps(creditFiles, creditCode, overallStatus) {
    const steps = [];
    let stepNumber = 1;

    if (overallStatus === "non-compliant") {
      steps.push({
        step: stepNumber++,
        action: "Address critical compliance issues",
        description: `Review and resolve non-compliance issues for ${creditCode}`,
        priority: "high",
        timeframe: "immediate",
        responsible: "Project Team Lead",
      });
    }

    if (overallStatus === "partial") {
      steps.push({
        step: stepNumber++,
        action: "Complete partial compliance items",
        description: "Address remaining items to achieve full compliance",
        priority: "medium",
        timeframe: "short-term",
        responsible: "Technical Specialist",
      });
    }

    steps.push({
      step: stepNumber++,
      action: "Documentation review and verification",
      description: "Verify all documentation is complete and accurate",
      priority: overallStatus === "compliant" ? "low" : "medium",
      timeframe: "short-term",
      responsible: "Quality Manager",
    });

    steps.push({
      step: stepNumber++,
      action: "Final compliance check",
      description: "Conduct final review before LEED submission",
      priority: "medium",
      timeframe: "before-submission",
      responsible: "LEED Coordinator",
    });

    return steps;
  }

  categorizeGap(gapText) {
    const text = gapText.toLowerCase();
    if (text.includes("document") || text.includes("report"))
      return "documentation";
    if (text.includes("test") || text.includes("measure")) return "testing";
    if (text.includes("implement") || text.includes("install"))
      return "implementation";
    if (text.includes("procedure") || text.includes("protocol"))
      return "process";
    return "general";
  }

  assessGapImpact(gapText, compliance) {
    if (compliance === "non-compliant") return "high";
    if (compliance === "partial") return "medium";
    return "low";
  }

  determineUrgency(compliance) {
    switch (compliance) {
      case "non-compliant":
        return "immediate";
      case "partial":
        return "short-term";
      case "compliant":
        return "low";
      default:
        return "medium";
    }
  }

  assessOverallRisk(gaps) {
    const highRiskGaps = gaps.filter((g) => g.severity === "high").length;
    const mediumRiskGaps = gaps.filter((g) => g.severity === "medium").length;

    if (highRiskGaps > 0) return "high";
    if (mediumRiskGaps > gaps.length * 0.5) return "medium";
    return "low";
  }

  estimateCost(recommendation) {
    const recText = recommendation.toLowerCase();
    if (recText.includes("implement") || recText.includes("install"))
      return "high";
    if (recText.includes("update") || recText.includes("revise"))
      return "medium";
    return "low";
  }

  generateImplementationSteps(recommendation) {
    const steps = [];
    const recText = recommendation.toLowerCase();

    if (recText.includes("document")) {
      steps.push("Gather required documentation");
      steps.push("Review and organize documents");
      steps.push("Submit for review");
    } else if (recText.includes("test") || recText.includes("measure")) {
      steps.push("Plan testing/measurement approach");
      steps.push("Execute testing procedures");
      steps.push("Analyze and document results");
    } else {
      steps.push("Review requirements");
      steps.push("Develop implementation plan");
      steps.push("Execute and document");
    }

    return steps;
  }

  createPriorityMatrix(recommendations) {
    return {
      highPriorityHighImpact: recommendations.filter(
        (r) => r.priority === "critical" && r.impact === "high"
      ).length,
      highPriorityMediumImpact: recommendations.filter(
        (r) => r.priority === "critical" && r.impact === "medium"
      ).length,
      mediumPriorityHighImpact: recommendations.filter(
        (r) => r.priority === "important" && r.impact === "high"
      ).length,
      lowPriorityActions: recommendations.filter(
        (r) => r.priority === "suggested"
      ).length,
    };
  }

  getCreditPerformance(overallStatus, creditScore) {
    const performance = {
      status: overallStatus,
      score: `${creditScore.pointsAchieved}/${creditScore.pointsTargeted}`,
      percentage:
        creditScore.pointsTargeted > 0
          ? Math.round(
              (creditScore.pointsAchieved / creditScore.pointsTargeted) * 100
            )
          : 0,
    };

    if (performance.percentage === 100) {
      performance.grade = "Excellent";
    } else if (performance.percentage >= 75) {
      performance.grade = "Good";
    } else if (performance.percentage >= 50) {
      performance.grade = "Fair";
    } else {
      performance.grade = "Needs Improvement";
    }

    return performance;
  }

  generateCreditSummary(creditFiles, creditCode, overallStatus) {
    const totalFiles = Object.values(creditFiles).length;
    const compliantFiles = Object.values(creditFiles).filter(
      (f) => f.analysis?.compliance === "compliant"
    ).length;

    let summary = `${creditCode} analysis completed for ${totalFiles} document(s). `;

    if (overallStatus === "compliant") {
      summary += `Credit requirements fully satisfied with ${compliantFiles} compliant file(s).`;
    } else if (overallStatus === "partial") {
      summary += `Partial compliance achieved with ${compliantFiles} of ${totalFiles} files meeting requirements.`;
    } else if (overallStatus === "non-compliant") {
      summary +=
        "Credit requirements not met. Additional work required for compliance.";
    } else {
      summary += "Analysis completed. Review findings for next steps.";
    }

    return summary;
  }

  generateComplianceBreakdown(creditFiles, creditCode) {
    const breakdown = {};

    Object.entries(creditFiles).forEach(([filename, fileData]) => {
      const compliance = fileData.analysis?.compliance || "unknown";
      if (!breakdown[compliance]) {
        breakdown[compliance] = [];
      }
      breakdown[compliance].push({
        filename: filename,
        pointsAchieved: fileData.analysis?.pointsAchieved || 0,
        pointsTargeted: fileData.analysis?.pointsTargeted || 0,
      });
    });

    return breakdown;
  }

  calculateAverageProcessingTime(creditFiles) {
    return 0;
  }

  calculateTotalTokens(creditFiles) {
    let totalTokens = 0;
    Object.values(creditFiles).forEach((file) => {
      if (file.analysis?.metadata?.tokensUsed) {
        totalTokens += file.analysis.metadata.tokensUsed;
      }
    });
    return totalTokens;
  }

  assessRiskImpact(riskLevel, creditCode) {
    const isPrerequisite = creditCode.includes("PR");

    if (isPrerequisite) {
      if (riskLevel === "high") {
        return "Critical - Prerequisite failure prevents LEED certification";
      } else if (riskLevel === "medium") {
        return "Moderate - May affect prerequisite compliance";
      } else {
        return "Low - Prerequisite requirements satisfied";
      }
    } else {
      if (riskLevel === "high") {
        return "High - Credit non-compliance affects total point score";
      } else if (riskLevel === "medium") {
        return "Medium - Partial point loss possible";
      } else {
        return "Low - Credit compliance maintained";
      }
    }
  }

  generateRiskMitigation(riskLevel, overallStatus) {
    const mitigation = [];

    if (riskLevel === "high") {
      mitigation.push("Immediate action required to address non-compliance");
      mitigation.push("Engage technical specialists for resolution");
      mitigation.push("Consider alternative compliance paths if available");
    } else if (riskLevel === "medium") {
      mitigation.push("Address partial compliance items promptly");
      mitigation.push("Implement quality control measures");
      mitigation.push("Schedule regular progress reviews");
    } else {
      mitigation.push("Continue current practices");
      mitigation.push("Monitor for any changes in requirements");
      mitigation.push("Maintain documentation quality");
    }

    return mitigation;
  }

  generateFallbackSummary(creditResults) {
    return {
      executiveSummary: "Analysis completed with basic processing",
      overallCompliance: "partial",
      totalPointsTargeted: 0,
      totalPointsAchieved: 0,
      complianceRate: "0%",
      keyFindings: ["Report generated with limited analysis capabilities"],
      strategicRecommendations: [
        "Manual review recommended for detailed assessment",
      ],
      riskAssessment: "Unable to perform comprehensive risk analysis",
      nextSteps: [
        "Conduct detailed manual review",
        "Implement identified recommendations",
      ],
      metadata: {
        generatedAt: new Date().toISOString(),
        tokensUsed: 0,
        cost: 0,
      },
    };
  }

  prepareSummaryData(creditResults) {
    return Object.entries(creditResults).map(([credit, files]) => ({
      credit,
      filesProcessed: Object.keys(files).length,
      results: Object.values(files).map((file) => ({
        filename: file.filename,
        compliance: file.analysis?.compliance || "unknown",
        pointsAchieved: file.analysis?.pointsAchieved || 0,
        pointsTargeted: file.analysis?.pointsTargeted || 0,
      })),
    }));
  }

  async generateDocuments(results, jobContext) {
    try {
      logger.info("Generating documents for OCR results", {
        jobId: jobContext.jobId,
        credits: jobContext.credits,
      });

      const documents = {};

      if (results?.creditAnalysis) {
        for (const [creditCode, creditData] of Object.entries(
          results.creditAnalysis
        )) {
          documents[creditCode] = await this.generateCreditDocuments(
            creditCode,
            creditData,
            results,
            jobContext
          );
        }

        // Skip project-wide scorecard generation since PROJECT_SCORECARD generator doesn't exist
        // Individual credit scorecards are handled by the credit-specific DOCX generators
        logger.info(
          "Skipping project-wide scorecard generation - using individual credit documents instead"
        );
      }

      logger.info("Documents generated successfully", {
        jobId: jobContext.jobId,
        documentCount: Object.keys(documents).length,
      });

      return documents;
    } catch (error) {
      logger.error("Failed to generate documents:", {
        jobId: jobContext.jobId,
        error: error.message,
      });
      throw error;
    }
  }

  async generateCreditDocuments(
    creditCode,
    creditData,
    fullResults,
    jobContext
  ) {
    try {
      logger.info(`Generating DOCX documents for credit: ${creditCode}`);

      const documents = {
        gaps: [],
        suggestions: [],
        submissions: [],
        scorecard: [],
      };

      const isPrerequisite =
        creditCode.toLowerCase().includes("pr") ||
        creditCode.toLowerCase().includes("prereq");

      const pointsAchieved = this.calculateCreditPointsAchieved(creditData);
      const pointsAvailable = this.getCreditPointsAvailable(creditCode);
      const hasFullScore = pointsAchieved >= pointsAvailable;

      logger.info(
        `Credit ${creditCode}: isPrerequisite=${isPrerequisite}, hasFullScore=${hasFullScore}, pointsAchieved=${pointsAchieved}/${pointsAvailable}`
      );

      // Generate credit-specific DOCX documents based on templates
      try {
        logger.info(
          `Generating DOCX documents from templates for ${creditCode}`
        );

        const docxDocuments = await this.generateCreditDocxDocuments(
          creditCode,
          creditData,
          fullResults,
          jobContext
        );

        // Upload DOCX documents
        for (const docxDoc of docxDocuments) {
          try {
            const uploadResult =
              await this.documentStorageService.uploadGeneratedDocument(
                {
                  filename: docxDoc.filename,
                  content: docxDoc.content,
                  buffer: docxDoc.buffer,
                  type: docxDoc.type,
                },
                jobContext,
                creditCode,
                "submissions"
              );

            if (uploadResult.success) {
              documents.submissions.push({
                name: docxDoc.name,
                content: docxDoc.content,
                type: docxDoc.type,
                filename: docxDoc.filename,
                url: uploadResult.url,
                download_url: uploadResult.url,
                documentId: uploadResult.documentId,
                upload_id: uploadResult.documentId,
                size: docxDoc.size,
                mimeType: docxDoc.mimeType,
                templateName: docxDoc.templateName,
              });
              logger.info(
                `DOCX document uploaded to Azure: ${uploadResult.url}`
              );
            } else {
              // Fallback to localhost URL when upload fails
              documents.submissions.push({
                name: docxDoc.name,
                content: docxDoc.content,
                type: docxDoc.type,
                filename: docxDoc.filename,
                url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${docxDoc.filename}`,
                download_url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${docxDoc.filename}`,
                size: docxDoc.size,
                mimeType: docxDoc.mimeType,
                templateName: docxDoc.templateName,
              });
              logger.warn(
                `Failed to upload DOCX document, using localhost fallback:`,
                uploadResult.error
              );
            }
          } catch (uploadError) {
            // Fallback to localhost URL when upload throws error
            documents.submissions.push({
              name: docxDoc.name,
              content: docxDoc.content,
              type: docxDoc.type,
              filename: docxDoc.filename,
              url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${docxDoc.filename}`,
              download_url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${docxDoc.filename}`,
              size: docxDoc.size,
              mimeType: docxDoc.mimeType,
              templateName: docxDoc.templateName,
            });
            logger.error(
              `Failed to upload DOCX document for ${creditCode}:`,
              uploadError
            );
          }
        }

        logger.info(`DOCX documents generated successfully for ${creditCode}`, {
          documentCount: docxDocuments.length,
        });
      } catch (docxError) {
        logger.error(
          `Failed to generate DOCX documents for ${creditCode}:`,
          docxError
        );
      }

      logger.info(`Document generation completed for ${creditCode}`, {
        gaps: documents.gaps.length,
        suggestions: documents.suggestions.length,
        submissions: documents.submissions.length,
        scorecards: documents.scorecard.length,
      });

      return documents;
    } catch (error) {
      logger.error(
        `Failed to generate documents for credit ${creditCode}:`,
        error
      );
      throw error;
    }
  }

  async generateCreditDocxDocuments(
    creditCode,
    creditData,
    fullResults,
    jobContext
  ) {
    try {
      logger.info(`Generating DOCX documents for credit: ${creditCode}`);

      const documents = [];
      const templateData = await this.prepareCreditTemplateData(
        creditCode,
        creditData,
        fullResults,
        jobContext
      );

      // Get available templates for this credit using the new service
      const availableTemplates =
        this.advancedDocxService.getAvailableTemplatesForCredit(creditCode);

      // Select only the most relevant templates for this credit/category
      const selectedTemplates = this.selectTemplatesForCredit(
        creditCode
      ).filter((t) => availableTemplates.includes(t));
      const templatesToGenerate =
        selectedTemplates.length > 0 ? selectedTemplates : availableTemplates;

      // Debug logging for template selection
      logger.info(`Template selection debug for ${creditCode}:`, {
        availableTemplates,
        selectedTemplates,
        templatesToGenerate,
      });

      for (const templateName of templatesToGenerate) {
        try {
          const docxDocument =
            await this.advancedDocxService.generateDocumentFromCredit(
              creditCode,
              templateData,
              templateName
            );
          documents.push(docxDocument);
          logger.info(`Generated DOCX document: ${docxDocument.name}`);
        } catch (templateError) {
          logger.warn(
            `Failed to generate document from template ${templateName}: ${templateError.message}`
          );
        }
      }

      // If no documents were generated, create a default management plan
      if (documents.length === 0) {
        logger.info(
          `No templates succeeded, generating default management plan for ${creditCode}`
        );
        try {
          const defaultDocument =
            await this.advancedDocxService.generateDocumentFromCredit(
              creditCode,
              templateData,
              "management-plan"
            );
          documents.push(defaultDocument);
        } catch (defaultError) {
          logger.error("Failed to generate default document:", defaultError);
        }
      }

      return documents;
    } catch (error) {
      logger.error(
        `Failed to generate DOCX documents for ${creditCode}:`,
        error
      );
      return [];
    }
  }

  selectTemplatesForCredit(creditCode) {
    const code = String(creditCode || "").toUpperCase();

    // Prerequisites
    if (code.startsWith("IEQPR"))
      return ["credit-form", "compliance-report", "assessment-report"];
    if (code.startsWith("WEPR")) return ["credit-form", "compliance-report"];
    if (code.startsWith("EAPR")) {
      if (code === "EAPR2")
        return ["management-plan", "compliance-report", "credit-form"]; // Fundamental Cx
      return ["compliance-report", "credit-form"]; // Minimum Energy Performance and others
    }
    if (code.startsWith("MRPR") || code.startsWith("SSPR"))
      return ["credit-form", "management-plan"];

    // IEQ Credits
    if (code.startsWith("IEQCR")) {
      if (code === "IEQCR3")
        return ["credit-form", "management-plan", "compliance-report"]; // CIQMP
      if (code === "IEQCR4") return ["credit-form", "compliance-report"]; // Low-emitting
      return ["credit-form", "compliance-report"];
    }

    // EA Credits
    if (code.startsWith("EACR")) {
      return ["compliance-report", "credit-form"];
    }

    // WE Credits
    if (code.startsWith("WECR")) {
      return ["compliance-report", "credit-form"];
    }

    // MR Credits
    if (code.startsWith("MRC")) {
      return ["compliance-report", "credit-form"];
    }

    // SS Credits
    if (code.startsWith("SSCR")) {
      return ["compliance-report", "credit-form"];
    }

    // LT Credits
    if (code.startsWith("LTC") || code.startsWith("LTCR")) {
      return ["compliance-report", "credit-form"];
    }

    // Innovation/Regional Priority
    if (code.startsWith("IDC") || code.startsWith("IDCR"))
      return ["credit-form", "compliance-report"];
    if (code.startsWith("RPC")) return ["credit-form", "compliance-report"];

    // Default
    return ["compliance-report", "credit-form"];
  }

  async getEnhancedProjectInfo(jobContext, fullResults) {
    try {
      // First priority: Use jobContext data (now populated with real project data from controller)
      if (
        jobContext &&
        jobContext.projectName &&
        jobContext.projectName !== "LEED Project"
      ) {
        console.log("Using REAL project info from jobContext");
        const projectInfo = {
          projectName: jobContext.projectName,
          projectNumber: jobContext.projectNumber,
          projectType: jobContext.projectType,
          projectLocation: jobContext.projectLocation,
          owner: jobContext.owner || "TBD",
          architect: jobContext.architect || "TBD",
          contractor: jobContext.contractor || "TBD",
          leedConsultant: "GREEN AI Platform",
        };
        console.log("Real project info:", projectInfo);
        return projectInfo;
      }

      // Second priority: Get project info from fullResults
      if (fullResults?.projectInfo) {
        console.log("Using project info from fullResults");
        return {
          projectName:
            fullResults.projectInfo.projectName || fullResults.projectInfo.name,
          projectNumber:
            fullResults.projectInfo.projectNumber ||
            fullResults.projectInfo.number,
          projectType:
            fullResults.projectInfo.projectType || fullResults.projectInfo.type,
          projectLocation:
            fullResults.projectInfo.projectLocation ||
            fullResults.projectInfo.location,
          owner: fullResults.projectInfo.owner,
          architect: fullResults.projectInfo.architect,
          contractor: fullResults.projectInfo.contractor,
          leedConsultant: fullResults.projectInfo.leedConsultant,
        };
      }

      // Third priority: Use any available jobContext data
      if (jobContext) {
        console.log("Using fallback project info from jobContext");
        const projectInfo = {
          projectName: jobContext.projectName || "LEED Project",
          projectNumber: jobContext.projectNumber || "N/A",
          projectType: jobContext.projectType || "Schools",
          projectLocation: jobContext.projectLocation || "N/A",
          owner: jobContext.owner || "TBD",
          architect: jobContext.architect || "TBD",
          contractor: jobContext.contractor || "TBD",
          leedConsultant: "GREEN AI Platform",
        };
        console.log("Fallback project info:", projectInfo);
        return projectInfo;
      }

      // Last resort: Try to get project info from project service API
      if (jobContext?.projectId) {
        console.log(
          "Attempting to fetch project info from project service",
          jobContext.projectId
        );

        try {
          // Try to fetch from project service using HTTP request
          const axios = require("axios");
          const projectServiceUrl =
            process.env.PROJECT_SERVICE_URL || "http://project-service:3003";

          const response = await axios.get(
            `${projectServiceUrl}/api/projects/${jobContext.projectId}`,
            {
              headers: {
                Authorization: `Bearer ${jobContext.authToken || ""}`,
                "Content-Type": "application/json",
              },
              timeout: 5000, // 5 second timeout
            }
          );

          if (response.data && response.data.success && response.data.data) {
            const project = response.data.data;
            logger.info(
              "Successfully fetched project info from project service"
            );
            return {
              projectName: project.name || project.projectName,
              projectNumber:
                project.number || project.projectNumber || project.id,
              projectType: project.type || project.projectType || "Building",
              projectLocation:
                project.location || project.address || project.projectLocation,
              owner: project.owner || project.ownerName,
              architect: project.architect || project.architectName,
              contractor: project.contractor || project.contractorName,
              leedConsultant: project.leedConsultant || "GREEN AI Platform",
            };
          }
        } catch (apiError) {
          logger.warn("Failed to fetch project info from project service", {
            error: apiError.message,
          });
        }
      }

      // Try to get project info from stored job data in Redis
      if (jobContext?.jobId) {
        try {
          const jobData = await redis.get(`ocr:job:${jobContext.jobId}`);
          if (jobData) {
            const parsedJobData = JSON.parse(jobData);
            if (parsedJobData.projectInfo) {
              logger.info("Using project info from stored job data");
              return {
                projectName:
                  parsedJobData.projectInfo.projectName ||
                  parsedJobData.projectInfo.name,
                projectNumber:
                  parsedJobData.projectInfo.projectNumber ||
                  parsedJobData.projectInfo.number,
                projectType:
                  parsedJobData.projectInfo.projectType ||
                  parsedJobData.projectInfo.type,
                projectLocation:
                  parsedJobData.projectInfo.projectLocation ||
                  parsedJobData.projectInfo.location,
                owner: parsedJobData.projectInfo.owner,
                architect: parsedJobData.projectInfo.architect,
                contractor: parsedJobData.projectInfo.contractor,
                leedConsultant: parsedJobData.projectInfo.leedConsultant,
              };
            }
          }
        } catch (redisError) {
          logger.warn("Failed to fetch project info from Redis", {
            error: redisError.message,
          });
        }
      }

      // Extract any project info that might be embedded in the analysis results
      if (fullResults?.analysis) {
        const analysisText = JSON.stringify(fullResults.analysis);
        const projectData = this.extractProjectInfoFromAnalysis(analysisText);
        if (projectData && Object.keys(projectData).length > 0) {
          logger.info("Extracted project info from analysis results");
          return projectData;
        }
      }

      // Return fallback values with improved defaults
      logger.warn("No project info found, using fallback values");
      return {
        projectName:
          jobContext?.projectName || fullResults?.projectName || "LEED Project",
        projectNumber:
          jobContext?.projectNumber || fullResults?.projectNumber || "N/A",
        projectType:
          jobContext?.projectType || fullResults?.projectType || "Schools",
        projectLocation:
          jobContext?.projectLocation || fullResults?.projectLocation || "N/A",
        owner: jobContext?.owner || fullResults?.owner || "TBD",
        architect: jobContext?.architect || fullResults?.architect || "TBD",
        contractor: jobContext?.contractor || fullResults?.contractor || "TBD",
        leedConsultant: jobContext?.leedConsultant || "GREEN AI Platform",
      };
    } catch (error) {
      logger.error("Error in getEnhancedProjectInfo:", error);
      return {
        projectName: "LEED Project",
        projectNumber: "N/A",
        projectType: "Schools",
        projectLocation: "N/A",
        owner: "TBD",
        architect: "TBD",
        contractor: "TBD",
        leedConsultant: "GREEN AI Platform",
      };
    }
  }

  extractProjectInfoFromAnalysis(analysisText) {
    const projectInfo = {};

    // Use regex to extract common project information patterns
    const patterns = {
      projectName: /project\s*name[:\s]+([^.\n,;]+)/i,
      owner: /owner[:\s]+([^.\n,;]+)/i,
      contractor: /contractor[:\s]+([^.\n,;]+)/i,
      architect: /architect[:\s]+([^.\n,;]+)/i,
      location: /location[:\s]+([^.\n,;]+)/i,
    };

    for (const [key, pattern] of Object.entries(patterns)) {
      const match = analysisText.match(pattern);
      if (match && match[1]) {
        projectInfo[key] = match[1].trim();
      }
    }

    return projectInfo;
  }

  async prepareCreditTemplateData(
    creditCode,
    creditData,
    fullResults,
    jobContext
  ) {
    try {
      const projectInfo = await this.getEnhancedProjectInfo(
        jobContext,
        fullResults
      );

      const analysisData = this.extractAnalysisData(creditData, fullResults);
      const fileAnalysisData = this.extractFileAnalysisData(creditData);
      const recommendationsData = this.extractRecommendationsData(
        creditData,
        fullResults
      );

      // Debug logging to understand data structure
      logger.info("Template data preparation debug:", {
        creditCode,
        hasFileAnalysisData: Boolean(fileAnalysisData),
        fileAnalysisDataStructure: fileAnalysisData
          ? Object.keys(fileAnalysisData)
          : null,
        fileDetailsCount:
          fileAnalysisData && fileAnalysisData.fileDetails
            ? fileAnalysisData.fileDetails.length
            : 0,
        hasCreditDataResults: Boolean(creditData && creditData.results),
        creditDataResultsCount:
          creditData && creditData.results
            ? Object.keys(creditData.results).length
            : 0,
        hasFullResults: Boolean(fullResults),
        pointsAchieved: this.calculateCreditPointsAchieved(creditData),
        pointsAvailable: this.getCreditPointsAvailable(creditCode),
      });

      const templateData = {
        projectName:
          projectInfo.projectName ||
          this.extractFromAnalysis(analysisData, "project.*name") ||
          "Project Name",
        projectNumber:
          projectInfo.projectNumber ||
          this.extractFromAnalysis(
            analysisData,
            "project.*number|project.*id"
          ) ||
          `PRJ-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`,
        projectType:
          projectInfo.projectType ||
          this.extractFromAnalysis(
            analysisData,
            "project.*type|building.*type"
          ) ||
          "Building Project",
        projectLocation:
          projectInfo.projectLocation ||
          this.extractFromAnalysis(
            analysisData,
            "project.*location|address|city|country"
          ) ||
          "Location Not Specified",
        owner:
          projectInfo.owner ||
          this.extractFromAnalysis(analysisData, "owner|client") ||
          "Owner Not Specified",
        architect:
          projectInfo.architect ||
          this.extractFromAnalysis(analysisData, "architect|design.*firm") ||
          "Architect Not Specified",
        contractor:
          projectInfo.contractor ||
          this.extractFromAnalysis(
            analysisData,
            "contractor|construction.*company"
          ) ||
          "Contractor Not Specified",
        leedConsultant: projectInfo.leedConsultant || "GREEN AI Platform",
        generatedDate: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        documentVersion: this.generateDocumentVersion(creditData, analysisData),
        documentNumber: this.generateDocumentNumber(creditCode, jobContext),
        creditCode,
        creditName: this.getCreditDisplayName(creditCode),
        creditType: creditCode.includes("PR") ? "Prerequisite" : "Credit",
        pointsAvailable: this.getCreditPointsAvailable(creditCode),
        pointsAchieved: this.calculateCreditPointsAchieved(creditData),
        complianceStatus: this.getComplianceStatus(creditData, analysisData),
        analysisSummary: this.getAnalysisSummary(creditData, analysisData),
        executiveSummary: this.getExecutiveSummary(
          creditData,
          analysisData,
          fullResults
        ),
        overallAssessment: this.getOverallAssessment(creditData, analysisData),
        keyFindings: this.getKeyFindings(creditData, analysisData, fullResults),
        fileAnalysis: fileAnalysisData,
        recommendations: this.getRecommendations(creditData, fullResults),
        criticalRecommendations: recommendationsData.critical || [],
        importantRecommendations: recommendationsData.important || [],
        suggestedRecommendations: recommendationsData.suggested || [],
        requirements: this.getConstructionRequirements(
          creditCode,
          creditData,
          fullResults
        ),
        implementationStrategy: this.getImplementationStrategy(
          creditCode,
          creditData,
          fullResults
        ),
        monitoringPlan: this.getMonitoringPlan(
          creditCode,
          creditData,
          fullResults
        ),
        hvacProtectionMeasures: this.getHvacProtectionMeasures(
          creditData,
          analysisData
        ),
        sourceControlMeasures: this.getSourceControlMeasures(
          creditData,
          analysisData
        ),
        pathwayInterruption: this.getPathwayInterruption(
          creditData,
          analysisData
        ),
        implementationSchedule: this.getImplementationSchedule(
          creditData,
          analysisData
        ),
        monitoringRequirements: this.getMonitoringRequirements(
          creditCode,
          creditData
        ),
        verificationMethods: this.getVerificationMethods(
          creditCode,
          creditData
        ),
        reviewedBy:
          jobContext.reviewedBy ||
          this.extractFromAnalysis(
            analysisData,
            "reviewed.*by|project.*manager"
          ) ||
          "Project Team",
        approvedBy:
          jobContext.approvedBy ||
          this.extractFromAnalysis(
            analysisData,
            "approved.*by|leed.*ap|consultant"
          ) ||
          "LEED Professional",
        analysisResults: this.getDetailedAnalysisResults(
          creditData,
          fullResults
        ),
        detailedAnalysis: this.getDetailedAnalysisForCreditForm(
          creditData,
          fullResults
        ),
        fileAnalysis: this.getFileAnalysisForCreditForm(
          fileAnalysisData,
          creditData,
          fullResults
        ),
        complianceAnalysis: this.getComplianceAnalysis(creditData, fullResults),
        findings: this.getDetailedFindings(creditData, fullResults),
        conclusion: this.getConclusion(creditData, fullResults),
        calculations: this.getCalculations(creditData, fullResults),
        compliancePath: this.getCompliancePath(creditCode, creditData),
        emergencyProcedures: this.getEmergencyProcedures(creditCode),
        trainingRequirements: this.getTrainingRequirements(creditCode),
      };

      // Reconcile points with compliance for credits like IEQCR3
      if (
        templateData.complianceStatus &&
        typeof templateData.pointsAvailable === "number"
      ) {
        const statusText = String(templateData.complianceStatus).toLowerCase();
        const impliesFullCompliance =
          statusText.includes("full") ||
          statusText.includes("compliant") ||
          statusText.includes("achieved");
        if (impliesFullCompliance) {
          templateData.pointsAchieved = templateData.pointsAvailable;
        }
      }

      // Derive moisture protection methods with targeted parsing for absorptive materials
      const rawAnalysis =
        analysisData?.analysisContent ||
        creditData?.analysis ||
        creditData?.results ||
        "";
      const analysisString =
        typeof rawAnalysis === "string"
          ? rawAnalysis
          : JSON.stringify(rawAnalysis || {});
      const moistureSnippets = [];
      const moisturePatterns = [
        /(cover(ed)?|wrap(ped)?|sealed)[^\n\.]{0,160}(materials|duct|carpet|ceiling|tile|board|wood|absorptive)/gi,
        /(stored|store)[^\n\.]{0,160}(indoors|off the floor|elevated|dry area|conditioned)/gi,
        /(moisture|water|rain)[^\n\.]{0,160}(protection|control|barrier|ingress|prevention)/gi,
        /(dehumidifier|dehumidification|rh|relative humidity)[^\n\.]{0,160}(control|maintain|kept)/gi,
        /(delivery|schedule)[^\n\.]{0,160}(timed|just-in-time|avoid rain)/gi,
      ];
      for (const pattern of moisturePatterns) {
        const m = analysisString.match(pattern);
        if (m && moistureSnippets.length < 5)
          moistureSnippets.push(...m.slice(0, 2));
      }
      const iaqPlanNotes = (fileAnalysisData?.plans || []).join(" ");
      const combinedMoisture = (
        moistureSnippets.join(" ").trim() ||
        iaqPlanNotes ||
        ""
      ).trim();
      if (combinedMoisture) {
        templateData.moistureProtectionMethods = combinedMoisture;
      }

      // Extract HVAC filter rating and replacement dates
      const filterMatches = analysisString.match(/merv\s*(\d+)|\bf5\b/gi) || [];
      const dateMatches =
        analysisString.match(
          /\b(20\d{2}[-\/.](0?[1-9]|1[0-2])[-\/.](0?[1-9]|[12]\d|3[01])|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+20\d{2})/gi
        ) || [];
      const explicitFilterInfo =
        creditData?.hvacFilterInfo || creditData?.filters || "";
      if (!templateData.hvacFilterRating) {
        const rating =
          filterMatches.length > 0
            ? filterMatches[0].toUpperCase().replace(/\s+/g, " ")
            : "";
        if (rating) templateData.hvacFilterRating = rating;
      }
      if (!templateData.filterReplacementDates) {
        const uniqueDates = Array.from(new Set(dateMatches)).slice(0, 5);
        if (uniqueDates.length > 0)
          templateData.filterReplacementDates = uniqueDates;
      }
      if (explicitFilterInfo && !templateData.hvacFilterRating) {
        const ratingFromExplicit =
          String(explicitFilterInfo).match(/merv\s*(\d+)|\bf5\b/i);
        if (ratingFromExplicit)
          templateData.hvacFilterRating = ratingFromExplicit[0]
            .toUpperCase()
            .replace(/\s+/g, " ");
      }

      return templateData;
    } catch (error) {
      logger.error(`Failed to prepare template data for ${creditCode}:`, error);
      return this.getDefaultTemplateData(creditCode, jobContext);
    }
  }

  getCreditDisplayName(creditCode) {
    return creditNames[creditCode] || creditCode;
  }

  getAnalysisSummary(creditData, analysisData) {
    // Use real analysis data if available
    if (analysisData?.realAnalysisData?.summary) {
      return analysisData.realAnalysisData.summary;
    }

    if (analysisData?.analysisContent) {
      // Extract summary from the real analysis content
      const summaryMatch = analysisData.analysisContent.match(
        /(?:summary|overview)[:\s]*([^]*?)(?=findings?|recommendations?|requirements?|conclusion|$)/i
      );
      if (summaryMatch && summaryMatch[1]) {
        return summaryMatch[1].trim();
      }

      // If no summary section, use first few sentences as summary
      const sentences = analysisData.analysisContent
        .split(/[.!?]+/)
        .filter((s) => s.trim().length > 20);
      if (sentences.length > 0) {
        return sentences.slice(0, 3).join(". ") + ".";
      }
    }

    // Extract from creditData results if analysis data is not available
    if (creditData?.results) {
      const summaries = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.summary) {
          summaries.push(
            typeof result.summary === "string"
              ? result.summary
              : JSON.stringify(result.summary)
          );
        }
      });
      if (summaries.length > 0) {
        return summaries.join(" ");
      }
    }

    return "Analysis summary not available from processed documents.";
  }

  getExecutiveSummary(creditData, analysisData, fullResults) {
    // Use real analysis data for executive summary
    if (analysisData?.analysisContent) {
      // Extract key points from the real analysis
      const keyPoints = [];

      // Extract compliance status
      const complianceMatch = analysisData.analysisContent.match(
        /(?:compliance|status|achieved?)[:\s]*([^]*?)(?=findings?|recommendations?|requirements?|$)/i
      );
      if (complianceMatch && complianceMatch[1]) {
        keyPoints.push(`Compliance Status: ${complianceMatch[1].trim()}`);
      }

      // Extract findings
      if (analysisData.realAnalysisData?.findings?.length > 0) {
        keyPoints.push(
          `Key Findings: ${analysisData.realAnalysisData.findings.slice(0, 2).join("; ")}`
        );
      }

      // Extract recommendations
      if (analysisData.realAnalysisData?.recommendations?.length > 0) {
        keyPoints.push(
          `Primary Recommendations: ${analysisData.realAnalysisData.recommendations.slice(0, 2).join("; ")}`
        );
      }

      if (keyPoints.length > 0) {
        return keyPoints.join("\n\n");
      }
    }

    // Extract from file-level results
    if (creditData?.results) {
      const fileCount = Object.keys(creditData.results).length;
      const compliantFiles = Object.values(creditData.results).filter(
        (r) => r.compliance === "compliant"
      ).length;
      const totalPoints = Object.values(creditData.results).reduce(
        (sum, r) => sum + (r.pointsAchieved || 0),
        0
      );

      return `Analysis of ${fileCount} document(s) shows ${compliantFiles} compliant file(s) achieving ${totalPoints} point(s). Detailed findings and recommendations are provided in the following sections.`;
    }

    return "Executive summary not available from processed documents.";
  }

  getOverallAssessment(creditData, analysisData) {
    // Use real analysis data for overall assessment
    if (analysisData?.analysisContent) {
      // Look for assessment or conclusion in the analysis
      const assessmentMatch = analysisData.analysisContent.match(
        /(?:assessment|conclusion|overall|evaluation)[:\s]*([^]*?)(?=findings?|recommendations?|requirements?|$)/i
      );
      if (assessmentMatch && assessmentMatch[1]) {
        return assessmentMatch[1].trim();
      }
    }

    // Generate assessment from credit data results
    if (creditData?.results) {
      const results = Object.values(creditData.results);
      const totalFiles = results.length;
      const compliantFiles = results.filter(
        (r) => r.compliance === "compliant"
      ).length;
      const partiallyCompliantFiles = results.filter(
        (r) => r.compliance === "partially_compliant"
      ).length;
      const nonCompliantFiles = results.filter(
        (r) => r.compliance === "non_compliant"
      ).length;

      let assessmentText = `Overall assessment based on ${totalFiles} document(s): `;

      if (compliantFiles === totalFiles) {
        assessmentText +=
          "All documents demonstrate full compliance with credit requirements.";
      } else if (compliantFiles > nonCompliantFiles) {
        assessmentText += `Majority of documents (${compliantFiles}/${totalFiles}) achieve compliance, with ${nonCompliantFiles} requiring attention.`;
      } else {
        assessmentText += `${nonCompliantFiles}/${totalFiles} documents require significant improvements to achieve compliance.`;
      }

      return assessmentText;
    }

    return "Overall assessment not available from processed documents.";
  }

  getKeyFindings(creditData, analysisData, fullResults) {
    // Use real analysis data for key findings
    if (analysisData?.realAnalysisData?.findings?.length > 0) {
      return analysisData.realAnalysisData.findings;
    }

    // Extract findings from analysis content
    if (analysisData?.analysisContent) {
      const findings = [];

      // Look for numbered or bulleted findings
      const findingMatches = analysisData.analysisContent.match(
        /(?:•|\d+\.|-)([^•\n\d]*?)(?=•|\d+\.|$|\n)/g
      );
      if (findingMatches) {
        findingMatches.forEach((match) => {
          const cleaned = match.replace(/^[•\d.\-\s]+/, "").trim();
          if (cleaned.length > 10) {
            findings.push(cleaned);
          }
        });
      }

      if (findings.length > 0) {
        return findings;
      }

      // If no structured findings, extract sentences with finding keywords
      const findingSentences = analysisData.analysisContent.match(
        /[^.!?]*(?:found|identified|observed|noted|discovered)[^.!?]*[.!?]/gi
      );
      if (findingSentences) {
        return findingSentences.slice(0, 5).map((s) => s.trim());
      }
    }

    // Extract findings from individual file results
    if (creditData?.results) {
      const findings = [];
      Object.entries(creditData.results).forEach(([filename, result]) => {
        if (result.gapAnalysis) {
          findings.push(`${filename}: ${result.gapAnalysis}`);
        }
        if (result.compliance && result.compliance !== "compliant") {
          findings.push(
            `${filename}: Non-compliance identified - requires attention`
          );
        }
      });

      if (findings.length > 0) {
        return findings;
      }
    }

    return ["Key findings not available from processed documents"];
  }

  getComplianceStatus(creditData, analysisData) {
    // Use real analysis data for compliance status
    if (analysisData?.realAnalysisData?.compliance) {
      return analysisData.realAnalysisData.compliance;
    }

    // Extract compliance from analysis content
    if (analysisData?.analysisContent) {
      const complianceMatch = analysisData.analysisContent.match(
        /(?:compliance|status)[:\s]*([^]*?)(?=findings?|recommendations?|requirements?|conclusion|$)/i
      );
      if (complianceMatch && complianceMatch[1]) {
        const complianceText = complianceMatch[1].toLowerCase();
        if (
          complianceText.includes("compliant") &&
          !complianceText.includes("non")
        ) {
          return "Compliant";
        } else if (complianceText.includes("partial")) {
          return "Partially Compliant";
        } else if (
          complianceText.includes("non-compliant") ||
          complianceText.includes("not compliant")
        ) {
          return "Non-Compliant";
        }
      }
    }

    // Determine compliance from credit data results
    if (creditData?.results) {
      const statuses = Object.values(creditData.results).map(
        (result) => result.compliance || "unknown"
      );
      const compliantCount = statuses.filter(
        (status) => status === "compliant"
      ).length;
      const totalCount = statuses.length;

      if (compliantCount === totalCount) return "Compliant";
      if (compliantCount > 0) return "Partially Compliant";
      if (
        statuses.some(
          (status) => status === "non_compliant" || status === "non-compliant"
        )
      )
        return "Non-Compliant";
    }

    return "Under Review";
  }

  getHvacProtectionMeasures(creditData, analysisData) {
    // Use real analysis data for HVAC protection measures
    if (analysisData?.analysisContent) {
      const hvacMatch = analysisData.analysisContent.match(
        /(?:hvac|air handling|ventilation)[^]*?(?:protection|measure|cover|seal|filter)[^]*?(?=\n\n|\.|$)/gi
      );
      if (hvacMatch && hvacMatch.length > 0) {
        return hvacMatch.join(" ").trim();
      }
    }

    // Extract from credit data results
    const measures = this.extractRealDataFromResults(creditData, [
      "hvacProtection",
      "hvacMeasures",
      "hvac_protection",
      "ducts",
      "filters",
      "equipment_protection",
    ]);

    if (measures) {
      return measures;
    }

    // If no real data found, indicate it's not available rather than using fake data
    return "HVAC protection measures not specified in the analyzed documents. Implementation details should be documented in the project's construction management plan.";
  }

  getSourceControlMeasures(creditData, analysisData) {
    // Use real analysis data for source control measures
    if (analysisData?.analysisContent) {
      const sourceMatch = analysisData.analysisContent.match(
        /(?:source|material|emission)[^]*?(?:control|management|selection|storage)[^]*?(?=\n\n|\.|$)/gi
      );
      if (sourceMatch && sourceMatch.length > 0) {
        return sourceMatch.join(" ").trim();
      }
    }

    // Extract from credit data results
    const measures = this.extractRealDataFromResults(creditData, [
      "sourceControl",
      "source_control",
      "materials",
      "emissions",
      "storage",
      "selection",
    ]);

    if (measures) {
      return measures;
    }

    // If no real data found, indicate it's not available rather than using fake data
    return "Source control measures not specified in the analyzed documents. Material selection and storage protocols should be documented according to project requirements.";
  }

  getPathwayInterruption(creditData, analysisData) {
    // Use real analysis data for pathway interruption strategies
    if (analysisData?.analysisContent) {
      const pathwayMatch = analysisData.analysisContent.match(
        /(?:pathway|barrier|pressure|access)[^]*?(?:interruption|management|control|zone)[^]*?(?=\n\n|\.|$)/gi
      );
      if (pathwayMatch && pathwayMatch.length > 0) {
        return pathwayMatch.join(" ").trim();
      }
    }

    // Extract from credit data results
    const interruption = this.extractRealDataFromResults(creditData, [
      "pathwayInterruption",
      "pathway_interruption",
      "barriers",
      "pressure",
      "access",
      "zones",
    ]);

    if (interruption) {
      return interruption;
    }

    // If no real data found, indicate it's not available rather than using fake data
    return "Pathway interruption strategies not specified in the analyzed documents. Physical barriers and air pressure management should be implemented according to project requirements.";
  }

  // Helper method to extract real data from results based on keywords
  extractRealDataFromResults(creditData, keywords) {
    if (!creditData || !creditData.results) return null;

    for (const result of Object.values(creditData.results)) {
      // Check if result has analysis or summary content
      if (result.analysis) {
        for (const keyword of keywords) {
          if (result.analysis[keyword]) {
            return result.analysis[keyword];
          }
        }

        // Check in analysis text content
        const analysisText =
          typeof result.analysis === "string"
            ? result.analysis
            : JSON.stringify(result.analysis);
        for (const keyword of keywords) {
          const regex = new RegExp(`${keyword}[^.]*[^.]*\\.`, "gi");
          const match = analysisText.match(regex);
          if (match && match[0]) {
            return match[0].trim();
          }
        }
      }

      // Check in summary content
      if (result.summary) {
        const summaryText =
          typeof result.summary === "string"
            ? result.summary
            : JSON.stringify(result.summary);
        for (const keyword of keywords) {
          const regex = new RegExp(`${keyword}[^.]*[^.]*\\.`, "gi");
          const match = summaryText.match(regex);
          if (match && match[0]) {
            return match[0].trim();
          }
        }
      }

      // Direct property check
      for (const keyword of keywords) {
        if (result[keyword]) {
          return result[keyword];
        }
      }
    }

    return null;
  }

  // Helper method to get analysis text for extraction
  getAnalysisText(creditData, analysisData) {
    let text = "";

    if (analysisData) {
      text +=
        typeof analysisData === "string"
          ? analysisData
          : JSON.stringify(analysisData);
    }

    if (creditData && creditData.results) {
      for (const result of Object.values(creditData.results)) {
        if (result.analysis) {
          text +=
            " " +
            (typeof result.analysis === "string"
              ? result.analysis
              : JSON.stringify(result.analysis));
        }
        if (result.summary) {
          text +=
            " " +
            (typeof result.summary === "string"
              ? result.summary
              : JSON.stringify(result.summary));
        }
      }
    }

    return text;
  }

  getRecommendations(creditData, fullResults) {
    // Use real recommendations from analysis data
    const realRecommendations = [];

    // Extract from creditData results first
    if (creditData && creditData.results) {
      Object.values(creditData.results).forEach((result) => {
        if (result.recommendations) {
          if (Array.isArray(result.recommendations)) {
            realRecommendations.push(...result.recommendations);
          } else if (typeof result.recommendations === "string") {
            realRecommendations.push(result.recommendations);
          }
        }

        // Also extract from gapAnalysis as it often contains recommendations
        if (result.gapAnalysis && typeof result.gapAnalysis === "string") {
          const gapRecommendations = result.gapAnalysis.match(
            /(?:recommend|suggest|should|must|need)[^.!?]*[.!?]/gi
          );
          if (gapRecommendations) {
            realRecommendations.push(...gapRecommendations);
          }
        }
      });
    }

    // Extract from fullResults if available
    if (fullResults && fullResults.recommendations) {
      if (Array.isArray(fullResults.recommendations)) {
        realRecommendations.push(...fullResults.recommendations);
      } else if (typeof fullResults.recommendations === "string") {
        realRecommendations.push(fullResults.recommendations);
      }
    }

    // Clean and deduplicate recommendations
    const cleanedRecommendations = realRecommendations
      .map((rec) => rec.trim())
      .filter((rec) => rec.length > 10)
      .filter((rec, index, arr) => arr.indexOf(rec) === index);

    if (cleanedRecommendations.length > 0) {
      return cleanedRecommendations;
    }

    // If no real recommendations found, indicate it clearly
    return [
      "No specific recommendations were provided in the analyzed documents. Please consult with project team for appropriate measures.",
    ];
  }

  getImplementationSchedule(creditData, analysisData) {
    // Use real analysis data for implementation schedule
    if (analysisData?.analysisContent) {
      const scheduleMatch = analysisData.analysisContent.match(
        /(?:schedule|timeline|implementation|phase)[^]*?(?=\n\n|\.|$)/gi
      );
      if (scheduleMatch && scheduleMatch.length > 0) {
        return scheduleMatch.join(" ").trim();
      }
    }

    if (analysisData?.implementationSchedule) {
      return analysisData.implementationSchedule;
    }

    // Extract from credit data results
    if (creditData?.results) {
      const schedules = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.implementationSchedule) {
          schedules.push(result.implementationSchedule);
        }
      });
      if (schedules.length > 0) {
        return schedules.join(" ");
      }
    }

    return "Implementation schedule not specified in the analyzed documents. Schedule should follow project construction timeline.";
  }

  getConstructionRequirements(creditCode, creditData, fullResults) {
    // Extract real requirements from analysis
    const requirements = [];

    if (creditData?.results) {
      Object.values(creditData.results).forEach((result) => {
        if (result.requirements) {
          if (Array.isArray(result.requirements)) {
            requirements.push(...result.requirements);
          } else if (typeof result.requirements === "string") {
            requirements.push(result.requirements);
          }
        }

        // Extract requirements from analysis text
        if (result.analysis) {
          const analysisText =
            typeof result.analysis === "string"
              ? result.analysis
              : JSON.stringify(result.analysis);
          const reqMatches = analysisText.match(
            /(?:requirement|must|shall|required)[^.!?]*[.!?]/gi
          );
          if (reqMatches) {
            requirements.push(...reqMatches);
          }
        }
      });
    }

    // Clean and deduplicate
    const cleanedRequirements = requirements
      .map((req) => req.trim())
      .filter((req) => req.length > 10)
      .filter((req, index, arr) => arr.indexOf(req) === index);

    if (cleanedRequirements.length > 0) {
      return cleanedRequirements;
    }

    return (
      defaultRequirements[creditCode] || [
        "Requirements not specified in analyzed documents",
      ]
    );
  }

  getImplementationStrategy(creditCode, creditData, fullResults) {
    // Extract strategy from analysis
    if (creditData?.results) {
      const strategies = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.analysis) {
          const analysisText =
            typeof result.analysis === "string"
              ? result.analysis
              : JSON.stringify(result.analysis);
          const strategyMatches = analysisText.match(
            /(?:strategy|approach|implementation|plan)[^.!?]*[.!?]/gi
          );
          if (strategyMatches) {
            strategies.push(...strategyMatches);
          }
        }
      });

      if (strategies.length > 0) {
        return strategies.join(" ").trim();
      }
    }

    return "Implementation strategy not specified in analyzed documents. Strategy should be developed according to project requirements.";
  }

  getMonitoringPlan(creditCode, creditData, fullResults) {
    // Extract monitoring plan from analysis
    if (creditData?.results) {
      const monitoringElements = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.analysis) {
          const analysisText =
            typeof result.analysis === "string"
              ? result.analysis
              : JSON.stringify(result.analysis);
          const monitoringMatches = analysisText.match(
            /(?:monitor|track|measure|verify)[^.!?]*[.!?]/gi
          );
          if (monitoringMatches) {
            monitoringElements.push(...monitoringMatches);
          }
        }
      });

      if (monitoringElements.length > 0) {
        return monitoringElements.join(" ").trim();
      }
    }

    return "Monitoring plan not specified in analyzed documents. Continuous monitoring should be implemented throughout construction phase.";
  }

  getMonitoringRequirements(creditCode, creditData) {
    // Extract from credit data results
    if (creditData?.results) {
      const requirements = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.monitoringRequirements) {
          requirements.push(result.monitoringRequirements);
        }
      });
      if (requirements.length > 0) {
        return requirements;
      }
    }

    return ["Monitoring requirements not specified in analyzed documents"];
  }

  getVerificationMethods(creditCode, creditData) {
    // Extract from credit data results
    if (creditData?.results) {
      const methods = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.verificationMethods) {
          methods.push(result.verificationMethods);
        }
      });
      if (methods.length > 0) {
        return methods;
      }
    }

    return ["Verification methods not specified in analyzed documents"];
  }

  getDetailedAnalysisResults(creditData, fullResults) {
    if (creditData?.results) {
      const analysisResults = [];
      Object.entries(creditData.results).forEach(([filename, result]) => {
        if (result.analysis) {
          analysisResults.push(
            `${filename}: ${typeof result.analysis === "string" ? result.analysis : JSON.stringify(result.analysis)}`
          );
        }
      });
      if (analysisResults.length > 0) {
        return analysisResults.join("\n\n");
      }
    }

    return "Detailed analysis results not available from processed documents";
  }

  getComplianceAnalysis(creditData, fullResults) {
    if (creditData?.results) {
      const complianceAnalysis = [];
      Object.entries(creditData.results).forEach(([filename, result]) => {
        complianceAnalysis.push(
          `${filename}: ${result.compliance || "Status unknown"} - ${result.gapAnalysis || "No gap analysis available"}`
        );
      });
      if (complianceAnalysis.length > 0) {
        return complianceAnalysis.join("\n\n");
      }
    }

    return "Compliance analysis not available from processed documents";
  }

  getDetailedFindings(creditData, fullResults) {
    if (creditData?.results) {
      const findings = [];
      Object.entries(creditData.results).forEach(([filename, result]) => {
        if (result.gapAnalysis) {
          findings.push(`${filename}: ${result.gapAnalysis}`);
        }
        if (result.findings) {
          findings.push(`${filename}: ${result.findings}`);
        }
      });
      if (findings.length > 0) {
        return findings.join("\n\n");
      }
    }

    return "Detailed findings not available from processed documents";
  }

  getConclusion(creditData, fullResults) {
    if (creditData?.results) {
      const results = Object.values(creditData.results);
      const totalFiles = results.length;
      const compliantFiles = results.filter(
        (r) => r.compliance === "compliant"
      ).length;

      return `Analysis of ${totalFiles} document(s) shows ${compliantFiles} compliant file(s). ${totalFiles - compliantFiles > 0 ? "Additional measures required to achieve full compliance." : "Credit requirements are met."}`;
    }

    return "Conclusion not available from processed documents";
  }

  getCalculations(creditData, fullResults) {
    // Extract calculations if available
    if (creditData?.results) {
      const calculations = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.calculations) {
          calculations.push(result.calculations);
        }
      });
      if (calculations.length > 0) {
        return calculations.join("\n\n");
      }
    }

    return null; // Only show if calculations are actually available
  }

  getCompliancePath(creditCode, creditData) {
    // Extract compliance path information
    if (creditData?.results) {
      const paths = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.compliancePath) {
          paths.push(result.compliancePath);
        }
      });
      if (paths.length > 0) {
        return paths.join(" ");
      }
    }

    return "Compliance path not specified in analyzed documents";
  }

  getEmergencyProcedures(creditCode) {
    return "Emergency procedures not specified in analyzed documents";
  }

  getTrainingRequirements(creditCode) {
    return "Training requirements not specified in analyzed documents";
  }

  // New enhanced helper functions for comprehensive data extraction

  extractAnalysisData(creditData, fullResults) {
    try {
      // Parse creditData if it's a string
      let parsedCreditData = creditData;
      if (typeof creditData === "string") {
        try {
          parsedCreditData = JSON.parse(creditData);
          logger.info("Parsed creditData from string", {
            parsedKeys: Object.keys(parsedCreditData),
          });
        } catch (parseError) {
          logger.warn("Failed to parse creditData as JSON", {
            error: parseError.message,
          });
        }
      }

      // Extract real analysis content from the creditData.results structure
      let analysisContent = "";
      let realAnalysisData = {};

      if (parsedCreditData && parsedCreditData.results) {
        // Iterate through each file's analysis results
        const analysisTexts = [];
        const realFindings = [];
        const realRecommendations = [];
        const realRequirements = [];

        Object.entries(parsedCreditData.results).forEach(
          ([filename, result]) => {
            // Extract the actual ChatGPT analysis content
            if (result.analysis) {
              const analysis =
                typeof result.analysis === "string"
                  ? result.analysis
                  : JSON.stringify(result.analysis);
              analysisTexts.push(`File: ${filename}\n${analysis}`);

              // Extract specific sections from the real analysis
              this.extractAnalysisSection(analysis, "findings", realFindings);
              this.extractAnalysisSection(
                analysis,
                "recommendations",
                realRecommendations
              );
              this.extractAnalysisSection(
                analysis,
                "requirements",
                realRequirements
              );
            }

            if (result.summary) {
              const summary =
                typeof result.summary === "string"
                  ? result.summary
                  : JSON.stringify(result.summary);
              analysisTexts.push(`Summary for ${filename}: ${summary}`);
            }

            // Extract structured data from results
            if (result.gapAnalysis)
              realAnalysisData.gapAnalysis = result.gapAnalysis;
            if (result.compliance)
              realAnalysisData.compliance = result.compliance;
            if (result.pointsAchieved !== undefined)
              realAnalysisData.pointsAchieved = result.pointsAchieved;
            if (result.pointsTargeted !== undefined)
              realAnalysisData.pointsTargeted = result.pointsTargeted;
          }
        );

        analysisContent = analysisTexts.join("\n\n");

        // Consolidate real findings and recommendations
        if (realFindings.length > 0) realAnalysisData.findings = realFindings;
        if (realRecommendations.length > 0)
          realAnalysisData.recommendations = realRecommendations;
        if (realRequirements.length > 0)
          realAnalysisData.requirements = realRequirements;
      }

      // Fallback to fullResults if creditData doesn't have results
      if (!analysisContent && fullResults) {
        if (fullResults.analysis) {
          analysisContent = fullResults.analysis;
        } else if (fullResults.content) {
          analysisContent = fullResults.content;
        } else if (typeof fullResults === "string") {
          analysisContent = fullResults;
        }
      }

      logger.info("Extracted real analysis data", {
        hasContent: !!analysisContent,
        contentLength: analysisContent?.length || 0,
        realDataKeys: Object.keys(realAnalysisData),
        contentPreview: analysisContent?.substring(0, 300) || "No content",
      });

      return {
        analysisContent: analysisContent || "No analysis content available",
        realAnalysisData,
        // Include parsed credit data for backward compatibility
        ...parsedCreditData,
      };
    } catch (error) {
      logger.error("Error extracting analysis data:", error);
      return {
        analysisContent: "Analysis extraction failed",
        realAnalysisData: {},
      };
    }
  }

  // Helper method to extract specific sections from analysis text
  extractAnalysisSection(analysisText, sectionName, targetArray) {
    try {
      const patterns = {
        findings: [
          /(?:findings?|key findings?)[:\s]*([^]*?)(?=recommendations?|requirements?|conclusion|$)/i,
          /(?:identified|found|observed)[:\s]*([^]*?)(?=recommend|require|conclude|$)/i,
        ],
        recommendations: [
          /(?:recommendations?|suggested?|advise)[:\s]*([^]*?)(?=requirements?|conclusion|findings?|$)/i,
          /(?:should|must|need to|recommend)[^]*?(?=\n\n|\.|$)/gi,
        ],
        requirements: [
          /(?:requirements?|must|shall|required)[:\s]*([^]*?)(?=recommendations?|findings?|conclusion|$)/i,
          /(?:compliance|standard|guideline)[^]*?(?=\n\n|\.|$)/gi,
        ],
      };

      const sectionPatterns = patterns[sectionName];
      if (!sectionPatterns) return;

      for (const pattern of sectionPatterns) {
        const matches = analysisText.match(pattern);
        if (matches) {
          if (Array.isArray(matches)) {
            matches.forEach((match) => {
              const cleaned = match
                .trim()
                .replace(/^\W+/, "")
                .replace(/\W+$/, "");
              if (cleaned.length > 10) targetArray.push(cleaned);
            });
          } else if (matches[1]) {
            const cleaned = matches[1].trim();
            if (cleaned.length > 10) targetArray.push(cleaned);
          }
        }
      }
    } catch (error) {
      logger.warn(`Failed to extract ${sectionName} from analysis:`, error);
    }
  }

  extractFileAnalysisData(creditData) {
    try {
      if (!creditData || !creditData.results) {
        return null;
      }

      const results = Object.entries(creditData.results);
      const totalFiles = results.length;
      const compliantFiles = results.filter(
        ([_, result]) => result.compliance === "compliant"
      ).length;
      const nonCompliantFiles = results.filter(
        ([_, result]) => result.compliance === "non-compliant"
      ).length;
      const complianceRate =
        totalFiles > 0 ? Math.round((compliantFiles / totalFiles) * 100) : 0;

      const fileDetails = results.map(([filename, result]) => ({
        filename,
        status: result.compliance || "unknown",
        pointsTargeted: result.pointsTargeted || 0,
        pointsAchieved: result.pointsAchieved || 0,
        gapAnalysis: result.gapAnalysis || "No gaps identified",
        recommendations:
          result.recommendations || "No specific recommendations",
      }));

      return {
        totalFiles,
        compliantFiles,
        nonCompliantFiles,
        complianceRate,
        fileDetails,
      };
    } catch (error) {
      logger.warn("Failed to extract file analysis data:", error);
      return null;
    }
  }

  extractRecommendationsData(creditData, fullResults) {
    try {
      const recommendations = {
        critical: [],
        important: [],
        suggested: [],
      };

      // Extract from credit data
      if (creditData && creditData.results) {
        Object.values(creditData.results).forEach((result) => {
          if (result.recommendations) {
            const recText =
              typeof result.recommendations === "string"
                ? result.recommendations
                : JSON.stringify(result.recommendations);
            recommendations.suggested.push({
              recommendation: recText,
              priority: "Medium",
              timeline: "30 days",
              cost: "Low",
              impact: "Medium",
            });
          }
        });
      }

      // Extract from full results recommendations
      if (fullResults && fullResults.recommendations) {
        if (fullResults.recommendations.critical) {
          fullResults.recommendations.critical.forEach((rec) => {
            recommendations.critical.push({
              recommendation: rec.recommendation || rec,
              priority: rec.priority || "High",
              timeline: rec.timeframe || "Immediate",
              cost: rec.estimatedEffort || "Medium",
              impact: rec.expectedImpact || "High",
            });
          });
        }

        if (fullResults.recommendations.important) {
          fullResults.recommendations.important.forEach((rec) => {
            recommendations.important.push({
              recommendation: rec.recommendation || rec,
              priority: rec.priority || "Medium",
              timeline: rec.timeframe || "Short-term",
              cost: rec.estimatedEffort || "Medium",
              impact: rec.expectedImpact || "Medium",
            });
          });
        }

        if (fullResults.recommendations.suggested) {
          fullResults.recommendations.suggested.forEach((rec) => {
            recommendations.suggested.push({
              recommendation: rec.recommendation || rec,
              priority: rec.priority || "Low",
              timeline: rec.timeframe || "Long-term",
              cost: rec.estimatedEffort || "Low",
              impact: rec.expectedImpact || "Low",
            });
          });
        }
      }

      return recommendations;
    } catch (error) {
      logger.warn("Failed to extract recommendations data:", error);
      return { critical: [], important: [], suggested: [] };
    }
  }

  getEmergencyProcedures(creditCode) {
    return "In case of air quality concerns or equipment failure: 1) Immediately stop activities in affected areas, 2) Evacuate personnel if necessary, 3) Contact environmental consultant, 4) Implement corrective measures, 5) Document incident and response.";
  }

  getTrainingRequirements(creditCode) {
    return [
      {
        training: "CIAQ Management Plan Overview",
        audience: "All construction personnel",
        frequency: "Before starting work and annually",
        provider: "Environmental Consultant or Safety Manager",
        documentation:
          "Training attendance records and competency verification",
      },
      {
        training: "HVAC Protection Procedures",
        audience: "MEP contractors and installers",
        frequency: "Before HVAC work begins",
        provider: "MEP Contractor with LEED Consultant",
        documentation: "Specialized training records and certification",
      },
    ];
  }

  getDefaultTemplateData(creditCode, jobContext) {
    return {
      projectName: jobContext.projectName || "Project Name Not Specified",
      projectNumber: jobContext.projectNumber || "Project Number Not Available",
      projectType: jobContext.projectType || "Project Type Not Specified",
      projectLocation: jobContext.projectLocation || "Location Not Specified",
      owner: jobContext.owner || "Owner Not Specified",
      architect: jobContext.architect || "Architect Not Specified",
      contractor: jobContext.contractor || "Contractor Not Specified",
      leedConsultant: "GREEN AI Platform",
      creditCode,
      creditName: this.getCreditDisplayName(creditCode),
      complianceStatus: "Analysis in Progress",
      documentVersion: this.generateDocumentVersion({}, {}),
      documentNumber: this.generateDocumentNumber(creditCode, jobContext),
      generatedDate: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    };
  }

  async uploadDocumentsToAzure(documents, jobContext, creditCode) {
    const uploadedDocuments = [];

    for (const document of documents) {
      try {
        const uploadResult =
          await this.documentStorageService.uploadGeneratedDocument(
            {
              filename: document.filename,
              content: document.content,
              buffer: document.buffer,
              type: document.type,
            },
            jobContext,
            creditCode,
            "submissions"
          );

        if (uploadResult.success) {
          uploadedDocuments.push({
            name: document.name,
            content: document.content,
            buffer: document.buffer,
            type: document.type,
            filename: document.filename,
            templateName: document.templateName,
            url: uploadResult.url,
            download_url: uploadResult.url,
            documentId: uploadResult.documentId,
            upload_id: uploadResult.documentId,
            size: document.buffer
              ? document.buffer.length
              : document.content.length,
            mimeType: document.type,
          });
          logger.info(`Document uploaded to Azure: ${uploadResult.url}`);
        } else {
          // Fallback to localhost URL when upload fails
          uploadedDocuments.push({
            name: document.name,
            content: document.content,
            buffer: document.buffer,
            type: document.type,
            filename: document.filename,
            templateName: document.templateName,
            url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${document.filename}`,
            download_url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${document.filename}`,
            size: document.buffer
              ? document.buffer.length
              : document.content.length,
            mimeType: document.type,
          });
          logger.warn(
            `Failed to upload ${document.filename} to Azure, using localhost fallback:`,
            uploadResult.error
          );
        }
      } catch (error) {
        logger.error(`Failed to upload document ${document.filename}:`, error);

        // Fallback to localhost URL when upload throws error
        uploadedDocuments.push({
          name: document.name,
          content: document.content,
          buffer: document.buffer,
          type: document.type,
          filename: document.filename,
          templateName: document.templateName,
          url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${document.filename}`,
          download_url: `${process.env.API_GATEWAY_URL}/api/ocr/download-document/${jobContext.jobId}/${creditCode}/submissions/${document.filename}`,
          size: document.buffer
            ? document.buffer.length
            : document.content.length,
          mimeType: document.type,
        });
      }
    }

    return uploadedDocuments;
  }

  normalizeCreditCode(creditCode) {
    return creditCode.toUpperCase();
  }

  calculateCreditPointsAchieved(creditData) {
    if (creditData.pointsAchieved !== undefined) {
      return creditData.pointsAchieved;
    }

    if (
      creditData.analysis &&
      creditData.analysis.pointsAchieved !== undefined
    ) {
      return creditData.analysis.pointsAchieved;
    }

    if (creditData.results) {
      let totalAchieved = 0;
      for (const [filename, fileData] of Object.entries(creditData.results)) {
        if (fileData.analysis && fileData.analysis.pointsAchieved) {
          totalAchieved += fileData.analysis.pointsAchieved;
        }
      }
      return totalAchieved;
    }

    return 0;
  }

  getCreditPointsAvailable(creditCode) {
    // Default credit points - prerequisites are pass/fail (0 points), credits typically 1 point
    if (creditCode.includes("PR")) return 0; // Prerequisites
    return 1; // Most credits are worth 1 point
  }

  // Additional helper methods for enhanced template data
  getExecutiveSummary(creditData, analysisData, fullResults) {
    if (fullResults && fullResults.executiveSummary) {
      return fullResults.executiveSummary;
    }

    if (creditData && creditData.summary) {
      return creditData.summary;
    }

    return "Based on the analysis of submitted documents, this document addresses the specific LEED credit requirements. A comprehensive review has been performed to ensure compliance with applicable standards.";
  }

  getOverallAssessment(creditData, analysisData) {
    if (!creditData || !creditData.results) {
      return "Assessment pending - awaiting complete analysis results.";
    }

    const results = Object.values(creditData.results);
    const totalFiles = results.length;
    const compliantFiles = results.filter(
      (r) => r.status === "compliant"
    ).length;
    const complianceRate =
      totalFiles > 0 ? Math.round((compliantFiles / totalFiles) * 100) : 0;

    if (complianceRate >= 90) {
      return `Excellent compliance demonstrated with ${complianceRate}% of submitted documents meeting requirements.`;
    } else if (complianceRate >= 70) {
      return `Good compliance shown with ${complianceRate}% of documents meeting requirements. Minor improvements recommended.`;
    } else if (complianceRate >= 50) {
      return `Partial compliance achieved with ${complianceRate}% of documents meeting requirements. Significant improvements needed.`;
    } else {
      return `Limited compliance demonstrated with ${complianceRate}% of documents meeting requirements. Major revisions required.`;
    }
  }

  getKeyFindings(creditData, analysisData, fullResults) {
    const findings = [];

    if (fullResults && fullResults.keyFindings) {
      return Array.isArray(fullResults.keyFindings)
        ? fullResults.keyFindings
        : [fullResults.keyFindings];
    }

    if (creditData && creditData.results) {
      const results = Object.values(creditData.results);
      const compliantFiles = results.filter(
        (r) => r.status === "compliant"
      ).length;
      const totalFiles = results.length;

      findings.push(
        `${compliantFiles} of ${totalFiles} submitted documents demonstrate compliance`
      );

      if (compliantFiles < totalFiles) {
        findings.push(
          `${totalFiles - compliantFiles} documents require attention to meet credit requirements`
        );
      }

      // Extract specific findings from results
      results.forEach((result) => {
        if (result.keyFindings) {
          if (Array.isArray(result.keyFindings)) {
            findings.push(...result.keyFindings);
          } else {
            findings.push(result.keyFindings);
          }
        }
      });
    }

    return findings.length > 0
      ? findings
      : [
          "Analysis completed successfully",
          "Documentation reviewed for compliance",
        ];
  }

  getAnalysisSummary(creditData, analysisData) {
    if (analysisData && analysisData.summary) {
      return analysisData.summary;
    }

    if (!creditData || !creditData.results) {
      return "Analysis in progress - results will be available upon completion.";
    }

    const results = Object.values(creditData.results);
    const fileCount = results.length;
    const compliantFiles = results.filter(
      (r) => r.status === "compliant"
    ).length;

    return `Comprehensive analysis of ${fileCount} submitted files completed. ${compliantFiles} files demonstrate compliance with credit requirements. Detailed findings and recommendations are documented below.`;
  }

  getImplementationStrategy(creditCode, creditData, fullResults) {
    const strategies = {
      IEQCR3:
        "Implementation follows SMACNA IAQ Guidelines for Occupied Buildings Under Construction, ensuring comprehensive protection of indoor air quality during all construction phases.",
      IEQCR4:
        "Strategy focuses on material selection, installation procedures, and verification testing to ensure low-emitting material compliance.",
      IEQPR3:
        "Implementation emphasizes acoustic design verification and performance testing to meet minimum acoustic performance requirements.",
    };

    if (fullResults && fullResults.implementationStrategy) {
      return fullResults.implementationStrategy;
    }

    return (
      strategies[creditCode] ||
      "Implementation strategy follows industry best practices and LEED requirements to ensure credit compliance."
    );
  }

  getMonitoringPlan(creditCode, creditData, fullResults) {
    if (fullResults && fullResults.monitoringPlan) {
      return fullResults.monitoringPlan;
    }

    const plans = {
      IEQCR3:
        "Continuous monitoring of construction activities, air quality parameters, and protection measure effectiveness throughout the construction phase.",
      IEQCR4:
        "Ongoing verification of material installations and periodic testing to confirm low-emission compliance.",
      IEQPR3:
        "Acoustic performance monitoring and verification testing at key project milestones.",
    };

    return (
      plans[creditCode] ||
      "Regular monitoring and verification activities ensure ongoing compliance with credit requirements."
    );
  }

  getConstructionRequirements(creditCode, creditData, fullResults) {
    // Extract specific requirements from analysis if available
    if (fullResults && fullResults.requirements) {
      return Array.isArray(fullResults.requirements)
        ? fullResults.requirements
        : [fullResults.requirements];
    }

    if (creditData && creditData.results) {
      const extractedRequirements = [];
      Object.values(creditData.results).forEach((result) => {
        if (result.requirements) {
          if (Array.isArray(result.requirements)) {
            extractedRequirements.push(...result.requirements);
          } else {
            extractedRequirements.push(result.requirements);
          }
        }
      });

      if (extractedRequirements.length > 0) {
        return [...new Set(extractedRequirements)]; // Remove duplicates
      }
    }

    return (
      defaultRequirements[creditCode] || [
        "Implement credit-specific requirements",
        "Document compliance activities",
        "Conduct verification procedures",
        "Maintain required records",
      ]
    );
  }

  getMonitoringRequirements(creditCode, creditData) {
    const requirements = {
      IEQCR3: [
        "Daily visual inspections of protection measures",
        "Weekly air quality monitoring",
        "Monthly filter condition assessments",
        "Continuous documentation of activities",
      ],
      IEQCR4: [
        "Material receipt verification",
        "Installation quality checks",
        "Emission testing coordination",
        "Compliance documentation",
      ],
      IEQPR3: [
        "Acoustic design review",
        "Construction quality verification",
        "Performance testing coordination",
        "Results documentation",
      ],
    };

    return (
      requirements[creditCode] || [
        "Regular compliance monitoring",
        "Documentation maintenance",
        "Verification activities",
        "Progress reporting",
      ]
    );
  }

  getVerificationMethods(creditCode, creditData) {
    const methods = {
      IEQCR3: [
        "Visual inspection of protection measures",
        "Document review and verification",
        "Air quality testing results",
        "Photographic documentation",
      ],
      IEQCR4: [
        "Material testing certificates",
        "Installation verification",
        "Third-party testing reports",
        "Compliance documentation review",
      ],
      IEQPR3: [
        "Acoustic modeling verification",
        "Field testing results",
        "Performance measurements",
        "Professional certification",
      ],
    };

    return (
      methods[creditCode] || [
        "Document review",
        "Visual verification",
        "Testing results",
        "Professional certification",
      ]
    );
  }

  getDetailedAnalysisResults(creditData, fullResults) {
    if (fullResults && fullResults.detailedAnalysis) {
      return fullResults.detailedAnalysis;
    }

    if (!creditData || !creditData.results) {
      return "Detailed analysis results are being compiled and will be available in the final report.";
    }

    const results = Object.entries(creditData.results)
      .map(([filename, result]) => {
        return `${filename}: ${result.status || "under review"} - ${result.analysis || "analysis pending"}`;
      })
      .join("\n");

    return (
      results ||
      "Analysis results indicate compliance verification is in progress."
    );
  }

  getComplianceAnalysis(creditData, fullResults) {
    if (fullResults && fullResults.complianceAnalysis) {
      return fullResults.complianceAnalysis;
    }

    if (!creditData || !creditData.results) {
      return "Compliance analysis is in progress based on submitted documentation.";
    }

    const results = Object.values(creditData.results);
    const totalFiles = results.length;
    const compliantFiles = results.filter(
      (r) => r.status === "compliant"
    ).length;
    const complianceRate =
      totalFiles > 0 ? Math.round((compliantFiles / totalFiles) * 100) : 0;

    return `Compliance analysis reveals ${complianceRate}% compliance rate across ${totalFiles} submitted documents. ${compliantFiles} files meet all requirements, while ${totalFiles - compliantFiles} files require attention to achieve full compliance.`;
  }

  getDetailedFindings(creditData, fullResults) {
    if (fullResults && fullResults.findings) {
      return fullResults.findings;
    }

    if (!creditData || !creditData.results) {
      return "Detailed findings will be documented upon completion of the analysis process.";
    }

    const findings = [];
    Object.entries(creditData.results).forEach(([filename, result]) => {
      if (result.findings) {
        findings.push(`${filename}: ${result.findings}`);
      } else if (result.status) {
        findings.push(`${filename}: Status - ${result.status}`);
      }
    });

    return findings.length > 0
      ? findings.join("\n")
      : "Analysis findings indicate ongoing compliance verification activities.";
  }

  getConclusion(creditData, fullResults) {
    if (fullResults && fullResults.conclusion) {
      return fullResults.conclusion;
    }

    if (!creditData || !creditData.results) {
      return "The analysis will conclude upon completion of all document reviews and verification processes.";
    }

    const complianceStatus = this.getComplianceStatus(creditData);

    switch (complianceStatus) {
      case "Compliant":
        return "Based on the comprehensive analysis, the project demonstrates full compliance with the specified LEED credit requirements. All necessary documentation has been reviewed and validated.";
      case "Partially Compliant":
        return "The analysis indicates partial compliance with the LEED credit requirements. Additional measures or documentation may be required to achieve full compliance.";
      case "Non-Compliant":
        return "The current documentation does not meet the specified LEED credit requirements. Significant improvements and additional measures are recommended to achieve compliance.";
      default:
        return "The compliance assessment is pending completion of the detailed analysis. Further review is required to determine final compliance status.";
    }
  }

  getCalculations(creditData, fullResults) {
    if (fullResults && fullResults.calculations) {
      return fullResults.calculations;
    }

    if (!creditData || !creditData.results) {
      return "Calculations will be provided upon completion of the technical analysis.";
    }

    const calculations = [];
    Object.entries(creditData.results).forEach(([filename, result]) => {
      if (result.calculations) {
        calculations.push(`${filename}: ${result.calculations}`);
      } else if (result.metrics) {
        calculations.push(`${filename}: ${JSON.stringify(result.metrics)}`);
      }
    });

    return calculations.length > 0
      ? calculations.join("\n")
      : "No specific calculations are required for this credit analysis.";
  }

  getCompliancePath(creditCode, creditData) {
    if (compliancePaths[creditCode]) {
      return compliancePaths[creditCode];
    }

    if (!creditData || !creditData.results) {
      return "Compliance path will be determined based on project-specific requirements and analysis results.";
    }

    return `${creditCode} compliance path is being evaluated based on submitted documentation and project requirements.`;
  }

  extractFromAnalysis(analysisData, pattern) {
    try {
      if (!analysisData || !analysisData.analysisContent) {
        return null;
      }

      const content = analysisData.analysisContent.toLowerCase();
      const regex = new RegExp(pattern, "i");

      // Try to find specific sections with labels and values
      const lines = content.split("\n");
      for (const line of lines) {
        if (line.match(regex)) {
          // Look for key-value pairs
          if (line.includes(":")) {
            const parts = line.split(":");
            if (parts.length > 1) {
              const value = parts[1].trim();
              if (
                value &&
                value.length > 0 &&
                value !== "n/a" &&
                value !== "tbd"
              ) {
                return value;
              }
            }
          }

          // Look for sentences containing the pattern
          const sentences = line.split(/[.!?]+/);
          for (const sentence of sentences) {
            if (sentence.match(regex) && sentence.trim().length > 10) {
              return sentence.trim();
            }
          }
        }
      }

      // Fallback to simple pattern matching
      const match = content.match(regex);
      if (match) {
        const contextStart = Math.max(0, match.index - 100);
        const contextEnd = Math.min(
          content.length,
          match.index + match[0].length + 200
        );
        const context = content.substring(contextStart, contextEnd);

        // Extract meaningful phrases
        const phrases = context.split(/[.!?]+/);
        for (const phrase of phrases) {
          if (phrase.includes(match[0]) && phrase.trim().length > 10) {
            return phrase.trim();
          }
        }
      }

      return null;
    } catch (error) {
      logger.warn("Error extracting from analysis:", error);
      return null;
    }
  }

  generateDocumentVersion(creditData, analysisData) {
    try {
      if (
        analysisData &&
        analysisData.realAnalysisData &&
        analysisData.realAnalysisData.revision
      ) {
        return analysisData.realAnalysisData.revision;
      }

      const currentDate = new Date();
      const year = currentDate.getFullYear().toString().slice(-2);
      const month = String(currentDate.getMonth() + 1).padStart(2, "0");
      return `${year}.${month}.1`;
    } catch (error) {
      return "1.0";
    }
  }

  generateDocumentNumber(creditCode, jobContext) {
    try {
      const currentDate = new Date();
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, "0");
      const day = String(currentDate.getDate()).padStart(2, "0");

      const projectPrefix = jobContext?.projectNumber?.slice(0, 3) || "PRJ";

      return `${creditCode}-${projectPrefix}-${year}${month}${day}-001`;
    } catch (error) {
      return `${creditCode}-DOC-001`;
    }
  }

  /**
   * Get detailed analysis data structured for generic credit form
   */
  getDetailedAnalysisForCreditForm(creditData, fullResults) {
    const analysisData = this.extractAnalysisData(creditData, fullResults);

    return {
      gapAnalysis: {
        gaps: this.extractGaps(creditData, fullResults),
      },
      recommendations: {
        recommendations: this.extractStructuredRecommendations(
          creditData,
          fullResults
        ),
      },
      nextSteps: this.extractNextSteps(creditData, fullResults),
    };
  }

  /**
   * Get file analysis data structured for generic credit form
   */
  getFileAnalysisForCreditForm(fileAnalysisData, creditData, fullResults) {
    const fileAnalysis = {};

    // Handle the structure returned by extractFileAnalysisData
    if (
      fileAnalysisData &&
      fileAnalysisData.fileDetails &&
      Array.isArray(fileAnalysisData.fileDetails)
    ) {
      fileAnalysisData.fileDetails.forEach((file) => {
        const filename = file.filename || "Unknown Document";
        fileAnalysis[filename] = {
          filename: filename,
          compliance: file.status || file.compliance || "Under Review",
          pointsAchieved: file.pointsAchieved || 0,
          pointsTargeted: file.pointsTargeted || 1,
          gapAnalysis: file.gapAnalysis || "",
          recommendations: file.recommendations || "",
          summary: file.gapAnalysis
            ? file.gapAnalysis.substring(0, 200) + "..."
            : "Analysis completed",
        };
      });
    }

    // Extract from file analysis data (legacy format)
    if (fileAnalysisData && typeof fileAnalysisData === "object") {
      Object.entries(fileAnalysisData).forEach(([key, value]) => {
        if (key.includes("file") || key.includes("document")) {
          fileAnalysis[key] = {
            filename: key,
            compliance: value.compliance || "Under Review",
            pointsAchieved: value.pointsAchieved || 0,
            pointsTargeted: value.pointsTargeted || 1,
            gapAnalysis: value.gapAnalysis || value.summary || "",
            recommendations: value.recommendations || "",
          };
        }
      });
    }

    // Extract from creditData.results if available
    if (creditData && creditData.results) {
      Object.entries(creditData.results).forEach(([filename, result]) => {
        if (result && typeof result === "object") {
          fileAnalysis[filename] = {
            filename: filename,
            compliance: result.compliance || result.status || "Under Review",
            pointsAchieved:
              result.pointsAchieved || result.analysis?.pointsAchieved || 0,
            pointsTargeted:
              result.pointsTargeted || result.analysis?.pointsTargeted || 1,
            gapAnalysis:
              result.gapAnalysis || result.analysis?.gapAnalysis || "",
            recommendations:
              result.recommendations || result.analysis?.recommendations || "",
            summary: result.gapAnalysis
              ? result.gapAnalysis.substring(0, 200) + "..."
              : "Analysis completed",
          };
        }
      });
    }

    // Extract from fullResults if available
    if (fullResults && fullResults.analysis) {
      Object.entries(fullResults.analysis).forEach(([filename, analysis]) => {
        if (analysis && typeof analysis === "object") {
          fileAnalysis[filename] = {
            filename: filename,
            compliance:
              analysis.complianceStatus ||
              analysis.compliance ||
              "Under Review",
            pointsAchieved: analysis.pointsAchieved || 0,
            pointsTargeted: analysis.pointsAvailable || 1,
            gapAnalysis: analysis.gapAnalysis || analysis.summary || "",
            recommendations: analysis.recommendations || "",
            summary: analysis.gapAnalysis
              ? analysis.gapAnalysis.substring(0, 200) + "..."
              : "Analysis completed",
          };
        }
      });
    }

    return fileAnalysis;
  }

  /**
   * Extract gaps from analysis data
   */
  extractGaps(creditData, fullResults) {
    const gaps = [];

    // Extract from credit data
    if (creditData && creditData.gapAnalysis) {
      if (Array.isArray(creditData.gapAnalysis)) {
        gaps.push(...creditData.gapAnalysis);
      } else if (typeof creditData.gapAnalysis === "string") {
        gaps.push({ description: creditData.gapAnalysis });
      }
    }

    // Extract from full results
    if (fullResults && fullResults.analysis) {
      Object.values(fullResults.analysis).forEach((analysis) => {
        if (analysis && analysis.gapAnalysis) {
          if (Array.isArray(analysis.gapAnalysis)) {
            gaps.push(...analysis.gapAnalysis);
          } else if (typeof analysis.gapAnalysis === "string") {
            gaps.push({ description: analysis.gapAnalysis });
          }
        }
      });
    }

    return gaps;
  }

  /**
   * Extract structured recommendations from analysis data
   */
  extractStructuredRecommendations(creditData, fullResults) {
    const recommendations = [];

    // Extract from credit data
    if (creditData && creditData.recommendations) {
      if (Array.isArray(creditData.recommendations)) {
        recommendations.push(
          ...creditData.recommendations.map((rec) => ({
            description:
              typeof rec === "string" ? rec : rec.description || rec.text,
            priority: rec.priority || "Medium",
          }))
        );
      }
    }

    // Extract from full results
    if (fullResults && fullResults.analysis) {
      Object.values(fullResults.analysis).forEach((analysis) => {
        if (analysis && analysis.recommendations) {
          if (Array.isArray(analysis.recommendations)) {
            recommendations.push(
              ...analysis.recommendations.map((rec) => ({
                description:
                  typeof rec === "string" ? rec : rec.description || rec.text,
                priority: rec.priority || "Medium",
              }))
            );
          } else if (typeof analysis.recommendations === "string") {
            recommendations.push({
              description: analysis.recommendations,
              priority: "Medium",
            });
          }
        }
      });
    }

    return recommendations;
  }

  /**
   * Extract next steps from analysis data
   */
  extractNextSteps(creditData, fullResults) {
    const nextSteps = [];

    // Extract from credit data
    if (creditData && creditData.nextSteps) {
      if (Array.isArray(creditData.nextSteps)) {
        nextSteps.push(...creditData.nextSteps);
      } else if (typeof creditData.nextSteps === "string") {
        nextSteps.push({ action: creditData.nextSteps });
      }
    }

    // Extract from recommendations as next steps
    if (creditData && creditData.recommendations) {
      const recAsSteps = Array.isArray(creditData.recommendations)
        ? creditData.recommendations.slice(0, 3)
        : [creditData.recommendations];

      recAsSteps.forEach((rec) => {
        const action =
          typeof rec === "string" ? rec : rec.description || rec.text;
        if (action) {
          nextSteps.push({ action: action });
        }
      });
    }

    // Default next steps if none found
    if (nextSteps.length === 0) {
      nextSteps.push(
        {
          action:
            "Review submitted documentation for compliance with LEED requirements",
        },
        {
          action:
            "Address any identified gaps in documentation or implementation",
        },
        { action: "Prepare final compliance report for LEED submission" }
      );
    }

    return nextSteps;
  }
}

module.exports = ReportGenerator;
