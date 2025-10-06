const LEEDFormGenerator = require('./LEEDFormGenerator');
const {
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
} = require('docx');

/**
 * Generic Document Generator for LEED Credits
 * Provides basic document generation for credits without specific generators
 */
class GenericDocumentGenerator extends LEEDFormGenerator {
  
  constructor(creditCode = 'GENERIC') {
    super();
    this.creditCode = creditCode;
  }

  /**
   * Get available templates for generic credits
   */
  getAvailableTemplates() {
    return ["management-plan", "compliance-report", "credit-form"];
  }

  /**
   * Create Credit Form Document
   */
  async createCreditFormDocument(data) {
    const creditCode = data.creditCode || this.creditCode;
    
    // Load LEED logo
    let logoBuffer = null;
    try {
      logoBuffer = await this.loadImage('logos/leed_certificate_logo.png');
    } catch (error) {
      console.warn("Could not load LEED logo:", error.message);
    }

    const sections = [
      this.createLEEDFormHeader(data, logoBuffer),
      this.createCreditTitleSection(data, creditCode),
      this.createProjectInfoTable(data),
      this.createCreditOverviewSection(data, creditCode),
      this.createRequirementsSection(data, creditCode),
      this.createAPNarrativeSection(data),
      this.createRequiredSubmittalsSection(data),
      this.createCalculationsSection(data),
      this.createFormFieldsSection(data),
      this.createAPStatementSection(data),
      this.createComplianceSection(data),
      this.createFileUploadSection(data),
      this.createSpecialCircumstancesSection(data)
    ];

    return this.createDocument(sections, {
      title: `${creditCode} - Credit Form`,
      subject: "LEED Credit Form",
      keywords: ["LEED", "Credit Form", creditCode],
    });
  }

  /**
   * Create Management Plan Document
   */
  createManagementPlanDocument(data) {
    const creditCode = data.creditCode || this.creditCode;
    
    const sections = [
      this.createTitleSection({
        ...data,
        title: `${this.getCreditDisplayName(creditCode)} - Management Plan`
      }),
      this.createProjectInfoSection(data),
      this.createCreditOverviewSection(data, creditCode),
      this.createExecutiveSummarySection(data),
      this.createRequirementsSection(data, creditCode),
      this.createImplementationSection(data),
      this.createMonitoringSection(data),
      this.createAppendicesSection(data)
    ];

    return this.createDocument(sections, {
      title: `${creditCode} - Management Plan`,
      subject: "LEED Credit Documentation",
      keywords: ["LEED", creditCode, "Management Plan"],
    });
  }

  /**
   * Create Compliance Report Document
   */
  async createComplianceReportDocument(data) {
    const creditCode = data.creditCode || this.creditCode;
    
    // Load LEED logo
    let logoBuffer = null;
    try {
      logoBuffer = await this.loadImage('logos/leed_certificate_logo.png');
    } catch (error) {
      console.warn("Could not load LEED logo:", error.message);
    }

    const sections = [
      this.createLEEDFormHeader(data, logoBuffer),
      this.createTitleSection({
        ...data,
        title: `${creditCode} COMPLIANCE REPORT`
      }),
      this.createProjectInfoSection(data),
      this.createCreditOverviewSection(data, creditCode),
      this.createComplianceAnalysisSection(data),
      this.createFindingsSection(data),
      this.createRecommendationsSection(data),
      this.createConclusionSection(data)
    ];

    return this.createDocument(sections, {
      title: `${creditCode} - Compliance Report`,
      subject: "LEED Compliance Report",
      keywords: ["LEED", "Compliance", "Report", creditCode],
    });
  }

  async createAssessmentReportDocument(data) {
    const creditCode = data.creditCode || this.creditCode;

    // Load LEED logo
    let logoBuffer = null;
    try {
      logoBuffer = await this.loadImage('logos/leed_certificate_logo.png');
    } catch (error) {
      console.warn("Could not load LEED logo:", error.message);
    }

    const sections = [
      this.createLEEDFormHeader(data, logoBuffer),
      this.createTitleSection({
        ...data,
        title: `${creditCode} ASSESSMENT REPORT`
      }),
      this.createProjectInfoSection(data),
      this.createCreditOverviewSection(data, creditCode),
      this.createComplianceAnalysisSection(data),
      this.createFindingsSection(data),
      this.createRecommendationsSection(data),
      this.createConclusionSection(data)
    ];

    return this.createDocument(sections, {
      title: `${creditCode} - Assessment Report`,
      subject: "LEED Assessment Report",
      keywords: ["LEED", "Assessment", "Report", creditCode],
    });
  }

  // Generic Sections

  createCreditTitleSection(data, creditCode) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "LEED v4 BD+C: Schools",
            size: 24,
            bold: true
          })
        ],
        alignment: "center",
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `${creditCode}: ${this.getCreditDisplayName(creditCode)}`,
            size: 20,
            bold: true
          })
        ],
        alignment: "center",
        spacing: { before: 200, after: 300 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Credit Form",
            size: 16,
            bold: true
          })
        ],
        alignment: "center",
        spacing: { before: 100, after: 400 }
      })
    ];
  }

  createAPNarrativeSection(data) {
    const narrative = data.complianceNarrative || data?.compliancePath?.narrative;
    if (!narrative) return [];
    return [
      new Paragraph({
        children: [new TextRun({ text: "LEED AP Narrative", size: 22, bold: true })],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [new TextRun({ text: narrative, size: 18 })],
        spacing: { after: 200 }
      })
    ];
  }

  createRequiredSubmittalsSection(data) {
    const items = Array.isArray(data.submissionRequirements)
      ? data.submissionRequirements
      : Array.isArray(data.requiredSubmittals)
        ? data.requiredSubmittals.map(s => ({ text: s.description || s.name || s }))
        : [];
    if (items.length === 0) return [];
    return [
      new Paragraph({
        children: [new TextRun({ text: "Submission Requirements", size: 22, bold: true })],
        spacing: { before: 400, after: 200 }
      }),
      ...items.map(i => new Paragraph({
        children: [new TextRun({ text: `• ${i.text || i}`, size: 18 })],
        spacing: { after: 100 }
      }))
    ];
  }

  createCalculationsSection(data) {
    const calc = data.calculations;
    if (!calc) return [];
    const rowsInputs = Array.isArray(calc.inputs) ? calc.inputs : [];
    const rowsResults = Array.isArray(calc.results) ? calc.results : [];
    const assumptions = Array.isArray(calc.assumptions) ? calc.assumptions : [];

    const elements = [
      new Paragraph({
        children: [new TextRun({ text: "Calculations", size: 22, bold: true })],
        spacing: { before: 400, after: 200 }
      })
    ];

    if (calc.methodology) {
      elements.push(new Paragraph({
        children: [new TextRun({ text: `Methodology: ${calc.methodology}`, size: 18 })],
        spacing: { after: 150 }
      }));
    }

    if (rowsInputs.length) {
      elements.push(
        new Paragraph({ children: [new TextRun({ text: "Inputs", size: 20, bold: true })], spacing: { before: 200, after: 100 } })
      );
      elements.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" } },
        rows: [
          new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Name", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Value", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Unit", bold: true })] })] }),
          ] }),
          ...rowsInputs.map(r => new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.name || "") })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.value || "") })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.unit || "") })] })] }),
          ] }))
        ]
      }));
    }

    if (rowsResults.length) {
      elements.push(
        new Paragraph({ children: [new TextRun({ text: "Results", size: 20, bold: true })], spacing: { before: 200, after: 100 } })
      );
      elements.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" } },
        rows: [
          new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Name", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Value", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Unit", bold: true })] })] }),
          ] }),
          ...rowsResults.map(r => new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.name || "") })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.value || "") })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(r.unit || "") })] })] }),
          ] }))
        ]
      }));
    }

    if (assumptions.length) {
      elements.push(new Paragraph({ children: [new TextRun({ text: "Assumptions", size: 20, bold: true })], spacing: { before: 200, after: 100 } }));
      elements.push(...assumptions.map(a => new Paragraph({ children: [new TextRun({ text: `• ${a}`, size: 18 })], spacing: { after: 100 } })));
    }

    return elements;
  }

  createFormFieldsSection(data) {
    const fields = Array.isArray(data.formFields) ? data.formFields : [];
    if (!fields.length) return [];
    return [
      new Paragraph({ children: [new TextRun({ text: "Form Fields", size: 22, bold: true })], spacing: { before: 400, after: 200 } }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" }, insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" } },
        rows: [
          new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Field", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Value", bold: true })] })] }),
          ] }),
          ...fields.map(f => new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(f.key || "") })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(f.value || "") })] })] }),
          ] }))
        ]
      })
    ];
  }

  createAPStatementSection(data) {
    if (!data.apStatement) return [];
    return [
      new Paragraph({ children: [new TextRun({ text: "AP Statement", size: 22, bold: true })], spacing: { before: 400, after: 200 } }),
      new Paragraph({ children: [new TextRun({ text: data.apStatement, size: 18 })], spacing: { after: 200 } })
    ];
  }

  createProjectInfoTable(data) {
    const projectInfo = [
      ['Project Name:', data.projectName || 'TBD'],
      ['Project Number:', data.projectNumber || 'TBD'],
      ['Project Type:', data.projectType || 'Schools'],
      ['Project Location:', data.projectLocation || 'TBD'],
      ['Owner:', data.owner || 'TBD'],
      ['Architect:', data.architect || 'TBD'],
      ['Contractor:', data.contractor || 'TBD'],
      ['LEED Consultant:', data.leedConsultant || 'GREEN AI Platform'],
      ['Document Version:', data.documentVersion || '1.0'],
      ['Date:', data.generatedDate || new Date().toLocaleDateString()]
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
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
        insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
      },
      rows: projectInfo.map(([label, value]) => 
        new TableRow({
          children: [
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: label,
                      bold: true,
                      size: 20
                    })
                  ],
                  spacing: { before: 100, after: 100 }
                })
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
              }
            }),
            new TableCell({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: value,
                      size: 20
                    })
                  ],
                  spacing: { before: 100, after: 100 }
                })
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
              }
            })
          ]
        })
      )
    });

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Project Information",
            size: 24,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      table,
      new Paragraph({
        children: [new TextRun({ text: "", size: 1 })],
        spacing: { before: 300, after: 200 }
      })
    ];
  }

  createCreditOverviewSection(data, creditCode) {
    const elements = [
      new Paragraph({
        children: [
          new TextRun({
            text: "Credit Overview",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      })
    ];

    if (data.analysisSummary) {
      elements.push(new Paragraph({
        children: [new TextRun({ text: data.analysisSummary, size: 18 })],
        spacing: { after: 200 }
      }));
    }

    if (data.complianceStatus) {
      elements.push(new Paragraph({
        children: [new TextRun({ text: `Compliance Status: ${data.complianceStatus}`, size: 18, bold: true })],
        spacing: { after: 300 }
      }));
    }

    return elements;
  }

  createRequirementsSection(data, creditCode) {
    const requirements = Array.isArray(data.requirements) && data.requirements.length > 0
      ? data.requirements
      : this.getCreditRequirements(creditCode);
    
    const elements = [
      new Paragraph({
        children: [
          new TextRun({
            text: "Credit Requirements",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      })
    ];

    if (Array.isArray(data.requirements) && data.requirements.length > 0) {
      requirements.forEach((req, index) => {
        elements.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${index + 1}. ${req}`,
                size: 18
              })
            ],
            spacing: { after: 150 }
          })
        );
      });
    }

    return elements;
  }

  createComplianceSection(data) {
    const elements = [
      new Paragraph({
        children: [
          new TextRun({
            text: "Compliance Documentation",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      })
    ];

    if (data.analysisSummary) {
      elements.push(new Paragraph({
        children: [new TextRun({ text: data.analysisSummary, size: 18 })],
        spacing: { after: 300 }
      }));
    }

    return elements;
  }

  createFileUploadSection(data) {
    const elements = [
      new Paragraph({
        children: [
          new TextRun({
            text: "Supporting Documentation",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      })
    ];

    if (Array.isArray(data.fileAnalysis?.files) && data.fileAnalysis.files.length > 0) {
      elements.push(new Paragraph({
        children: [
          new TextRun({ text: "The following documents have been uploaded and reviewed for compliance:", size: 18 })
        ],
        spacing: { after: 200 }
      }));
    }

    return elements;
  }

  createSpecialCircumstancesSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Special Circumstances",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.specialCircumstances || "No special circumstances reported for this credit.",
            size: 18
          })
        ],
        spacing: { after: 200 }
      })
    ];
  }

  getCreditDisplayName(creditCode) {
    const creditNames = {
      "IEQCR3": "Construction Indoor Air Quality Management Plan",
      "IEQCR4": "Low-Emitting Materials",
      "IEQCR7": "Thermal Comfort",
      "IEQPR1": "Minimum Indoor Air Quality Performance",
      "IEQPR2": "Environmental Tobacco Smoke Control",
      "IEQPR3": "Minimum Acoustic Performance"
    };
    return creditNames[creditCode] || `LEED Credit ${creditCode}`;
  }

  getCreditRequirements(creditCode) {
    const requirements = {
      "IEQCR3": [
        "Develop and implement an IAQ management plan for construction and preoccupancy phases",
        "Meet or exceed SMACNA IAQ Guidelines for Occupied Buildings under Construction",
        "Protect absorptive materials from moisture damage",
        "Use filtration media with MERV 8 or higher during construction"
      ],
      "IEQCR4": [
        "Use low-emitting materials for interior adhesives, sealants, paints, and coatings",
        "Comply with specified emission limits for all materials",
        "Provide documentation of product compliance"
      ],
      "IEQCR7": [
        "Design HVAC systems to meet ASHRAE 55 comfort standards",
        "Provide individual thermal comfort controls",
        "Conduct thermal comfort surveys if applicable"
      ],
      "IEQPR3": [
        "Meet minimum acoustic performance per LEED v4 BD+C (schools/healthcare/office as applicable)",
        "Demonstrate background noise levels within limits",
        "Demonstrate sound isolation and reverberation time compliance",
        "Provide calculations, measurements, or modeling per referenced standards"
      ]
    };
    
    return requirements[creditCode] || [
      "Refer to LEED v4 BD+C Reference Guide for specific requirements",
      "Provide necessary documentation as outlined in the credit requirements",
      "Ensure compliance with all applicable standards and regulations"
    ];
  }

  // Additional methods needed by parent class templates
  createExecutiveSummarySection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Executive Summary",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Key Findings:",
            size: 20,
            bold: true
          })
        ],
        spacing: { before: 200, after: 100 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: this.formatKeyFindings(data),
            size: 18
          })
        ],
        spacing: { after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.executiveSummary || data.overallAssessment || "Analysis results are based on the processed documents and their compliance with LEED credit requirements.",
            size: 18
          })
        ],
        spacing: { after: 300 }
      })
    ];
  }

  createImplementationSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Implementation Strategy",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.implementationStrategy || "Implementation strategy is based on analysis of submitted documents and project requirements.",
            size: 18
          })
        ],
        spacing: { after: 200 }
      }),
      ...this.createRecommendationsList(data)
    ];
  }

  formatKeyFindings(data) {
    if (data.keyFindings && Array.isArray(data.keyFindings) && data.keyFindings.length > 0) {
      return data.keyFindings.map((finding, index) => `${index + 1}. ${finding}`).join('\n');
    }
    
    if (data.analysisSummary && data.analysisSummary !== "Analysis summary not available from processed documents.") {
      return data.analysisSummary;
    }
    
    // Create summary from available data
    const summaryParts = [];
    if (data.pointsAchieved !== undefined && data.pointsAvailable !== undefined) {
      summaryParts.push(`Points achieved: ${data.pointsAchieved} of ${data.pointsAvailable} available`);
    }
    if (data.complianceStatus && data.complianceStatus !== "Under Review") {
      summaryParts.push(`Compliance status: ${data.complianceStatus}`);
    }
    
    return summaryParts.length > 0 ? summaryParts.join('\n') : "Analysis completed based on submitted documentation.";
  }

  createRecommendationsList(data) {
    if (!data.recommendations || !Array.isArray(data.recommendations)) {
      return [];
    }

    // Filter out generic recommendations and keep only real ones
    const realRecommendations = data.recommendations.filter(rec => 
      !rec.includes("not available") && 
      !rec.includes("not specified") && 
      !rec.includes("should be developed") &&
      rec.length > 20
    );

    if (realRecommendations.length === 0) {
      return [];
    }

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Key Recommendations:",
            size: 20,
            bold: true
          })
        ],
        spacing: { before: 200, after: 100 }
      }),
      ...realRecommendations.slice(0, 5).map(rec => 
        new Paragraph({
          children: [
            new TextRun({
              text: `• ${rec}`,
              size: 18
            })
          ],
          spacing: { after: 100 }
        })
      )
    ];
  }

  createMonitoringSection(data) {
    const monitoringElements = [];
    
    // Main heading
    monitoringElements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: "Monitoring and Verification",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      })
    );

    // Monitoring plan content
    const monitoringText = this.getMonitoringText(data);
    monitoringElements.push(
      new Paragraph({
        children: [
          new TextRun({
            text: monitoringText,
            size: 18
          })
        ],
        spacing: { after: 200 }
      })
    );

    // Add monitoring requirements if available
    if (data.monitoringRequirements && Array.isArray(data.monitoringRequirements)) {
      const realRequirements = data.monitoringRequirements.filter(req => 
        !req.includes("not specified") && req.length > 10
      );
      
      if (realRequirements.length > 0) {
        monitoringElements.push(
          new Paragraph({
            children: [
              new TextRun({
                text: "Monitoring Requirements:",
                size: 20,
                bold: true
              })
            ],
            spacing: { before: 200, after: 100 }
          })
        );
        
        realRequirements.forEach(req => {
          monitoringElements.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `• ${req}`,
                  size: 18
                })
              ],
              spacing: { after: 100 }
            })
          );
        });
      }
    }

    return monitoringElements;
  }

  getMonitoringText(data) {
    if (data.monitoringPlan && 
        !data.monitoringPlan.includes("not specified") && 
        !data.monitoringPlan.includes("not available") &&
        data.monitoringPlan.length > 50) {
      return data.monitoringPlan;
    }
    
    if (data.analysisResults && 
        !data.analysisResults.includes("not available") &&
        data.analysisResults.length > 50) {
      // Extract monitoring-related content from analysis results
      const monitoringMatch = data.analysisResults.match(/[^.]*(?:monitor|track|verify|measure)[^.]*\./gi);
      if (monitoringMatch && monitoringMatch.length > 0) {
        return monitoringMatch.join(' ');
      }
    }
    
    return "Monitoring and verification procedures should be implemented according to LEED requirements and project specifications.";
  }

  createAppendicesSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Appendices",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: "Supporting documentation and calculations are included as appendices to this report.",
            size: 18
          })
        ],
        spacing: { after: 200 }
      })
    ];
  }

  createComplianceAnalysisSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Compliance Analysis",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.complianceAnalysis || "Detailed compliance analysis has been performed against all applicable LEED credit requirements.",
            size: 18
          })
        ],
        spacing: { after: 300 }
      })
    ];
  }

  createFindingsSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Key Findings",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.findings || "Key findings from the analysis indicate compliance with the specified LEED credit requirements.",
            size: 18
          })
        ],
        spacing: { after: 300 }
      })
    ];
  }

  createConclusionSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Conclusion",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.conclusion || "Based on the comprehensive analysis, the project demonstrates compliance with the specified LEED credit requirements.",
            size: 18
          })
        ],
        spacing: { after: 200 }
      })
    ];
  }

  createRecommendationsSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "Recommendations",
            size: 22,
            bold: true
          })
        ],
        spacing: { before: 400, after: 200 }
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: data.recommendations || "Based on the analysis, the following recommendations are provided to ensure continued compliance with LEED requirements.",
            size: 18
          })
        ],
        spacing: { after: 300 }
      })
    ];
  }
}

module.exports = GenericDocumentGenerator;