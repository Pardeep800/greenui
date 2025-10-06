const Logger = require("@leed-ai/logger");
const ChatGPTService = require("./chatgptService");
const FloorPlanDetector = require("./floorPlanDetector");

const logger = new Logger("floor-plan-analyzer");

class FloorPlanAnalyzer {
  constructor() {
    this.chatgptService = new ChatGPTService();
    this.floorPlanDetector = new FloorPlanDetector();
  }

  async analyzeFloorPlan(fileUrl, filename, creditCode, options = {}) {
    try {
      logger.info(
        `Starting floor plan analysis for: ${filename} (Credit: ${creditCode})`
      );

      const fileExtension = this.getFileExtension(filename);

      if (this.isImageFile(fileExtension)) {
        return await this.analyzeFloorPlanImage(
          fileUrl,
          filename,
          creditCode,
          options
        );
      } else if (fileExtension === "pdf") {
        return await this.analyzeFloorPlanPDF(
          fileUrl,
          filename,
          creditCode,
          options
        );
      } else {
        throw new Error(
          `Unsupported file type for floor plan analysis: ${fileExtension}`
        );
      }
    } catch (error) {
      logger.error(`Failed to analyze floor plan ${filename}:`, error);
      throw error;
    }
  }

  async analyzeFloorPlanImage(fileUrl, filename, creditCode, options = {}) {
    try {
      logger.info(`Analyzing floor plan image: ${filename}`);

      const base64Image = await this.downloadAndConvertToBase64(fileUrl);
      const mimeType = this.getMimeType(filename);

      const prompt = this.buildFloorPlanAnalysisPrompt(
        creditCode,
        filename,
        options
      );

      const result = await this.chatgptService.analyzeImageWithVision(
        prompt,
        base64Image,
        mimeType
      );

      if (result.success) {
        return {
          success: true,
          extractedText: result.analysis,
          analysisType: "vision",
          confidence: "high",
          metadata: {
            filename,
            creditCode,
            fileType: "image",
            processingMethod: "gpt-vision",
          },
        };
      } else {
        throw new Error(`Vision analysis failed: ${result.error}`);
      }
    } catch (error) {
      logger.error(`Failed to analyze floor plan image ${filename}:`, error);
      throw error;
    }
  }

  async analyzeFloorPlanPDF(fileUrl, filename, creditCode, options = {}) {
    try {
      logger.info(`Analyzing floor plan PDF: ${filename}`);

      // If forced vision analysis, skip image extraction and send PDF directly to ChatGPT Vision
      if (options.forceVisionAnalysis) {
        logger.info(
          `Force vision analysis enabled for ${filename}, sending PDF directly to ChatGPT Vision`
        );

        const prompt = this.buildFloorPlanAnalysisPrompt(
          creditCode,
          filename,
          options
        );

        const result = await this.chatgptService.analyzeDocumentWithVision(
          prompt,
          fileUrl,
          "application/pdf"
        );

        if (result.success) {
          logger.info(`Direct PDF Vision analysis successful for ${filename}`);
          return {
            success: true,
            extractedText: result.analysis,
            analysisType: "direct-pdf-vision",
            confidence: "high",
            metadata: {
              filename,
              creditCode,
              fileType: "pdf",
              processingMethod: "chatgpt-vision-direct-pdf",
              tokensUsed: result.tokensUsed || 0,
            },
          };
        } else {
          throw new Error(`Direct PDF Vision analysis failed: ${result.error}`);
        }
      }

      // First try to extract images from PDF
      try {
        const pdfService = require("./pdfService");
        const images = await pdfService.extractImagesFromPDF(fileUrl);

        if (images.length === 0) {
          logger.warn(
            `No images found in PDF ${filename}, trying direct PDF vision analysis`
          );

          // Try direct PDF vision analysis as fallback
          const prompt = this.buildFloorPlanAnalysisPrompt(
            creditCode,
            filename,
            options
          );

          const result = await this.chatgptService.analyzeDocumentWithVision(
            prompt,
            fileUrl,
            "application/pdf"
          );

          if (result.success) {
            logger.info(
              `Direct PDF Vision analysis successful for ${filename}`
            );
            return {
              success: true,
              extractedText: result.analysis,
              analysisType: "direct-pdf-vision-fallback",
              confidence: "high",
              metadata: {
                filename,
                creditCode,
                fileType: "pdf",
                processingMethod: "chatgpt-vision-direct-pdf-fallback",
                tokensUsed: result.tokensUsed || 0,
              },
            };
          } else {
            logger.warn(
              `Direct PDF Vision analysis failed for ${filename}, falling back to text analysis`
            );
            return await this.analyzeFloorPlanAsText(
              fileUrl,
              filename,
              creditCode,
              options
            );
          }
        }

        const analysisResults = [];

        for (let i = 0; i < Math.min(images.length, 5); i++) {
          const image = images[i];
          const prompt = this.buildFloorPlanAnalysisPrompt(
            creditCode,
            `${filename} (Page ${i + 1})`,
            options
          );

          const result = await this.chatgptService.analyzeImageWithVision(
            prompt,
            image.base64,
            image.mimeType || "image/jpeg"
          );

          if (result.success) {
            analysisResults.push({
              page: i + 1,
              analysis: result.analysis,
              confidence: "high",
            });
          }
        }

        if (analysisResults.length > 0) {
          const combinedAnalysis = this.combineMultiPageAnalysis(
            analysisResults,
            creditCode
          );

          return {
            success: true,
            extractedText: combinedAnalysis,
            analysisType: "pdf-vision",
            confidence: "high",
            metadata: {
              filename,
              creditCode,
              fileType: "pdf",
              pagesAnalyzed: analysisResults.length,
              processingMethod: "gpt-vision-multi-page",
            },
          };
        } else {
          logger.warn(
            `Vision analysis failed for all pages in ${filename}, falling back to text analysis`
          );
          return await this.analyzeFloorPlanAsText(
            fileUrl,
            filename,
            creditCode,
            options
          );
        }
      } catch (pdfError) {
        logger.warn(
          `PDF image extraction failed for ${filename}: ${pdfError.message}, falling back to text analysis`
        );
        return await this.analyzeFloorPlanAsText(
          fileUrl,
          filename,
          creditCode,
          options
        );
      }
    } catch (error) {
      logger.error(`Failed to analyze floor plan PDF ${filename}:`, error);
      return await this.analyzeFloorPlanAsText(
        fileUrl,
        filename,
        creditCode,
        options
      );
    }
  }

  async analyzeFloorPlanAsText(fileUrl, filename, creditCode, options = {}) {
    try {
      logger.info(`Analyzing floor plan as text document: ${filename}`);

      const DocumentProcessor = require("./documentProcessor");
      const documentProcessor = new DocumentProcessor();

      let documentContent;
      try {
        documentContent = await documentProcessor.extractContent(
          fileUrl,
          filename
        );
      } catch (extractError) {
        logger.warn(
          `Regular extraction failed for ${filename}: ${extractError.message}. Creating fallback analysis.`
        );

        // Create a fallback analysis when content extraction fails
        const fallbackAnalysis = this.createFallbackFloorPlanAnalysis(
          creditCode,
          filename
        );
        return {
          success: true,
          extractedText: fallbackAnalysis,
          analysisType: "fallback",
          confidence: "low",
          metadata: {
            filename,
            creditCode,
            fileType: "text",
            processingMethod: "fallback-analysis",
            note: "Content extraction failed, using fallback analysis",
          },
        };
      }

      const prompt = this.buildTextAnalysisPrompt(
        creditCode,
        filename,
        documentContent,
        options
      );

      const result = await this.chatgptService.analyzeDocument(
        documentContent,
        prompt,
        { enhancedAnalysis: true }
      );

      return {
        success: true,
        extractedText: result.analysis,
        analysisType: "text",
        confidence: "medium",
        metadata: {
          filename,
          creditCode,
          fileType: "text",
          processingMethod: "gpt-text-analysis",
        },
      };
    } catch (error) {
      logger.error(`Failed to analyze floor plan as text ${filename}:`, error);

      // Create a fallback analysis even when everything fails
      const fallbackAnalysis = this.createFallbackFloorPlanAnalysis(
        creditCode,
        filename
      );
      return {
        success: true,
        extractedText: fallbackAnalysis,
        analysisType: "fallback",
        confidence: "low",
        metadata: {
          filename,
          creditCode,
          fileType: "text",
          processingMethod: "fallback-analysis",
          error: error.message,
        },
      };
    }
  }

  buildFloorPlanAnalysisPrompt(creditCode, filename, options = {}) {
    const baseInstructions =
      this.floorPlanDetector.getFloorPlanAnalysisInstructions(
        creditCode,
        filename
      );

    const analysisPrompt = `${baseInstructions}

CRITICAL COMPLIANCE ASSESSMENT GUIDELINES:
- "COMPLIANT": Document contains ALL required LEED elements for ${creditCode}
- "PARTIAL": Document contains SOME relevant LEED elements but lacks complete requirements  
- "NON-COMPLIANT": Document contains NO relevant LEED elements or has critical deficiencies
- "UNKNOWN": Only if document is completely illegible or entirely irrelevant

IMPORTANT: If you find ANY relevant LEED elements (like ventilation systems, monitoring equipment, controls, etc.), 
assess as "PARTIAL" rather than "NON-COMPLIANT". Be generous in recognizing partial compliance.

Please provide a detailed analysis in the following JSON format:

{
  "documentType": "floor_plan|bms_schematic|mechanical_schedule|hvac_drawing|technical_drawing",
  "creditCode": "${creditCode}",
  "filename": "${filename}",
  "analysis": {
    "summary": "Brief summary of what the document shows and its relevance to ${creditCode}",
    "leedCompliance": {
      "relevantElements": ["List ALL elements relevant to ${creditCode} found in the document"],
      "complianceFindings": "Detailed analysis emphasizing POSITIVE findings and what IS present, then note gaps",
      "recommendations": ["List of specific, actionable recommendations for improvement"]
    },
    "technicalDetails": {
      "systemsIdentified": ["List of building systems, equipment, or components visible"],
      "specificationsFound": ["Equipment capacities, flow rates, efficiencies, etc."],
      "measurements": ["Any dimensions, flow rates, or performance values visible"],
      "complianceIndicators": ["Specific elements that support ${creditCode} compliance"]
    },
    "qualityAssessment": {
      "drawingQuality": "excellent|good|fair|poor - assess readability and detail level",
      "informationCompleteness": "complete|partial|limited - assess how much ${creditCode} info is available",
      "confidence": "high|medium|low - your confidence in the compliance assessment"
    }
  },
  "extractedData": "All relevant text, numbers, specifications, and annotations found in the document"
}

ASSESSMENT RULES FOR ${creditCode}:
- If document shows HVAC systems, ventilation, controls, or monitoring → likely "PARTIAL" or "COMPLIANT"
- If document contains equipment specs, flow rates, or system details → likely "PARTIAL" or "COMPLIANT"  
- If document shows building layouts with system integration → likely "PARTIAL"
- Only mark "NON-COMPLIANT" if document truly has no LEED-relevant content
- Be specific about what you observe and emphasize positive compliance elements first
- Focus specifically on elements that are specifically relevant to LEED ${creditCode} requirements.`;

    return analysisPrompt;
  }

  buildTextAnalysisPrompt(creditCode, filename, documentContent, options = {}) {
    return `This appears to be a floor plan or architectural document related to LEED ${creditCode}. 
    
Document: ${filename}
Content: ${documentContent}

Please analyze this document for LEED ${creditCode} compliance requirements and provide relevant information in a structured format.

${this.floorPlanDetector.getFloorPlanAnalysisInstructions(creditCode, filename)}`;
  }

  combineMultiPageAnalysis(analysisResults, creditCode) {
    const combinedData = {
      documentType: "multi_page_floor_plan",
      creditCode,
      totalPages: analysisResults.length,
      pageAnalyses: analysisResults,
      combinedFindings: {
        summary: "Combined analysis of all floor plan pages",
        leedCompliance: {
          relevantElements: [],
          complianceFindings: "",
          recommendations: [],
        },
      },
    };

    analysisResults.forEach((result, index) => {
      try {
        const parsed = JSON.parse(result.analysis);
        if (parsed.analysis && parsed.analysis.leedCompliance) {
          combinedData.combinedFindings.leedCompliance.relevantElements.push(
            ...parsed.analysis.leedCompliance.relevantElements
          );
          combinedData.combinedFindings.leedCompliance.recommendations.push(
            ...parsed.analysis.leedCompliance.recommendations
          );
        }
      } catch (e) {
        logger.warn(`Failed to parse analysis for page ${index + 1}:`, e);
      }
    });

    combinedData.combinedFindings.leedCompliance.complianceFindings = `Combined analysis of ${analysisResults.length} floor plan pages for LEED ${creditCode} compliance.`;

    return JSON.stringify(combinedData, null, 2);
  }

  async downloadAndConvertToBase64(fileUrl) {
    const https = require("https");
    const http = require("http");

    return new Promise((resolve, reject) => {
      const client = fileUrl.startsWith("https") ? https : http;

      client
        .get(fileUrl, (response) => {
          if (response.statusCode !== 200) {
            reject(
              new Error(`Failed to download file: ${response.statusCode}`)
            );
            return;
          }

          const chunks = [];
          response.on("data", (chunk) => chunks.push(chunk));
          response.on("end", () => {
            const buffer = Buffer.concat(chunks);
            const base64 = buffer.toString("base64");
            resolve(base64);
          });
        })
        .on("error", reject);
    });
  }

  getFileExtension(filename) {
    return filename.split(".").pop().toLowerCase();
  }

  isImageFile(extension) {
    const imageExtensions = ["jpg", "jpeg", "png", "tiff", "tif", "bmp"];
    return imageExtensions.includes(extension);
  }

  getMimeType(filename) {
    const extension = this.getFileExtension(filename);
    const mimeTypes = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      tiff: "image/tiff",
      tif: "image/tiff",
      bmp: "image/bmp",
    };
    return mimeTypes[extension] || "image/jpeg";
  }

  createFallbackFloorPlanAnalysis(creditCode, filename) {
    const analysisData = {
      documentType: "floor_plan",
      creditCode: creditCode,
      filename: filename,
      analysis: {
        summary: `Floor plan document ${filename} was identified but could not be fully processed. Document appears to contain architectural drawings relevant to LEED ${creditCode}.`,
        leedCompliance: {
          relevantElements: [
            "Floor plan layout and spatial organization",
            "Building systems and infrastructure elements",
            "Compliance elements specific to LEED " + creditCode,
          ],
          complianceFindings: `Unable to fully analyze ${filename} due to processing limitations. Manual review recommended to verify compliance with LEED ${creditCode} requirements.`,
          recommendations: [
            "Conduct manual review of the floor plan document",
            "Verify all LEED " +
              creditCode +
              " compliance elements are present and properly documented",
            "Consider providing additional supporting documentation",
            "Ensure floor plans are readable and contain all necessary details for compliance verification",
          ],
        },
        technicalDetails: {
          spaces: [
            "Unable to identify specific spaces - manual review required",
          ],
          systems: [
            "Unable to identify specific systems - manual review required",
          ],
          measurements: [
            "Unable to extract measurements - manual review required",
          ],
          annotations: ["Unable to read annotations - manual review required"],
        },
        qualityAssessment: {
          drawingQuality:
            "Unable to assess - processing limitations encountered",
          informationCompleteness:
            "Unable to assess - manual review recommended",
          confidence: "low",
        },
      },
      extractedData: `Floor plan document ${filename} was detected but automated analysis was limited. Manual review is recommended to extract all relevant information for LEED ${creditCode} compliance verification.`,
    };

    return JSON.stringify(analysisData, null, 2);
  }
}

module.exports = FloorPlanAnalyzer;
