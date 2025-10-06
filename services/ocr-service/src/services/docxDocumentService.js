const fs = require("fs");
const path = require("path");
const handlebars = require("handlebars");
const Logger = require("@leed-ai/logger");

const logger = new Logger("docx-document-service");

class DocxDocumentService {
  constructor() {
    this.templatesPath = path.join(__dirname, "../templates");
    this.initializeHandlebars();
  }

  initializeHandlebars() {
    handlebars.registerHelper("eq", (a, b) => a === b);
    handlebars.registerHelper("gt", (a, b) => a > b);
    handlebars.registerHelper("lt", (a, b) => a < b);
    handlebars.registerHelper("add", (a, b) => a + b);
    handlebars.registerHelper("multiply", (a, b) => a * b);
    handlebars.registerHelper("percentage", (achieved, total) => {
      return total > 0 ? Math.round((achieved / total) * 100) : 0;
    });
    handlebars.registerHelper("formatDate", (date) => {
      return new Date(date).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    });
    handlebars.registerHelper("capitalize", (str) => {
      return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
    });
    handlebars.registerHelper("json", (context) => {
      return JSON.stringify(context, null, 2);
    });
  }

  async generateDocumentFromTemplate(templateName, data, creditCode) {
    try {
      logger.info(`Generating DOCX document from template: ${templateName} for credit: ${creditCode}`);

      const templatePath = this.getTemplatePath(templateName, creditCode);
      
      if (!fs.existsSync(templatePath)) {
        throw new Error(`Template not found: ${templatePath}`);
      }

      const templateContent = fs.readFileSync(templatePath, "utf8");
      const template = handlebars.compile(templateContent);
      const renderedContent = template(data);

      const docxBuffer = await this.convertToDocx(renderedContent, templateName, creditCode);
      const filename = `${creditCode}_${templateName}.docx`;
      
      logger.info(`DOCX document generated successfully: ${filename}`);

      return {
        name: `${creditCode} ${this.getDocumentDisplayName(templateName)}`,
        filename,
        buffer: docxBuffer,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: docxBuffer.length,
        templateName,
        content: renderedContent
      };
    } catch (error) {
      logger.error(`Failed to generate DOCX document from template ${templateName}:`, error);
      throw error;
    }
  }

  async convertToDocx(content, templateName, creditCode) {
    const xmlContent = this.convertTextToWordXml(content, templateName, creditCode);
    return await this.createDocxZip(xmlContent);
  }

  convertTextToWordXml(content, templateName, creditCode) {
    const lines = content.split('\n');
    let xmlParagraphs = '';

    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) {
        xmlParagraphs += '<w:p><w:pPr></w:pPr><w:r><w:t></w:t></w:r></w:p>';
        continue;
      }

      let isHeading = false;
      let isBold = false;
      let textContent = trimmedLine;

      if (trimmedLine.includes('IEQCR3') || trimmedLine.includes('Management Plan')) {
        isHeading = true;
      } else if (trimmedLine.endsWith(':') || trimmedLine.includes('Credit Code:') || 
                 trimmedLine.includes('Project:') || trimmedLine.includes('Status:')) {
        isBold = true;
      }

      const escapedText = textContent
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

      if (isHeading) {
        xmlParagraphs += `
          <w:p>
            <w:pPr>
              <w:pStyle w:val="Heading1"/>
              <w:spacing w:after="240"/>
            </w:pPr>
            <w:r>
              <w:rPr>
                <w:b/>
                <w:sz w:val="28"/>
              </w:rPr>
              <w:t>${escapedText}</w:t>
            </w:r>
          </w:p>`;
      } else if (isBold) {
        xmlParagraphs += `
          <w:p>
            <w:pPr>
              <w:spacing w:after="120"/>
            </w:pPr>
            <w:r>
              <w:rPr>
                <w:b/>
              </w:rPr>
              <w:t>${escapedText}</w:t>
            </w:r>
          </w:p>`;
      } else {
        xmlParagraphs += `
          <w:p>
            <w:pPr>
              <w:spacing w:after="120"/>
            </w:pPr>
            <w:r>
              <w:t>${escapedText}</w:t>
            </w:r>
          </w:p>`;
      }
    }

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${xmlParagraphs}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  }

  async createDocxZip(documentXml) {
    const JSZip = require('jszip');
    const zip = new JSZip();

    zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`);

    zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`);

    zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);

    zip.file("word/document.xml", documentXml);

    zip.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:eastAsia="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="160" w:line="259" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="240" w:after="240"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
</w:styles>`);

    zip.file("docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>GREEN AI Platform</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <SharedDoc>false</SharedDoc>
  <LinksUpToDate>false</LinksUpToDate>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>1.0.0</AppVersion>
</Properties>`);

    zip.file("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>LEED Credit Document</dc:title>
  <dc:creator>GREEN AI Platform</dc:creator>
  <cp:lastModifiedBy>GREEN AI Platform</cp:lastModifiedBy>
  <cp:revision>1</cp:revision>
  <dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:modified>
</cp:coreProperties>`);

    return await zip.generateAsync({ type: "nodebuffer" });
  }

  getTemplatePath(templateName, creditCode) {
    const category = this.getCategoryFromCreditCode(creditCode);
    const templatePath = path.join(this.templatesPath, category, creditCode, `${templateName}.hbs`);
    
    if (fs.existsSync(templatePath)) {
      return templatePath;
    }
    
    const fallbackPath = path.join(this.templatesPath, category, `${templateName}.hbs`);
    if (fs.existsSync(fallbackPath)) {
      return fallbackPath;
    }
    
    const defaultPath = path.join(this.templatesPath, `${templateName}.hbs`);
    return defaultPath;
  }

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

  getDocumentDisplayName(templateName) {
    const displayNames = {
      "management-plan": "Management Plan",
      "credit-form": "Credit Form",
      "compliance-report": "Compliance Report",
      "construction-plan": "Construction Plan",
      "monitoring-plan": "Monitoring Plan",
      "installation-plan": "Installation Plan"
    };
    return displayNames[templateName] || templateName.replace(/[-_]/g, " ").replace(/\b\w/g, l => l.toUpperCase());
  }

  async createTemplate(templateName, creditCode, content = null) {
    try {
      const category = this.getCategoryFromCreditCode(creditCode);
      const templateDir = path.join(this.templatesPath, category, creditCode);
      
      if (!fs.existsSync(templateDir)) {
        fs.mkdirSync(templateDir, { recursive: true });
      }

      const templatePath = path.join(templateDir, `${templateName}.docx`);
      
      if (content) {
        fs.writeFileSync(templatePath, content);
      } else {
        this.createBlankTemplate(templatePath, templateName, creditCode);
      }

      logger.info(`Template created: ${templatePath}`);
      return templatePath;
    } catch (error) {
      logger.error(`Failed to create template ${templateName} for ${creditCode}:`, error);
      throw error;
    }
  }

  createBlankTemplate(templatePath, templateName, creditCode) {
    const blankDocContent = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>${this.getDocumentDisplayName(templateName)} - ${creditCode}</title>
</head>
<body>
    <h1>${creditCode} - ${this.getDocumentDisplayName(templateName)}</h1>
    
    <h2>Project Information</h2>
    <p><strong>Project Name:</strong> {{projectName}}</p>
    <p><strong>Project Number:</strong> {{projectNumber}}</p>
    <p><strong>Project Type:</strong> {{projectType}}</p>
    <p><strong>Location:</strong> {{projectLocation}}</p>
    <p><strong>Date:</strong> {{generatedDate}}</p>
    
    <h2>Credit Information</h2>
    <p><strong>Credit Code:</strong> {{creditCode}}</p>
    <p><strong>Credit Name:</strong> {{creditName}}</p>
    <p><strong>Points Available:</strong> {{pointsAvailable}}</p>
    <p><strong>Points Achieved:</strong> {{pointsAchieved}}</p>
    
    <h2>Analysis Results</h2>
    {{#if analysisResults}}
    <p>{{analysisResults}}</p>
    {{/if}}
    
    <h2>Requirements</h2>
    {{#each requirements}}
    <p>• {{this}}</p>
    {{/each}}
    
    <h2>Compliance Status</h2>
    <p><strong>Status:</strong> {{complianceStatus}}</p>
    
    {{#if recommendations}}
    <h2>Recommendations</h2>
    {{#each recommendations}}
    <p>• {{this}}</p>
    {{/each}}
    {{/if}}
</body>
</html>`;

    fs.writeFileSync(templatePath, blankDocContent);
  }

  templateExists(templateName, creditCode) {
    const templatePath = this.getTemplatePath(templateName, creditCode);
    return fs.existsSync(templatePath);
  }

  listTemplatesForCredit(creditCode) {
    try {
      const category = this.getCategoryFromCreditCode(creditCode);
      const creditDir = path.join(this.templatesPath, category, creditCode);
      
      if (!fs.existsSync(creditDir)) {
        return [];
      }

      return fs.readdirSync(creditDir)
        .filter(file => file.endsWith('.docx'))
        .map(file => file.replace('.docx', ''));
    } catch (error) {
      logger.error(`Failed to list templates for credit ${creditCode}:`, error);
      return [];
    }
  }
}

module.exports = DocxDocumentService;
