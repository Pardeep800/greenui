const handlebars = require("handlebars");
const fs = require("fs").promises;
const path = require("path");
const crypto = require("crypto");
const Logger = require("@leed-ai/logger");
const Template = require("../models/Template");

const logger = new Logger("notification-service");

class TemplateService {
  constructor() {
    this.compiledTemplates = new Map();
    this.templateCache = new Map();
    this.registerHelpers();
  }

  /**
   * Register handlebars helpers used across email templates.
   * Helpers:
   * - formatDate(date, format): Format date to short or full string
   * - uppercase(str): Uppercase string
   * - eq/ne/gt/lt: Comparison helpers
   * - currency(amount, currency?): Format currency value
   * - fileName(item): Extract a clean filename from URL or { filename|path|url|href }
   * - host(item): Extract hostname from URL or object
   * - urlOf(item): Resolve usable URL from string or object
   */
  registerHelpers() {
    handlebars.registerHelper("formatDate", (date, format) => {
      if (!date) return "";
      const d = new Date(date);
      if (format === "short") {
        return d.toLocaleDateString();
      }
      return d.toLocaleDateString() + " " + d.toLocaleTimeString();
    });

    handlebars.registerHelper("uppercase", (str) => {
      return str ? str.toString().toUpperCase() : "";
    });

    handlebars.registerHelper("eq", (a, b) => a === b);
    handlebars.registerHelper("ne", (a, b) => a !== b);
    handlebars.registerHelper("gt", (a, b) => a > b);
    handlebars.registerHelper("lt", (a, b) => a < b);

    handlebars.registerHelper("currency", (amount, currency = "USD") => {
      if (!amount) return "$0.00";
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currency,
      }).format(amount);
    });

    // Extract a human-friendly file name from a URL or attachment-like object
    // Usage: {{fileName item}}
    handlebars.registerHelper("fileName", (item) => {
      try {
        if (!item) return "";
        if (typeof item === "object" && item.filename) {
          return item.filename;
        }
        const urlString =
          typeof item === "string"
            ? item
            : item.path || item.url || item.href || "";
        if (!urlString) return "document";
        const url = new URL(urlString);
        let name = decodeURIComponent(url.pathname.split("/").pop() || "");
        name = name.split("?")[0];
        return name || "document";
      } catch (_e) {
        try {
          if (typeof item === "string") {
            return decodeURIComponent(item.split("/").pop() || "document");
          }
        } catch (_e2) {
          // no-op
        }
        return "document";
      }
    });

    // Extract host/domain from a URL or attachment-like object
    // Usage: {{host item}}
    handlebars.registerHelper("host", (item) => {
      try {
        const urlString =
          typeof item === "string"
            ? item
            : item.path || item.url || item.href || "";
        if (!urlString) return "";
        const url = new URL(urlString);
        return (url.host || "").replace(/^www\./, "");
      } catch (_e) {
        return "";
      }
    });

    // Get a usable URL from a URL string or attachment-like object
    // Usage: {{urlOf item}}
    handlebars.registerHelper("urlOf", (item) => {
      if (!item) return "#";
      if (typeof item === "string") return item;
      return item.path || item.url || item.href || "#";
    });

    try {
      logger.info("Handlebars helpers registered: formatDate, uppercase, eq/ne/gt/lt, currency, fileName, host, urlOf");
    } catch (_e) {
      // Avoid throwing in helper registration logging
    }
  }

  async loadTemplate(templateName) {
    try {
      const dbTemplate = await Template.findOne({
        name: templateName,
        isActive: true,
      });

      if (dbTemplate) {
        try { logger.info(`Template '${templateName}' loaded from database (active)`); } catch(_e) {}
        return {
          subject: dbTemplate.subject,
          html: dbTemplate.htmlContent,
          text: dbTemplate.textContent,
        };
      }

      const templateDir = path.join(__dirname, "../templates");
      const htmlPath = path.join(templateDir, `${templateName}.html`);
      const textPath = path.join(templateDir, `${templateName}.txt`);
      const subjectPath = path.join(templateDir, `${templateName}.subject`);

      const [html, text, subject] = await Promise.allSettled([
        fs.readFile(htmlPath, "utf8"),
        fs.readFile(textPath, "utf8").catch(() => ""),
        fs.readFile(subjectPath, "utf8").catch(() => templateName),
      ]);

      if (html.status === "rejected") {
        throw new Error(`Template ${templateName} not found`);
      }

      try { logger.info(`Template '${templateName}' loaded from filesystem`); } catch(_e) {}
      return {
        subject:
          subject.status === "fulfilled" ? subject.value.trim() : templateName,
        html: html.value,
        text: text.status === "fulfilled" ? text.value : "",
      };
    } catch (error) {
      logger.error(`Failed to load template ${templateName}:`, error);
      throw error;
    }
  }

  async renderTemplate(templateName, data = {}) {
    try {
      const template = await this.loadTemplate(templateName);
      const dataKey = JSON.stringify(data);
      const hash = crypto
        .createHash("md5")
        .update(`${template.subject}::${template.html}::${template.text || ""}`)
        .digest("hex")
        .slice(0, 12);
      const cacheKey = `${templateName}_${hash}_${dataKey}`;
      if (this.templateCache.has(cacheKey)) {
        return this.templateCache.get(cacheKey);
      }

      const subjectTemplate = handlebars.compile(template.subject, { noEscape: true });
      const htmlTemplate = handlebars.compile(template.html);
      const textTemplate = template.text
        ? handlebars.compile(template.text, { noEscape: true })
        : null;

      const rendered = {
        subject: subjectTemplate(data),
        html: htmlTemplate(data),
        text: textTemplate ? textTemplate(data) : "",
      };

      this.templateCache.set(cacheKey, rendered);
      setTimeout(() => {
        this.templateCache.delete(cacheKey);
      }, 5 * 60 * 1000);

      return rendered;
    } catch (error) {
      logger.error(`Failed to render template ${templateName}:`, error);
      throw error;
    }
  }

  async createTemplate(templateData) {
    try {
      const template = new Template(templateData);
      await template.save();
      logger.info(`Template created: ${template.name}`);
      return template;
    } catch (error) {
      logger.error("Failed to create template:", error);
      throw error;
    }
  }

  async updateTemplate(templateName, updateData) {
    try {
      const template = await Template.findOneAndUpdate(
        { name: templateName },
        { ...updateData, version: { $inc: 1 } },
        { new: true }
      );

      if (!template) {
        throw new Error("Template not found");
      }

      this.templateCache.clear();

      logger.info(`Template updated: ${templateName}`);
      return template;
    } catch (error) {
      logger.error(`Failed to update template ${templateName}:`, error);
      throw error;
    }
  }

  async getTemplates(category = null) {
    try {
      const filter = { isActive: true };
      if (category) filter.category = category;

      return await Template.find(filter).sort({ category: 1, name: 1 });
    } catch (error) {
      logger.error("Failed to get templates:", error);
      throw error;
    }
  }

  clearCache() {
    this.templateCache.clear();
    this.compiledTemplates.clear();
  }
}

module.exports = new TemplateService();
