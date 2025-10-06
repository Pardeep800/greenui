const {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  UnderlineType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  ImageRun
} = require('docx');
const fs = require('fs');
const path = require('path');

/**
 * Base class for LEED document generation
 * Provides common functionality for all document types
 */
class BaseDocumentGenerator {
  constructor() {
    this.templatesPath = path.join(__dirname, '../../');
  }

  /**
   * Create basic document structure
   */
  createDocument(sections, properties) {
    return new Document({
      properties: {
        creator: "GREEN AI Platform",
        ...properties
      },
      sections: [{
        properties: {
          page: {
            margin: {
              top: 720,    // 0.5 inch
              right: 576,  // 0.4 inch - reduced for more content width
              bottom: 720, // 0.5 inch
              left: 576,   // 0.4 inch - reduced for more content width
            },
            size: {
              orientation: "portrait",
            },
          },
        },
        children: sections.flat()
      }]
    });
  }

  /**
   * Create title section
   */
  createTitleSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: data.title || "LEED CREDIT DOCUMENTATION",
            bold: true,
            size: 32,
          }),
        ],
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 }
      })
    ];
  }

  /**
   * Create project information section
   */
  createProjectInfoSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "PROJECT INFORMATION",
            bold: true,
            size: 28,
          }),
        ],
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 }
      }),
      this.createInfoRow("Project Name:", data.projectName || "TBD"),
      this.createInfoRow("Project Number:", data.projectNumber || "N/A"),
      this.createInfoRow("Project Type:", data.projectType || "Building"),
      this.createInfoRow("Project Location:", data.projectLocation || "N/A"),
      this.createInfoRow("Owner:", data.owner || "TBD"),
      this.createInfoRow("Contractor:", data.contractor || "TBD"),
      this.createInfoRow("LEED Consultant:", data.leedConsultant || "GREEN AI Platform"),
      new Paragraph({ text: "", spacing: { after: 200 } }),
      this.createInfoRow("Document Date:", data.generatedDate || new Date().toLocaleDateString()),
      this.createInfoRow("Document Version:", data.documentVersion || "1.0")
    ];
  }

  /**
   * Create credit overview section
   */
  createCreditOverviewSection(data) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "CREDIT OVERVIEW",
            bold: true,
            size: 28,
          }),
        ],
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 }
      }),
      this.createInfoRow("Credit Code:", data.creditCode || ""),
      this.createInfoRow("Credit Name:", data.creditName || ""),
      this.createInfoRow("Credit Type:", data.creditType || "Credit"),
      this.createInfoRow("Points Available:", (data.pointsAvailable || 1).toString()),
      this.createInfoRow("Points Achieved:", (data.pointsAchieved || 0).toString()),
      this.createInfoRow("Compliance Status:", data.complianceStatus || "Under Review")
    ];
  }

  /**
   * Create analysis section
   */
  createAnalysisSection(data) {
    if (!data.analysisResults) return [];

    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "ANALYSIS RESULTS",
            bold: true,
            size: 28,
          }),
        ],
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 }
      }),
      ...(data.analysisResults.summary ? [
        new Paragraph({
          children: [
            new TextRun({
              text: "Summary:",
              bold: true,
              size: 16,
            }),
          ],
          spacing: { before: 200, after: 100 },
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: data.analysisResults.summary,
              size: 14,
            }),
          ],
          spacing: { after: 300 },
        })
      ] : []),
      ...(data.analysisResults.keyFindings && Array.isArray(data.analysisResults.keyFindings) ? [
        new Paragraph({
          children: [
            new TextRun({
              text: "Key Findings:",
              bold: true,
              size: 16,
            }),
          ],
          spacing: { before: 200, after: 200 },
        }),
        ...data.analysisResults.keyFindings.map((finding, index) => 
          new Paragraph({
            children: [
              new TextRun({
                text: `${index + 1}. ${finding}`,
                size: 14,
              }),
            ],
            spacing: { after: 150 },
          })
        )
      ] : [])
    ];
  }

  /**
   * Create recommendations section
   */
  createRecommendationsSection(data) {
    const recommendations = data.recommendations || data.analysisResults?.recommendations || [];
    
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: "RECOMMENDATIONS",
            bold: true,
            size: 28,
          }),
        ],
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 }
      }),
      ...(recommendations.length > 0 ? 
        recommendations.map(rec => 
          new Paragraph({
            children: [
              new TextRun({
                text: `• ${rec}`,
              }),
            ],
            spacing: { after: 150 },
            indent: { left: 360 }
          })
        ) : [
          new Paragraph({
            children: [
              new TextRun({
                text: "No specific recommendations at this time.",
              }),
            ],
            spacing: { after: 200 }
          })
        ])
    ];
  }

  /**
   * Create info row helper
   */
  createInfoRow(label, value) {
    return new Paragraph({
      children: [
        new TextRun({
          text: label,
          bold: true,
        }),
        new TextRun({
          text: `\t${value}`,
        }),
      ],
      spacing: { after: 100 }
    });
  }

  /**
   * Load image helper
   */
  async loadImage(imagePath) {
    const fullPath = path.join(this.templatesPath, imagePath);
    if (fs.existsSync(fullPath)) {
      return fs.readFileSync(fullPath);
    }
    throw new Error(`Image not found: ${fullPath}`);
  }

  /**
   * Create table with borders
   */
  createBorderedTable(rows, options = {}) {
    const defaultOptions = {
      width: { size: 100, type: WidthType.PERCENTAGE },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        bottom: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        left: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        right: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
        insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
      }
    };
    
    return new Table({
      ...defaultOptions,
      ...options,
      rows: rows
    });
  }

  /**
   * Create table cell with shading
   */
  createShadedCell(content, isHeader = false, width = null) {
    const cellOptions = {
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text: content,
              bold: isHeader,
              size: isHeader ? 16 : 14
            })
          ],
          alignment: isHeader ? AlignmentType.CENTER : AlignmentType.LEFT,
        })
      ],
      shading: {
        type: ShadingType.SOLID,
        color: isHeader ? "E0E0E0" : "F8F8F8"
      },
      margins: {
        top: 100,
        bottom: 100,
        left: 150,
        right: 150,
      }
    };

    if (width) {
      cellOptions.width = width;
    }

    return new TableCell(cellOptions);
  }
}

module.exports = BaseDocumentGenerator;
