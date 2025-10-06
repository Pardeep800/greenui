const Logger = require("@leed-ai/logger");

const logger = new Logger("template-document-service");

const { creditNames, categoryMap } = require("../utils/creditNames");

class TemplateDocumentService {
  constructor() {
    this.docxService = require("./docxDocumentService");
  }

  async generateCreditForm(creditData, projectData, analysisData = {}) {
    try {
      logger.info(`Generating credit form for ${creditData.creditCode}`);

      const templateData = this.prepareCreditFormData(creditData, projectData, analysisData);
      
      const docxBuffer = await this.docxService.generateDocumentFromTemplate(
        "credit-form",
        templateData,
        creditData.creditCode
      );

      return {
        name: `${creditData.title}`,
        buffer: docxBuffer,
        filename: `${creditData.title}.docx`,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        templateData,
      };
    } catch (error) {
      logger.error(
        `Failed to generate credit form for ${creditData.creditCode}:`,
        error
      );
      throw error;
    }
  }

  async generateScorecard(projectData, creditsData = {}) {
    try {
      logger.info(
        `Generating scorecard for project ${projectData.projectName}`
      );

      const templateData = this.prepareScorecardData(projectData, creditsData);
      
      const docxBuffer = await this.docxService.generateDocumentFromTemplate(
        "scorecard",
        templateData,
        "scorecard"
      );

      return {
        name: `${projectData.projectName} Scorecard`,
        buffer: docxBuffer,
        filename: `${projectData.projectName}_Scorecard.docx`,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        templateData,
      };
    } catch (error) {
      logger.error(
        `Failed to generate scorecard for project ${projectData.projectName}:`,
        error
      );
      throw error;
    }
  }

  prepareCreditFormData(creditData, projectData, analysisData) {
    const templateData = {
      creditCode: creditData.creditCode,
      creditName:
        creditData.creditName ||
        this.getCreditDisplayName(creditData.creditCode),
      projectType: projectData.projectType || "Schools",
      projectName: projectData.projectName || "Untitled Project",
      projectNumber: projectData.projectNumber || "N/A",
      version: "V01",
      generatedDate: new Date().toLocaleDateString(),

      requirements: this.extractRequirements(analysisData, creditData),
      submissionRequirements: this.extractSubmissionRequirements(creditData, analysisData),
      uploadedFiles: this.extractUploadedFiles(analysisData),

      occupancyDate: this.extractOccupancyDate(analysisData),
      specialCircumstances: this.extractSpecialCircumstances(analysisData),
      specialCircumstancesDescription:
        this.getSpecialCircumstancesDescription(creditData.creditCode),
      uploadDescription: this.getUploadDescription(creditData.creditCode),

      pointsSummary: this.generatePointsSummary(analysisData, creditData),

      complianceNarrative: analysisData?.compliancePath?.narrative || "",
      compliancePath: analysisData?.compliancePath?.path || "",
      calculations: this.extractCalculations(analysisData),
      formFields: this.extractFormFields(analysisData),
      apStatement: analysisData?.apStatement || "",
    };

    const { mergeFormFields } = require("../utils/formFieldMaps");
    const mergedFormFields = mergeFormFields(
      analysisData?.formFields,
      creditData.creditCode,
      {
        projectName: templateData.projectName,
        projectNumber: templateData.projectNumber,
        projectType: templateData.projectType,
      }
    );

    templateData.formFields = mergedFormFields;
    return templateData;
  }

  prepareScorecardData(projectData, creditsData) {
    const categories = this.calculateCategoryScores(creditsData);
    const totalPoints = this.calculateTotalPoints(categories);
    const certificationLevel = this.determineCertificationLevel(
      totalPoints.achieved
    );

    return {
      projectName: projectData.projectName || "Untitled Project",
      projectNumber: projectData.projectNumber || "N/A",
      projectType: projectData.projectType || "Schools",
      projectLocation: projectData.location || "N/A",
      projectSize: projectData.size || "N/A",
      generatedDate: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),

      categories: categories.map((cat) => ({
        ...cat,
        progressAngle: (cat.pointsAchieved / cat.pointsAvailable) * 360,
        percentage: Math.round(
          (cat.pointsAchieved / cat.pointsAvailable) * 100
        ),
        expanded: false,
      })),

      totalPointsAchieved: totalPoints.achieved,
      totalPointsAttempted: totalPoints.attempted,
      totalPointsAvailable: totalPoints.available,
      overallPercentage: Math.round(
        (totalPoints.achieved / totalPoints.available) * 100
      ),
      certificationLevel,

      generationTimestamp: new Date().toISOString(),
      version: "2.0",
    };
  }

  // Helper methods for data extraction and processing

  extractRequirements(analysisData, creditData) {
    const requirements = [];

    if (analysisData.requirements) {
      analysisData.requirements.forEach((req) => {
        requirements.push({
          text: req.text || req.description || req,
          isCompliant: req.isCompliant || req.compliant || false,
          complianceStatus: this.mapComplianceStatus(req.status),
          details: req.details || req.notes,
        });
      });
    }

    // Add default requirements if none found
    if (requirements.length === 0) {
      requirements.push({
        text: `The ${creditData.creditName || creditData.creditCode} requirements are being reviewed based on submitted documentation.`,
        isCompliant: false,
        complianceStatus: "unknown",
        details: "Please refer to uploaded documents for detailed analysis.",
      });
    }

    return requirements;
  }

  extractSubmissionRequirements(creditData, analysisData = {}) {
    const dynamic = Array.isArray(analysisData.requiredSubmittals)
      ? analysisData.requiredSubmittals.map((s) => ({
          text: s.description || s.name || "Required submittal",
          isCompleted: false,
        }))
      : [];

    const defaultSubmissions = [
      {
        text: "Upload the required documentation for this credit",
        isCompleted: true,
      },
      {
        text: "Complete all required forms and calculations",
        isCompleted: false,
      },
      {
        text: "Provide narrative documentation as needed",
        isCompleted: false,
      },
    ];

    return dynamic.length ? dynamic.concat(defaultSubmissions) : defaultSubmissions;
  }

  extractUploadedFiles(analysisData) {
    if (analysisData.files && Array.isArray(analysisData.files)) {
      return analysisData.files.map((file) => ({
        name: file.name || file.filename || "Unknown File",
        size: file.size ? this.formatFileSize(file.size) : "Unknown Size",
      }));
    }
    return [];
  }

  extractOccupancyDate(analysisData) {
    // Look for occupancy date in various places
    if (analysisData.occupancyDate) return analysisData.occupancyDate;
    if (analysisData.metadata && analysisData.metadata.occupancyDate) {
      return analysisData.metadata.occupancyDate;
    }
    return null;
  }

  extractSpecialCircumstances(analysisData) {
    if (analysisData.specialCircumstances)
      return analysisData.specialCircumstances;
    if (analysisData.notes) return analysisData.notes;
    return "";
  }

  extractCalculations(analysisData) {
    const c = analysisData?.calculations || {};
    return {
      methodology: c.methodology || "",
      inputs: Array.isArray(c.inputs) ? c.inputs : [],
      results: Array.isArray(c.results) ? c.results : [],
      assumptions: Array.isArray(c.assumptions) ? c.assumptions : [],
    };
  }

  extractFormFields(analysisData) {
    const f = analysisData?.formFields || {};
    return {
      version: f.version || "",
      notes: f.notes || "",
      fields: Array.isArray(f.fields) ? f.fields : [],
    };
  }

  generatePointsSummary(analysisData, creditData) {
    const available =
      creditData.pointsAvailable ||
      analysisData.pointsAvailable ||
      this.getDefaultPointsForCredit(creditData.creditCode);

    const attempted =
      creditData.pointsAttempted || analysisData.pointsAttempted || available;

    const achieved =
      creditData.pointsAchieved || analysisData.pointsAchieved || 0;

    return {
      available,
      attempted,
      achieved,
    };
  }

  calculateCategoryScores(creditsData) {
    const categories = [];

    Object.keys(categoryMap).forEach((categoryCode) => {
      const categoryCredits = Object.entries(creditsData)
        .filter(([creditCode]) => creditCode.startsWith(categoryCode))
        .map(([creditCode, creditData]) => {
          const pointsAvailable =
            creditData.pointsAvailable ||
            this.getDefaultPointsForCredit(creditCode);
          const pointsAchieved = creditData.pointsAchieved || 0;
          const status = this.determineCreditStatus(creditData);
          const compliancePercentage =
            pointsAvailable > 0
              ? Math.round((pointsAchieved / pointsAvailable) * 100)
              : 0;

          return {
            code: creditCode,
            name: this.getCreditDisplayName(creditCode),
            pointsAvailable,
            pointsAchieved,
            status,
            compliancePercentage,
            achieved: status === "achieved",
            gapAnalysis: this.generateGapAnalysis(creditData, status),
          };
        });

      if (categoryCredits.length > 0) {
        const pointsAvailable = categoryCredits.reduce(
          (sum, credit) => sum + credit.pointsAvailable,
          0
        );
        const pointsAchieved = categoryCredits.reduce(
          (sum, credit) => sum + credit.pointsAchieved,
          0
        );

        categories.push({
          ...categoryMap[categoryCode],
          code: categoryCode,
          pointsAvailable,
          pointsAchieved,
          credits: categoryCredits,
          percentage:
            pointsAvailable > 0
              ? Math.round((pointsAchieved / pointsAvailable) * 100)
              : 0,
        });
      }
    });

    return categories;
  }

  generateGapAnalysis(creditData, status) {
    if (status === "achieved") {
      return null; // No gap analysis needed for achieved credits
    }

    const gaps = [];

    if (status === "not-achieved") {
      gaps.push(
        "Documentation not provided or insufficient to demonstrate compliance."
      );
      gaps.push("Review credit requirements and provide necessary evidence.");
    } else if (status === "partial") {
      gaps.push(
        "Partial compliance achieved - additional documentation or improvements needed."
      );
      gaps.push("Focus on areas where requirements are not fully met.");
    }

    // Add specific recommendations based on credit data
    if (creditData.gapAnalysis) {
      gaps.push(creditData.gapAnalysis);
    }

    if (creditData.recommendations) {
      gaps.push("Recommendations: " + creditData.recommendations);
    }

    return gaps.join(" ");
  }

  calculateTotalPoints(categories) {
    const available = categories.reduce(
      (sum, cat) => sum + cat.pointsAvailable,
      0
    );
    const achieved = categories.reduce(
      (sum, cat) => sum + cat.pointsAchieved,
      0
    );
    const attempted = available; // For now, assume all points are attempted

    return { available, achieved, attempted };
  }

  determineCertificationLevel(achievedPoints) {
    if (achievedPoints >= 80) return "Platinum";
    if (achievedPoints >= 60) return "Gold";
    if (achievedPoints >= 50) return "Silver";
    if (achievedPoints >= 40) return "Certified";
    return "Not Certified";
  }

  // Utility methods

  mapComplianceStatus(status) {
    if (!status) return "unknown";
    const statusLower = status.toLowerCase();
    if (statusLower.includes("compliant") || statusLower.includes("pass"))
      return "compliant";
    if (statusLower.includes("non") || statusLower.includes("fail"))
      return "non-compliant";
    if (statusLower.includes("partial")) return "partial";
    return "unknown";
  }

  determineCreditStatus(creditData) {
    const achieved = creditData.pointsAchieved || 0;
    const available = creditData.pointsAvailable || 1;

    if (achieved >= available) return "achieved";
    if (achieved > 0) return "partial";
    return "not-achieved";
  }

  getCreditDisplayName(creditCode) {
    return creditNames[creditCode] || creditCode;
  }

  getDefaultPointsForCredit(creditCode) {
    // Default points based on credit type
    if (creditCode.includes("pr") || creditCode.includes("Pr")) return 0; // Prerequisites
    if (creditCode.startsWith("LT")) return 1;
    if (creditCode.startsWith("SS")) return 1;
    if (creditCode.startsWith("WE")) return 2;
    if (creditCode.startsWith("EA")) return 3;
    if (creditCode.startsWith("MR")) return 2;
    if (creditCode.startsWith("IEQ")) return 1;
    if (creditCode.startsWith("IN")) return 1;
    return 1;
  }

  getSpecialCircumstancesDescription(creditCode) {
    return "Describe the circumstances limiting the project team's ability to provide the submittals required in this form. Be sure to reference what additional documentation has been provided, if any. Non-standard documentation will be considered upon its merits. (Optional)";
  }

  getUploadDescription(creditCode) {
    const descriptions = {
      IEQc3:
        "Upload the IAQ management plan for the project. Highlight IAQ management practices implemented during construction and pre-occupancy phases.",
      IEQpr3:
        "Upload the Acoustic Performance Report and required documentation for minimum acoustic performance requirements.",
      IEQc4:
        "Upload the Indoor Air Quality Assessment Report and sample photos for more details.",
    };

    return (
      descriptions[creditCode] ||
      "Upload the required documentation for this credit. Highlight key information and compliance evidence."
    );
  }

  formatFileSize(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }
}

module.exports = new TemplateDocumentService();
