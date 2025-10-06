const LEEDFormGenerator = require("../../../common/docx/LEEDFormGenerator");
const {
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
} = require("docx");

/**
 * IEQCR3 - Construction Indoor Air Quality Management Plan
 * Document generator for official LEED credit forms
 */
class IEQCR3DocumentGenerator extends LEEDFormGenerator {
  /**
   * Get available templates for IEQCR3
   */
  getAvailableTemplates() {
    return ["management-plan", "compliance-report", "credit-form"];
  }

  /**
   * Create IEQCR3 Credit Form Document
   */
  async createCreditFormDocument(data) {
    // Load LEED logo
    let logoBuffer = null;
    try {
      logoBuffer = await this.loadImage("logos/leed_certificate_logo.png");
    } catch (error) {
      console.warn("Could not load LEED logo:", error.message);
    }

    const sections = [
      this.createLEEDFormHeader(data, logoBuffer),
      this.createCreditTitleSection(data),
      this.createProjectInfoTable(data),
      this.createIAQManagementSection(data),
      this.createHVACProtectionSection(data),
      this.createNoSmokingSection(data),
      this.createFileUploadSection(data),
      this.createPhotographsSection(data),
      this.createSpecialCircumstancesSection(data),
    ];

    return this.createDocument(sections, {
      title: `${data.creditCode || "IEQCR3"} - Credit Form`,
      subject: "LEED Credit Form",
      keywords: ["LEED", "Credit Form", "IEQCR3", "Indoor Air Quality"],
    });
  }

  /**
   * Create Management Plan Document
   */
  createManagementPlanDocument(data) {
    const sections = [
      this.createTitleSection({
        ...data,
        title: "CONSTRUCTION INDOOR AIR QUALITY MANAGEMENT PLAN",
      }),
      this.createProjectInfoSection(data),
      this.createCreditOverviewSection(data),
      this.createExecutiveSummarySection(data),
      this.createRequirementsSection(data),
      this.createImplementationSection(data),
      this.createMonitoringSection(data),
      this.createAppendicesSection(data),
    ];

    return this.createDocument(sections, {
      title: `${data.creditCode || "IEQCR3"} - Construction Indoor Air Quality Management Plan`,
      subject: "LEED Credit Documentation",
      keywords: ["LEED", "Construction", "Indoor Air Quality", "IEQCR3"],
    });
  }

  /**
   * Create Compliance Report Document
   */
  createComplianceReportDocument(data) {
    const sections = [
      this.createTitleSection({
        ...data,
        title: "IEQCR3 COMPLIANCE REPORT",
      }),
      this.createProjectInfoSection(data),
      this.createCreditOverviewSection(data),
      this.createComplianceAnalysisSection(data),
      this.createFindingsSection(data),
      this.createRecommendationsSection(data),
      this.createConclusionSection(data),
    ];

    return this.createDocument(sections, {
      title: `${data.creditCode || "IEQCR3"} - Compliance Report`,
      subject: "LEED Compliance Report",
      keywords: ["LEED", "Compliance", "Report", "IEQCR3"],
    });
  }

  // IEQCR3 Specific Sections

  createCreditTitleSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "LEED v4 BD+C: Schools",
            size: 24,
            bold: true,
          }),
        ],
        alignment: "center",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `${data.creditCode || "IEQCR3"}: Construction Indoor Air Quality Management Plan`,
            size: 20,
            bold: true,
          }),
        ],
        alignment: "center",
        spacing: { before: 200, after: 300 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Credit Form",
            size: 16,
            bold: true,
          }),
        ],
        alignment: "center",
        spacing: { before: 100, after: 400 },
      }),
    ];
  }

  createProjectInfoTable(data) {
    const projectInfo = [
      ["Project Name:", data.projectName || "Project Name Not Available"],
      ["Project Number:", data.projectNumber || "Project Number Not Available"],
      ["Project Type:", data.projectType || "Project Type Not Specified"],
      ["Project Location:", data.projectLocation || "Location Not Specified"],
      ["Owner:", data.owner || "Owner Not Specified"],
      ["Architect:", data.architect || "Architect Not Specified"],
      ["Contractor:", data.contractor || "Contractor Not Specified"],
      ["LEED Consultant:", data.leedConsultant || "GREEN AI Platform"],
      ["Document Version:", data.documentVersion || "1.0"],
      ["Date:", data.generatedDate || new Date().toLocaleDateString()],
    ];

    const table = new Table({
      width: {
        size: 100,
        type: WidthType.PERCENTAGE,
      },
      columnWidths: [3000, 7000], // Fixed column widths in DXA units (30% / 70%)
      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        insideHorizontal: {
          style: BorderStyle.SINGLE,
          size: 1,
          color: "CCCCCC",
        },
        insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
      },
      rows: projectInfo.map(
        ([label, value]) =>
          new TableRow({
            children: [
              new TableCell({
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: label,
                        bold: true,
                        size: 20,
                      }),
                    ],
                    spacing: { before: 100, after: 100 },
                  }),
                ],
                width: {
                  size: 3000,
                  type: WidthType.DXA,
                },
                margins: {
                  top: 100,
                  bottom: 100,
                  left: 150,
                  right: 150,
                },
                shading: {
                  fill: "F5F5F5",
                  type: ShadingType.CLEAR,
                },
              }),
              new TableCell({
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: value,
                        size: 20,
                      }),
                    ],
                    spacing: { before: 100, after: 100 },
                  }),
                ],
                width: {
                  size: 7000,
                  type: WidthType.DXA,
                },
                margins: {
                  top: 100,
                  bottom: 100,
                  left: 150,
                  right: 150,
                },
              }),
            ],
          })
      ),
    });

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Project Information",
            size: 24,
            bold: true,
          }),
        ],
        spacing: { before: 400, after: 200 },
      }),
      table,
      new Paragraph({
        children: [new TextRun({ text: "", size: 1 })],
        spacing: { before: 300, after: 200 },
      }),
    ];
  }

  createIAQManagementSection(data) {
    const elements = [];

    // Checkbox and main requirement
    elements.push(
      this.createCheckboxRequirement(
        "The IAQ management plan includes SMACNA IAQ Guidelines For Occupied Buildings Under Construction, Second Edition (2007) IAQ management practices."
      )
    );

    // Description section
    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Describe the methods by which absorptive materials (installed or stored on-site) were protected from moisture damage during the construction and preoccupancy phases.",
            size: 18,
          }),
        ],
        spacing: { before: 200, after: 150 },
      })
    );

    // Protection methods content box
    const protectionMethods = this.getProtectionMethods(data);
    const moistureText =
      data.moistureProtectionMethods &&
      String(data.moistureProtectionMethods).trim().length > 0
        ? String(data.moistureProtectionMethods)
        : null;
    const contentParagraphs = [
      new Paragraph({
        children: [
          new TextRun({
            text: "1. Moisture Protection for Absorptive Materials",
            bold: true,
            size: 18,
          }),
        ],
        spacing: { before: 100, after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: moistureText || "",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "2. HVAC Protection",
            bold: true,
            size: 18,
          }),
        ],
        spacing: { after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: protectionMethods.hvacProtection || "",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "3. Source Control",
            bold: true,
            size: 18,
          }),
        ],
        spacing: { after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: protectionMethods.sourceControl || "",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "4. Pathway Interruption and Housekeeping",
            bold: true,
            size: 18,
          }),
        ],
        spacing: { after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: protectionMethods.pathwayInterruption || "",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Refer to the uploaded IAQ management plan and sample photos for more details.",
            size: 16,
            italics: true,
          }),
        ],
        spacing: { after: 100 },
      }),
    ];

    elements.push(this.createContentBox(contentParagraphs));

    return elements;
  }

  createHVACProtectionSection(data) {
    const elements = [];

    // Section title
    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "For projects that operated permanently installed air handling units during construction",
            bold: true,
            size: 18,
          }),
        ],
        spacing: { before: 300, after: 150 },
      })
    );

    // Description
    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Describe the filtration used on air handling units. Include the rating (MERV 8 or F5) and dates filters were replaced.",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      })
    );

    // Response box
    const hvacOperation = this.getHVACOperationInfo(data);
    const rating = data.hvacFilterRating
      ? ` Filter rating: ${data.hvacFilterRating}.`
      : "";
    const datesText =
      Array.isArray(data.filterReplacementDates) &&
      data.filterReplacementDates.length > 0
        ? ` Replacement dates: ${data.filterReplacementDates.join(", ")}.`
        : "";
    const baseText = hvacOperation.description || "";
    elements.push(this.createContentBox(`${baseText}${rating}${datesText}`));

    elements.push(
      this.createOccupancyDateField(
        hvacOperation.occupancyDate ||
          data.occupancyDate ||
          "September 04, 2023"
      )
    );

    return elements;
  }

  createNoSmokingSection(data) {
    return [
      this.createCheckboxRequirement(
        "The IAQ management plan includes a no-smoking plan that prohibits the use of tobacco products inside the building(s) and within 25 ft (7.5 m) of the building entrance(s) during construction."
      ),
    ];
  }

  createFileUploadSection(data) {
    const elements = [];

    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Upload the IAQ management plan for the project. Highlight IAQ management practices implemented during construction and preoccupancy phases.",
            size: 16,
          }),
        ],
        spacing: { before: 200, after: 150 },
      })
    );

    // File upload table
    const uploadedFiles = this.getUploadedFiles(data);
    elements.push(this.createFileUploadTable(uploadedFiles));

    return elements;
  }

  createPhotographsSection(data) {
    const elements = [];

    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Upload the photographs or a narrative documenting each of the IAQ measures implemented. Photographs should be annotated to indicate the IAQ measure depicted and the general location of the photograph. Additionally, provide photographs or a narrative documenting the methods employed to protect absorptive materials from moisture damage during construction and pre-occupancy. Highlight materials stored or installed on-site.",
            size: 16,
          }),
        ],
        spacing: { before: 300, after: 150 },
      })
    );

    // Photographs table
    const photographFiles = this.getPhotographFiles(data);
    elements.push(this.createFileUploadTable(photographFiles));

    return elements;
  }

  createSpecialCircumstancesSection(data) {
    const elements = [];

    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Special Circumstances",
            bold: true,
            size: 20,
          }),
        ],
        spacing: { before: 400, after: 200 },
      })
    );

    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Describe the circumstances limiting the project team's ability to provide the submittals required in this form. Be sure to reference what additional documentation has been provided, if any. Non-standard documentation will be considered upon its merits. (Optional)",
            size: 16,
          }),
        ],
        spacing: { after: 150 },
      })
    );

    // Special circumstances text box
    const specialCircumstances = this.getSpecialCircumstances(data);
    elements.push(
      this.createContentBox(specialCircumstances.description || "")
    );

    return elements;
  }

  // Additional sections for management plan and compliance report

  createExecutiveSummarySection(data) {
    const elements = [
      new Paragraph({
        children: [
          new TextRun({
            text: "EXECUTIVE SUMMARY",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
    ];

    // Use real executive summary if available
    let executiveSummaryText = "";
    if (
      data.executiveSummary &&
      typeof data.executiveSummary === "string" &&
      !data.executiveSummary.includes("not available")
    ) {
      executiveSummaryText = data.executiveSummary;
    } else if (
      data.overallAssessment &&
      typeof data.overallAssessment === "string" &&
      !data.overallAssessment.includes("not available")
    ) {
      executiveSummaryText = data.overallAssessment;
    } else if (
      data.analysisSummary &&
      typeof data.analysisSummary === "string" &&
      !data.analysisSummary.includes("not available")
    ) {
      executiveSummaryText = data.analysisSummary;
    } else {
      // Generate summary from real data if available
      const pointsAchieved = data.pointsAchieved || 0;
      const pointsAvailable = data.pointsAvailable || 1;
      const complianceStatus = data.complianceStatus || "Under Review";

      executiveSummaryText = `Based on the analysis of submitted documents, this Construction Indoor Air Quality Management Plan addresses LEED v4 for Schools IEQ Credit 3 requirements. Analysis shows ${pointsAchieved} of ${pointsAvailable} points achieved with ${complianceStatus} status.`;
    }

    elements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: executiveSummaryText,
            size: 18,
          }),
        ],
        spacing: { after: 200 },
      })
    );

    // Use real key findings if available
    if (
      data.keyFindings &&
      Array.isArray(data.keyFindings) &&
      data.keyFindings.length > 0
    ) {
      // Filter out generic findings
      const realFindings = data.keyFindings.filter(
        (finding) =>
          !finding.includes("not available") &&
          !finding.includes("not specified") &&
          finding.length > 20
      );

      if (realFindings.length > 0) {
        elements.push(
          new Paragraph({
            children: [
              new TextRun({
                text: "Key Findings:",
                bold: true,
                size: 18,
              }),
            ],
            spacing: { before: 200, after: 100 },
          })
        );

        realFindings.forEach((finding) => {
          elements.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `• ${finding}`,
                  size: 16,
                }),
              ],
              spacing: { after: 100 },
              indent: { left: 360 },
            })
          );
        });
      }
    }

    return elements;
  }

  createRequirementsSection(data) {
    // Use real requirements from analysis if available
    let requirements = [];

    if (data.requirements && Array.isArray(data.requirements)) {
      // Filter out generic requirements and use real ones
      requirements = data.requirements.filter(
        (req) =>
          !req.includes("not specified") &&
          !req.includes("not available") &&
          req.length > 20
      );
    }

    // If no real requirements found, extract from analysis results
    if (requirements.length === 0 && data.analysisResults) {
      // Try to extract requirements from analysis text
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const reqMatches = analysisText.match(
        /(?:requirement|must|shall|required|need|should)[^.!?]*[.!?]/gi
      );
      if (reqMatches && reqMatches.length > 0) {
        requirements = reqMatches.slice(0, 5).map((req) => req.trim());
      }
    }

    // Fallback to standard IEQCR3 requirements if no real data found
    if (requirements.length === 0) {
      requirements = [
        "Develop and implement a Construction Indoor Air Quality (IAQ) Management Plan",
        "Meet or exceed the requirements of Sheet Metal and Air Conditioning National Contractors Association (SMACNA) IAQ Guidelines for Occupied Buildings Under Construction",
        "Protect stored on-site or installed absorptive materials from moisture damage",
        "If permanently installed air handlers are used during construction, maintain filtration media during construction and replace all filtration media immediately prior to occupancy",
      ];
    }

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "CREDIT REQUIREMENTS",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      ...requirements.map(
        (req) =>
          new Paragraph({
            children: [
              new TextRun({
                text: `• ${req}`,
                size: 16,
              }),
            ],
            spacing: { after: 150 },
            indent: { left: 360 },
          })
      ),
    ];
  }

  createImplementationSection(data) {
    // Use real implementation strategy from analysis
    let implementationText = "";

    if (
      data.implementationStrategy &&
      !data.implementationStrategy.includes("not specified")
    ) {
      implementationText = data.implementationStrategy;
    } else if (
      data.analysisResults &&
      !data.analysisResults.includes("not available")
    ) {
      // Extract implementation details from analysis
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const implMatches = analysisText.match(
        /(?:implementation|strategy|approach|method)[^.!?]*[.!?]/gi
      );
      if (implMatches && implMatches.length > 0) {
        implementationText = implMatches.slice(0, 3).join(" ");
      }
    }

    // Fallback if no real data found
    if (!implementationText || implementationText.length < 50) {
      implementationText =
        "The implementation strategy follows industry best practices and SMACNA guidelines to ensure optimal indoor air quality during construction phases.";
    }

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "IMPLEMENTATION STRATEGY",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: implementationText,
            size: 16,
          }),
        ],
        spacing: { after: 200 },
      }),
    ];
  }

  createMonitoringSection(data) {
    // Use real monitoring plan from analysis
    let monitoringText = "";

    if (data.monitoringPlan && !data.monitoringPlan.includes("not specified")) {
      monitoringText = data.monitoringPlan;
    } else if (
      data.analysisResults &&
      !data.analysisResults.includes("not available")
    ) {
      // Extract monitoring details from analysis
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const monitorMatches = analysisText.match(
        /(?:monitor|track|verify|maintain|check)[^.!?]*[.!?]/gi
      );
      if (monitorMatches && monitorMatches.length > 0) {
        monitoringText = monitorMatches.slice(0, 3).join(" ");
      }
    }

    // Fallback if no real data found
    if (!monitoringText || monitoringText.length < 50) {
      monitoringText =
        "Regular monitoring and maintenance procedures will be implemented to ensure compliance with credit requirements throughout the construction phase.";
    }

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "MONITORING AND MAINTENANCE",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: monitoringText,
            size: 16,
          }),
        ],
        spacing: { after: 200 },
      }),
    ];
  }

  createAppendicesSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "APPENDICES",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Appendix A: SMACNA Guidelines Reference",
            bold: true,
          }),
        ],
        spacing: { after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Appendix B: Material Protection Procedures",
            bold: true,
          }),
        ],
        spacing: { after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Appendix C: Air Handler Maintenance Schedule",
            bold: true,
          }),
        ],
        spacing: { after: 100 },
      }),
    ];
  }

  createComplianceAnalysisSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "COMPLIANCE ANALYSIS",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.complianceAnalysis || "",
          }),
        ],
        spacing: { after: 200 },
      }),
    ];
  }

  createFindingsSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "FINDINGS",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.findings || "",
          }),
        ],
        spacing: { after: 200 },
      }),
    ];
  }

  createConclusionSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "CONCLUSION",
            bold: true,
            size: 28,
          }),
        ],
        heading: "HEADING_1",
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.conclusion || "",
          }),
        ],
        spacing: { after: 200 },
      }),
    ];
  }

  // Helper methods to extract data from ChatGPT response
  getProtectionMethods(data) {
    const methods = {
      hvacProtection: "",
      sourceControl: "",
      pathwayInterruption: "",
    };

    // Use real analysis data if available
    if (
      data.hvacProtectionMeasures &&
      !data.hvacProtectionMeasures.includes("not specified")
    ) {
      methods.hvacProtection = data.hvacProtectionMeasures;
    } else if (data.analysisResults) {
      // Extract HVAC protection from analysis text
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const hvacMatch = analysisText.match(
        /(?:hvac|air handling|ventilation|duct)[^.!?]*[^.!?]*[.!?]/gi
      );
      if (hvacMatch && hvacMatch.length > 0) {
        methods.hvacProtection = hvacMatch.slice(0, 2).join(" ");
      }
    }

    if (
      data.sourceControlMeasures &&
      !data.sourceControlMeasures.includes("not specified")
    ) {
      methods.sourceControl = data.sourceControlMeasures;
    } else if (data.analysisResults) {
      // Extract source control from analysis text
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const sourceMatch = analysisText.match(
        /(?:source|material|emission|dust|control)[^.!?]*[^.!?]*[.!?]/gi
      );
      if (sourceMatch && sourceMatch.length > 0) {
        methods.sourceControl = sourceMatch.slice(0, 2).join(" ");
      }
    }

    if (
      data.pathwayInterruption &&
      !data.pathwayInterruption.includes("not specified")
    ) {
      methods.pathwayInterruption = data.pathwayInterruption;
    } else if (data.analysisResults) {
      // Extract pathway interruption from analysis text
      const analysisText =
        typeof data.analysisResults === "string"
          ? data.analysisResults
          : JSON.stringify(data.analysisResults);
      const pathwayMatch = analysisText.match(
        /(?:pathway|barrier|clean|housekeep|prevent)[^.!?]*[^.!?]*[.!?]/gi
      );
      if (pathwayMatch && pathwayMatch.length > 0) {
        methods.pathwayInterruption = pathwayMatch.slice(0, 2).join(" ");
      }
    }

    // Do not set fallbacks; leave empty if GPT did not provide specifics

    return methods;
  }

  getHVACOperationInfo(data) {
    let hvacDescription = "";

    // First try to extract specific HVAC operation information from analysis
    if (data.analysisResults) {
      const analysisText = JSON.stringify(data.analysisResults).toLowerCase();

      // Look for HVAC operation details
      const hvacMatch = analysisText.match(
        /hvac[\s\w]*operation[^.]{0,200}\./gi
      );
      if (hvacMatch && hvacMatch.length > 0) {
        hvacDescription = hvacMatch[0];
      } else {
        // Look for system operation mentions
        const systemMatch = analysisText.match(
          /system[\s\w]*operation[^.]{0,150}\./gi
        );
        if (systemMatch && systemMatch.length > 0) {
          hvacDescription = systemMatch[0];
        } else {
          // Look for ventilation information
          const ventMatch = analysisText.match(
            /ventilation[\s\w]*[^.]{0,150}\./gi
          );
          if (ventMatch && ventMatch.length > 0) {
            hvacDescription = ventMatch[0];
          }
        }
      }
    }

    // Check for specific sections in analysis data
    if (!hvacDescription && data.requirementsAnalysis) {
      const reqText = data.requirementsAnalysis.toLowerCase();
      if (reqText.includes("hvac")) {
        const hvacSection = reqText.substring(
          reqText.indexOf("hvac"),
          reqText.indexOf(".", reqText.indexOf("hvac")) + 1
        );
        if (hvacSection.length > 10) {
          hvacDescription = hvacSection;
        }
      }
    }

    // Check monitoring section for HVAC info
    if (!hvacDescription && data.monitoringProtocol) {
      const monitoringText = data.monitoringProtocol.toLowerCase();
      if (
        monitoringText.includes("hvac") ||
        monitoringText.includes("ventilation")
      ) {
        const hvacSection = monitoringText.substring(
          Math.max(
            monitoringText.indexOf("hvac"),
            monitoringText.indexOf("ventilation")
          ),
          monitoringText.indexOf(
            ".",
            Math.max(
              monitoringText.indexOf("hvac"),
              monitoringText.indexOf("ventilation")
            )
          ) + 1
        );
        if (hvacSection.length > 10) {
          hvacDescription = hvacSection;
        }
      }
    }

    // Use provided HVAC data if available
    if (!hvacDescription && (data.hvacFilterInfo || data.hvacOperation)) {
      hvacDescription = data.hvacFilterInfo || data.hvacOperation;
    }

    // Clean up and format the extracted information
    if (hvacDescription) {
      hvacDescription = hvacDescription.replace(/[\[\]"{}]/g, "").trim();
      if (hvacDescription.length > 300) {
        hvacDescription = hvacDescription.substring(0, 300) + "...";
      }
      hvacDescription =
        hvacDescription.charAt(0).toUpperCase() + hvacDescription.slice(1);
    } else {
      // Fallback based on compliance status
      if (data.complianceStatus) {
        const status = data.complianceStatus.toLowerCase();
        if (status.includes("compliant")) {
          hvacDescription =
            "HVAC systems are operated in accordance with IAQ management requirements during construction.";
        } else if (status.includes("partial")) {
          hvacDescription =
            "HVAC system operation partially meets IAQ management requirements. Improvements needed.";
        } else {
          hvacDescription =
            "HVAC system operation requires adjustment to meet IAQ management standards.";
        }
      } else {
        hvacDescription =
          "HVAC systems operated with filtration and positive pressurization during construction to protect indoor air quality.";
      }
    }

    return {
      description: hvacDescription,
      occupancyDate: data.occupancyDate || data.completionDate,
    };
  }

  getSpecialCircumstances(data) {
    let description = "";

    // Extract from direct properties first
    if (data.specialCircumstances || data.additionalNotes) {
      description = data.specialCircumstances || data.additionalNotes;
    } else if (data.analysisResults) {
      // Extract special circumstances from analysis results
      const analysisText = JSON.stringify(data.analysisResults).toLowerCase();

      // Look for special circumstances, challenges, or unique conditions
      const circumstancePatterns = [
        /special[\s\w]*circumstance[^.]{0,200}\./gi,
        /unique[\s\w]*condition[^.]{0,150}\./gi,
        /challenge[^.]{0,150}\./gi,
        /exception[^.]{0,150}\./gi,
        /consideration[^.]{0,150}\./gi,
      ];

      for (const pattern of circumstancePatterns) {
        const match = analysisText.match(pattern);
        if (match && match.length > 0) {
          description = match[0];
          break;
        }
      }

      // If no specific patterns found, look for recommendations or gap analysis
      if (!description && data.analysisResults.recommendations) {
        const recommendations = data.analysisResults.recommendations;
        if (
          typeof recommendations === "string" &&
          recommendations.length > 20
        ) {
          description = `Recommendations: ${recommendations.substring(0, 200)}...`;
        }
      } else if (!description && data.analysisResults.gapAnalysis) {
        const gapAnalysis = data.analysisResults.gapAnalysis;
        if (typeof gapAnalysis === "string" && gapAnalysis.length > 20) {
          description = `Gap Analysis: ${gapAnalysis.substring(0, 200)}...`;
        }
      }
    }

    // Check for issues or non-compliance notes
    if (!description && data.complianceStatus) {
      const status = data.complianceStatus.toLowerCase();
      if (status.includes("non-compliant") || status.includes("partial")) {
        description =
          "Project requires special attention to meet IAQ management requirements.";
      } else if (status.includes("gap") || status.includes("issue")) {
        description =
          "Issues identified that require resolution for full compliance.";
      }
    }

    // Clean up the description if found
    if (description) {
      description = description.replace(/[\[\]"{}]/g, "").trim();
      if (description.length > 300) {
        description = description.substring(0, 300) + "...";
      }
      description = description.charAt(0).toUpperCase() + description.slice(1);
    }

    return {
      description: description,
    };
  }

  getUploadedFiles(data) {
    const files = [];

    // Extract real file information from analysis data
    if (
      data.fileAnalysis &&
      data.fileAnalysis.fileDetails &&
      Array.isArray(data.fileAnalysis.fileDetails)
    ) {
      data.fileAnalysis.fileDetails.forEach((file) => {
        files.push({
          filename: file.filename || "Document",
          description: this.getFileDescription(file),
          status: this.formatComplianceStatus(file.status || file.compliance),
        });
      });
    } else if (
      data.analysisResults &&
      typeof data.analysisResults === "object"
    ) {
      // Extract from direct analysis results structure
      Object.entries(data.analysisResults).forEach(([filename, result]) => {
        if (filename && filename.includes(".")) {
          // Check if it looks like a filename
          files.push({
            filename: filename,
            description: this.getAnalysisDescription(result),
            status: this.formatComplianceStatus(
              result.compliance || result.status
            ),
          });
        }
      });
    } else if (data.files && typeof data.files === "object") {
      // Extract from files object if available
      Object.entries(data.files).forEach(([filename, fileData]) => {
        files.push({
          filename: filename,
          description: "IAQ Management Plan Document",
          status: this.formatComplianceStatus(
            fileData.compliance || "Compliant"
          ),
        });
      });
    }

    // If no real files found, create entry indicating analysis was performed
    if (files.length === 0) {
      const analysisPerformed =
        data.analysisResults || data.executiveSummary || data.complianceStatus;
      if (analysisPerformed) {
        files.push({
          filename: "Analyzed Documentation",
          description:
            "Construction Indoor Air Quality Management Plan documentation was analyzed",
          status: this.formatComplianceStatus(
            data.complianceStatus || "Analyzed"
          ),
        });
      } else {
        files.push({
          filename: "IAQ_Management_Plan.pdf",
          description: "Construction Indoor Air Quality Management Plan",
          status: "Pending Review",
        });
      }
    }

    return files;
  }

  getFileDescription(file) {
    if (file.gapAnalysis && file.gapAnalysis.length > 20) {
      // Use first part of gap analysis as description
      return file.gapAnalysis.substring(0, 100) + "...";
    } else if (file.recommendations && file.recommendations.length > 20) {
      return "IAQ documentation with recommendations provided";
    } else {
      return "IAQ Management Plan Document";
    }
  }

  getAnalysisDescription(result) {
    if (result && typeof result === "object") {
      if (result.gapAnalysis && result.gapAnalysis.length > 20) {
        return `Analysis: ${result.gapAnalysis.substring(0, 80)}...`;
      } else if (result.summary && result.summary.length > 20) {
        return `Summary: ${result.summary.substring(0, 80)}...`;
      }
    }
    return "IAQ Management Plan Document - Analyzed";
  }

  formatComplianceStatus(status) {
    if (!status) return "Under Review";

    const statusStr = String(status).toLowerCase();
    if (statusStr.includes("compliant") && !statusStr.includes("non")) {
      return "Compliant";
    } else if (statusStr.includes("partial")) {
      return "Partially Compliant";
    } else if (statusStr.includes("non") || statusStr.includes("fail")) {
      return "Non-Compliant";
    } else if (statusStr.includes("pass") || statusStr.includes("achieve")) {
      return "Compliant";
    } else {
      return status;
    }
  }

  createFileUploadTable(files) {
    const tableRows = [
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "File Name",
                    bold: true,
                    size: 18,
                  }),
                ],
                spacing: { before: 100, after: 100 },
              }),
            ],
            width: { size: 4000, type: WidthType.DXA },
            margins: {
              top: 100,
              bottom: 100,
              left: 150,
              right: 150,
            },
            shading: {
              fill: "F5F5F5",
              type: ShadingType.CLEAR,
            },
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "Description",
                    bold: true,
                    size: 18,
                  }),
                ],
                spacing: { before: 100, after: 100 },
              }),
            ],
            width: { size: 4000, type: WidthType.DXA },
            margins: {
              top: 100,
              bottom: 100,
              left: 150,
              right: 150,
            },
            shading: {
              fill: "F5F5F5",
              type: ShadingType.CLEAR,
            },
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: "Status",
                    bold: true,
                    size: 18,
                  }),
                ],
                spacing: { before: 100, after: 100 },
              }),
            ],
            width: { size: 2000, type: WidthType.DXA },
            margins: {
              top: 100,
              bottom: 100,
              left: 150,
              right: 150,
            },
            shading: {
              fill: "F5F5F5",
              type: ShadingType.CLEAR,
            },
          }),
        ],
      }),
    ];

    // Add file rows
    files.forEach((file) => {
      tableRows.push(
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: file.filename,
                      size: 16,
                    }),
                  ],
                  spacing: { before: 100, after: 100 },
                }),
              ],
              width: { size: 4000, type: WidthType.DXA },
              margins: {
                top: 100,
                bottom: 100,
                left: 150,
                right: 150,
              },
            }),
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: file.description,
                      size: 16,
                    }),
                  ],
                  spacing: { before: 100, after: 100 },
                }),
              ],
              width: { size: 4000, type: WidthType.DXA },
              margins: {
                top: 100,
                bottom: 100,
                left: 150,
                right: 150,
              },
            }),
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: file.status,
                      size: 16,
                    }),
                  ],
                  spacing: { before: 100, after: 100 },
                }),
              ],
              width: { size: 2000, type: WidthType.DXA },
              margins: {
                top: 100,
                bottom: 100,
                left: 150,
                right: 150,
              },
            }),
          ],
        })
      );
    });

    return new Table({
      width: {
        size: 100,
        type: WidthType.PERCENTAGE,
      },
      columnWidths: [4000, 4000, 2000], // Fixed column widths in DXA units for 3 columns (40%, 40%, 20%)
      margins: {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
      },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        insideHorizontal: {
          style: BorderStyle.SINGLE,
          size: 1,
          color: "CCCCCC",
        },
        insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
      },
      rows: tableRows,
    });
  }

  createOccupancyDateField(date) {
    return new Paragraph({
      children: [
        new TextRun({
          text: "Building Occupancy Date: ",
          bold: true,
          size: 18,
        }),
        new TextRun({
          text: date || "Date Not Specified",
          size: 18,
        }),
      ],
      spacing: { before: 200, after: 200 },
    });
  }
}

module.exports = IEQCR3DocumentGenerator;
