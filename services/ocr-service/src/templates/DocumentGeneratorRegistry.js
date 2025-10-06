const path = require("path");
const fs = require("fs");

/**
 * Document Generator Registry
 * Manages all credit-specific document generators
 */
class DocumentGeneratorRegistry {
  constructor(templatesPath) {
    this.templatesPath = templatesPath;
    this.generators = new Map();
    this.loadGenerators();
  }

  /**
   * Load all available document generators
   */
  loadGenerators() {
    // Manually register known generators for now
    // Later this can be automated to scan directories
    this.registerGenerator("IEQCR3", () => {
      const IEQCR3Generator = require("./IEQ/IEQCR3/docx/IEQCR3DocumentGenerator");
      return new IEQCR3Generator();
    });

    // Register other IEQ credit generators
    this.registerGenerator("IEQCR4", () => {
      // For now, use a generic generator for IEQCR4 until specific one is created
      return this.getGenericGenerator("IEQCR4");
    });

    this.registerGenerator("IEQCR7", () => {
      return this.getGenericGenerator("IEQCR7");
    });

    this.registerGenerator("IEQPR1", () => {
      return this.getGenericGenerator("IEQPR1");
    });

    this.registerGenerator("IEQPR2", () => {
      return this.getGenericGenerator("IEQPR2");
    });

    // Add more generators as they are created
    // this.registerGenerator('WECR1', () => require('../WE/WECR1/docx/WECR1DocumentGenerator'));
    // etc...

    // Auto-discover any additional generators
    this.autoDiscoverGenerators();
  }

  /**
   * Register a document generator for a credit code
   */
  registerGenerator(creditCode, generatorFactory) {
    this.generators.set(creditCode, generatorFactory);
  }

  /**
   * Get document generator for a specific credit code
   */
  getGenerator(creditCode) {
    const generatorFactory = this.generators.get(creditCode);
    if (!generatorFactory) {
      // Fallback to generic generator
      return this.getGenericGenerator(creditCode);
    }

    try {
      return generatorFactory();
    } catch (error) {
      console.warn(
        `Failed to load generator for ${creditCode}:`,
        error.message
      );
      return this.getGenericGenerator(creditCode);
    }
  }

  /**
   * Get generic document generator for unknown credits
   */
  getGenericGenerator(creditCode) {
    const GenericDocumentGenerator = require("./common/docx/GenericDocumentGenerator");
    return new GenericDocumentGenerator(creditCode);
  }

  /**
   * Check if a generator exists for a credit code
   */
  hasGenerator(creditCode) {
    return this.generators.has(creditCode);
  }

  /**
   * Get all available credit codes
   */
  getAvailableCreditCodes() {
    return Array.from(this.generators.keys());
  }

  /**
   * Get available templates for a credit code
   */
  getAvailableTemplatesForCredit(creditCode) {
    const generator = this.getGenerator(creditCode);

    // Default templates available for ALL credits
    const defaultTemplates = [
      "management-plan",
      "compliance-report",
      "credit-form",
    ];

    if (generator && typeof generator.getAvailableTemplates === "function") {
      const generatorTemplates = generator.getAvailableTemplates();
      // Merge with default templates, removing duplicates
      const allTemplates = [
        ...new Set([...defaultTemplates, ...generatorTemplates]),
      ];
      return allTemplates;
    }

    return defaultTemplates;
  }

  /**
   * Generate document using appropriate generator
   */
  async generateDocument(
    creditCode,
    templateData,
    templateName = "management-plan"
  ) {
    // For credit forms, always use the generic credit form generator
    if (templateName === "credit-form") {
      const GenericCreditFormGenerator = require("./common/docx/GenericCreditFormGenerator");
      const genericGenerator = new GenericCreditFormGenerator();
      return await genericGenerator.createCreditFormDocument(templateData);
    }

    const generator = this.getGenerator(creditCode);

    // Map template names to generator methods
    const methodMap = {
      "management-plan": "createManagementPlanDocument",
      "compliance-report": "createComplianceReportDocument",
      "construction-plan": "createConstructionPlanDocument",
      "monitoring-plan": "createMonitoringPlanDocument",
      "assessment-report": "createAssessmentReportDocument",
    };

    const methodName = methodMap[templateName];

    if (methodName && typeof generator[methodName] === "function") {
      return await generator[methodName](templateData);
    }

    // Fallback to generic document if specific method doesn't exist
    if (typeof generator.createGenericDocument === "function") {
      return await generator.createGenericDocument(templateData, templateName);
    }

    throw new Error(
      `Template '${templateName}' not supported for credit ${creditCode}`
    );
  }

  /**
   * Auto-discover generators in the templates directory
   */
  autoDiscoverGenerators() {
    try {
      const categoriesPath = this.templatesPath;
      const categories = fs
        .readdirSync(categoriesPath, { withFileTypes: true })
        .filter(
          (dirent) => dirent.isDirectory() && !dirent.name.startsWith(".")
        )
        .map((dirent) => dirent.name);

      for (const category of categories) {
        if (category === "common") continue;

        const categoryPath = path.join(categoriesPath, category);
        const credits = fs
          .readdirSync(categoryPath, { withFileTypes: true })
          .filter(
            (dirent) => dirent.isDirectory() && !dirent.name.startsWith(".")
          )
          .map((dirent) => dirent.name);

        for (const credit of credits) {
          const generatorPath = path.join(
            categoryPath,
            credit,
            "docx",
            `${credit}DocumentGenerator.js`
          );

          if (fs.existsSync(generatorPath)) {
            this.registerGenerator(credit, () => {
              const GeneratorClass = require(generatorPath);
              return new GeneratorClass();
            });
          }
        }
      }
    } catch (error) {
      console.warn("Failed to auto-discover generators:", error.message);
    }
  }
}

module.exports = DocumentGeneratorRegistry;
