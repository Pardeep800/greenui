const BaseDocumentGenerator = require("./BaseDocumentGenerator");
const {
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  ImageRun,
  AlignmentType,
  WidthType,
  BorderStyle,
  ShadingType,
} = require("docx");

/**
 * Base class for LEED official form generation
 * Handles common LEED form elements and styling
 */
class LEEDFormGenerator extends BaseDocumentGenerator {
  /**
   * Create official LEED form header with logo
   */
  createLEEDFormHeader(data, logoBuffer) {
    const headerElements = [];

    // Create header table with logo and title
    const headerTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [2000, 6000, 2000],
      margins: {
        top: 100,
        bottom: 100,
        left: 100,
        right: 100,
      },
      borders: {
        top: { style: BorderStyle.NONE, size: 0 },
        bottom: { style: BorderStyle.NONE, size: 0 },
        left: { style: BorderStyle.NONE, size: 0 },
        right: { style: BorderStyle.NONE, size: 0 },
        insideHorizontal: { style: BorderStyle.NONE, size: 0 },
        insideVertical: { style: BorderStyle.NONE, size: 0 },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: "2.5cm", type: WidthType.DXA },
              children: logoBuffer
                ? [
                    new Paragraph({
                      children: [
                        new ImageRun({
                          data: logoBuffer,
                          transformation: {
                            width: 80,
                            height: 80,
                          },
                        }),
                      ],
                      alignment: AlignmentType.LEFT,
                      spacing: { before: 100, after: 50 },
                    }),
                  ]
                : [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: "LEED",
                          bold: true,
                          size: 32,
                          font: "Calibri Light",
                          color: "1F4788",
                        }),
                      ],
                      alignment: AlignmentType.LEFT,
                      spacing: { before: 120, after: 120 },
                    }),
                  ],
              margins: {
                top: 100,
                bottom: 100,
                left: 100,
                right: 100,
              },
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
              },
            }),
            new TableCell({
              width: { size: 7000, type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: data.leedVersion || "LEED v4 BD+C: Schools",
                      bold: true,
                      size: 28,
                      font: "Calibri",
                      color: "1F4788",
                    }),
                  ],
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 120, after: 0 },
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: data.creditName || "Credit Name",
                      color: "C5504B",
                      bold: true,
                      size: 22,
                      font: "Calibri",
                    }),
                  ],
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 60 },
                }),
              ],
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
              },
            }),
            new TableCell({
              width: { size: 1500, type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: data.version || "Version: V01",
                      size: 16,
                    }),
                  ],
                  alignment: AlignmentType.RIGHT,
                }),
              ],
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
              },
            }),
          ],
        }),
      ],
    });

    headerElements.push(headerTable);

    // Add separator line
    headerElements.push(
      new Paragraph({
        children: [new TextRun({ text: "", size: 1 })],
        spacing: { before: 200, after: 200 },
        border: {
          bottom: {
            color: "CCCCCC",
            space: 1,
            style: BorderStyle.SINGLE,
            size: 6,
          },
        },
      })
    );

    return headerElements;
  }

  /**
   * Create checkbox requirement paragraph
   */
  createCheckboxRequirement(text, isChecked = true) {
    return new Paragraph({
      children: [
        new TextRun({
          text: isChecked ? "☑ " : "☐ ",
          size: 20,
          bold: true,
        }),
        new TextRun({
          text: text,
          size: 18,
        }),
      ],
      spacing: {
        before: 150,
        after: 150,
      },
      indent: {
        left: 200,
      },
    });
  }

  /**
   * Create file upload table
   */
  createFileUploadTable(files) {
    const rows = [
      // Header row
      new TableRow({
        children: [
          this.createShadedCell("File", true, {
            size: 4000,
            type: WidthType.DXA,
          }),
          this.createShadedCell("Size", true, {
            size: 1500,
            type: WidthType.DXA,
          }),
          this.createShadedCell("Uploaded on", true, {
            size: 2000,
            type: WidthType.DXA,
          }),
          this.createShadedCell("Uploaded by", true, {
            size: 2500,
            type: WidthType.DXA,
          }),
        ],
      }),
      // Data rows
      ...files.map(
        (file) =>
          new TableRow({
            children: [
              this.createShadedCell(file.fileName || "Document.pdf", false, {
                size: 4000,
                type: WidthType.DXA,
              }),
              this.createShadedCell(file.fileSize || "N/A", false, {
                size: 1500,
                type: WidthType.DXA,
              }),
              this.createShadedCell(
                file.uploadDate || new Date().toLocaleDateString(),
                false,
                { size: 2000, type: WidthType.DXA }
              ),
              this.createShadedCell(file.uploadedBy || "Project Team", false, {
                size: 2500,
                type: WidthType.DXA,
              }),
            ],
          })
      ),
    ];

    return this.createBorderedTable(rows);
  }

  /**
   * Create content box with border and shading
   */
  createContentBox(content) {
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      columnWidths: [10000], // Full width for single column in DXA units
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        bottom: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        left: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
        right: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 10000, type: WidthType.DXA },
              children: Array.isArray(content)
                ? content
                : [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: content || "",
                          size: 16,
                        }),
                      ],
                      spacing: { before: 200, after: 200 },
                    }),
                  ],
              margins: {
                top: 200,
                bottom: 200,
                left: 300,
                right: 300,
              },
              shading: {
                type: ShadingType.SOLID,
                color: "F8F8F8",
              },
            }),
          ],
        }),
      ],
    });
  }

  /**
   * Create occupancy date field
   */
  createOccupancyDateField(occupancyDate) {
    return new Table({
      width: { size: 50, type: WidthType.PERCENTAGE },
      columnWidths: [2500, 2500], // Fixed column widths in DXA units
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE },
        insideVertical: { style: BorderStyle.NONE },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 2500, type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: "Occupancy date:",
                      bold: true,
                      size: 16,
                    }),
                  ],
                }),
              ],
              borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
              },
            }),
            new TableCell({
              width: { size: 2500, type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: occupancyDate || "Not Specified",
                      size: 16,
                    }),
                  ],
                }),
              ],
              borders: {
                top: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
                bottom: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
                left: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
                right: { style: BorderStyle.SINGLE, size: 3, color: "000000" },
              },
              shading: {
                type: ShadingType.SOLID,
                color: "F8F8F8",
              },
            }),
          ],
        }),
      ],
    });
  }

  /**
   * Helper methods to extract data from ChatGPT response
   */
  getUploadedFiles(data) {
    if (data.analysisResults && data.analysisResults.uploadedFiles) {
      return data.analysisResults.uploadedFiles;
    }

    return [
      {
        fileName: "Document.pdf",
        fileSize: "N/A",
        uploadDate: new Date().toLocaleDateString(),
        uploadedBy: data.contractor || "Project Team",
      },
    ];
  }

  getPhotographFiles(data) {
    if (data.analysisResults && data.analysisResults.photographFiles) {
      return data.analysisResults.photographFiles;
    }

    return [
      {
        fileName: "Photos.pdf",
        fileSize: "N/A",
        uploadDate: new Date().toLocaleDateString(),
        uploadedBy: data.contractor || "Project Team",
      },
    ];
  }

  /**
   * Create a standardized table with consistent formatting
   */
  createStandardTable(options = {}) {
    const defaultOptions = {
      width: { size: 100, type: WidthType.PERCENTAGE },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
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
    };

    const tableOptions = { ...defaultOptions, ...options };
    return new Table(tableOptions);
  }

  /**
   * Create a standardized table cell with consistent formatting
   */
  createStandardCell(options = {}) {
    const defaultOptions = {
      margins: {
        top: 100,
        bottom: 100,
        left: 150,
        right: 150,
      },
    };

    return new TableCell({ ...defaultOptions, ...options });
  }

  /**
   * Create a standardized paragraph with full-width formatting
   */
  createStandardParagraph(options = {}) {
    const defaultOptions = {
      spacing: {
        before: 200,
        after: 200,
        lineRule: "auto",
        line: 240, // 1.2 line spacing
      },
      indent: {
        left: 0,
        right: 0,
        firstLine: 0,
      },
    };

    return new Paragraph({ ...defaultOptions, ...options });
  }

  /**
   * Create a section heading with consistent formatting
   */
  createSectionHeading(text, level = 1) {
    const headingSize = level === 1 ? 24 : level === 2 ? 20 : 18;
    const spacingBefore = level === 1 ? 400 : 300;
    const spacingAfter = level === 1 ? 200 : 150;

    return this.createStandardParagraph({
      children: [
        new TextRun({
          text: text,
          bold: true,
          size: headingSize,
        }),
      ],
      spacing: { before: spacingBefore, after: spacingAfter },
    });
  }
}

module.exports = LEEDFormGenerator;
