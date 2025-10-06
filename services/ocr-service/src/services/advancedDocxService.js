const fs = require("fs");
const path = require("path");
const { Packer } = require("docx");
const Logger = require("@leed-ai/logger");
const DocumentGeneratorRegistry = require("../templates/DocumentGeneratorRegistry");

const logger = new Logger("advanced-docx-service");

class AdvancedDocxService {
  constructor() {
    this.templatesPath = path.join(__dirname, "../templates");
    this.docxTemplatesPath = path.join(this.templatesPath, "docx");
    this.ensureTemplateDirectories();

    // Initialize the document generator registry
    this.generatorRegistry = new DocumentGeneratorRegistry(this.templatesPath);
  }

  ensureTemplateDirectories() {
    if (!fs.existsSync(this.docxTemplatesPath)) {
      fs.mkdirSync(this.docxTemplatesPath, { recursive: true });
    }
  }

  async generateDocumentFromCredit(
    creditCode,
    templateData,
    templateName = "management-plan"
  ) {
    try {
      logger.info(
        `Generating DOCX document for credit: ${creditCode}, template: ${templateName}`
      );

      const document = await this.generatorRegistry.generateDocument(
        creditCode,
        templateData,
        templateName
      );
      const buffer = await Packer.toBuffer(document);

      // Create unique filename with timestamp to prevent conflicts
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `${creditCode}_${templateName}_${timestamp}.docx`;
      const displayName = this.getDocumentDisplayName(templateName, creditCode);

      logger.info(`DOCX document generated successfully: ${filename}`);

      return {
        name: displayName,
        filename,
        buffer,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: buffer.length,
        templateName,
        creditCode,
        uniqueId: `${creditCode}_${templateName}`, // Additional unique identifier
      };
    } catch (error) {
      logger.error(
        `Failed to generate DOCX document for ${creditCode}:`,
        error
      );
      throw error;
    }
  }

  async createDocumentFromTemplate(creditCode, data, templateName) {
    return await this.generatorRegistry.generateDocument(
      creditCode,
      data,
      templateName
    );
  }

  // Legacy methods for backward compatibility
  async createCreditFormDocument(data) {
    const creditCode = data.creditCode || "IEQCR3";
    return await this.generatorRegistry.generateDocument(
      creditCode,
      data,
      "credit-form"
    );
  }

  createManagementPlanDocument(data) {
    const creditCode = data.creditCode || "IEQCR3";
    return this.generatorRegistry.generateDocument(
      creditCode,
      data,
      "management-plan"
    );
  }

  createComplianceReportDocument(data) {
    const creditCode = data.creditCode || "IEQCR3";
    return this.generatorRegistry.generateDocument(
      creditCode,
      data,
      "compliance-report"
    );
  }

  createConstructionPlanDocument(data) {
    const creditCode = data.creditCode || "IEQCR3";
    return this.generatorRegistry.generateDocument(
      creditCode,
      data,
      "construction-plan"
    );
  }

  createMonitoringPlanDocument(data) {
    const creditCode = data.creditCode || "IEQCR3";
    return this.generatorRegistry.generateDocument(
      creditCode,
      data,
      "monitoring-plan"
    );
  }

  createGenericDocument(data, templateName) {
    const creditCode = data.creditCode || "GENERIC";
    return this.generatorRegistry.generateDocument(
      creditCode,
      data,
      templateName
    );
  }

  // Utility methods
  getCategoryFromCreditCode(creditCode) {
    if (creditCode.startsWith("IEQ")) return "IEQ";
    if (creditCode.startsWith("WE")) return "WE";
    if (creditCode.startsWith("EA")) return "EA";
    if (creditCode.startsWith("MR")) return "MR";
    if (creditCode.startsWith("SS")) return "SS";
    if (creditCode.startsWith("IN")) return "IN";
    if (creditCode.startsWith("RP")) return "RP";
    return "GENERAL";
  }

  getDocumentDisplayName(templateName, creditCode = "") {
    const displayNames = {
      "management-plan": `${creditCode} Management Plan`,
      "credit-form": `${creditCode} Credit Form`,
      "compliance-report": `${creditCode} Compliance Report`,
      "construction-plan": `${creditCode} Construction Plan`,
      "monitoring-plan": `${creditCode} Monitoring Plan`,
      "installation-plan": `${creditCode} Installation Plan`,
    };

    return (
      displayNames[templateName] ||
      `${creditCode} ${templateName.replace(/[-_]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}`
    );
  }

  getAvailableTemplatesForCredit(creditCode) {
    return this.generatorRegistry.getAvailableTemplatesForCredit(creditCode);
  }

  // Registry methods
  getAvailableCreditCodes() {
    return this.generatorRegistry.getAvailableCreditCodes();
  }

  hasGeneratorForCredit(creditCode) {
    return this.generatorRegistry.hasGenerator(creditCode);
  }
}

module.exports = AdvancedDocxService;
