const Logger = require('@leed-ai/logger');
const ChatGPTService = require('./chatgptService');
const fs = require('fs').promises;
const path = require('path');

const logger = new Logger('image-classification-service');

class ImageClassificationService {
  constructor() {
    this.chatgptService = new ChatGPTService();
    this.classificationPrompt = `
You are an expert document analyzer specializing in LEED (Leadership in Energy and Environmental Design) certification documents.

Analyze the provided image and classify it into one of these categories:

1. **photograph** - Real photos of buildings, spaces, equipment, or people
2. **scanned_document** - Scanned pages of text documents, forms, or certificates
3. **technical_drawing** - Architectural plans, engineering drawings, blueprints, or technical diagrams
4. **chart_graph** - Charts, graphs, data visualizations, or statistical representations
5. **form_table** - Forms, tables, spreadsheets, or structured data layouts
6. **certificate** - Certificates, awards, or official documents with seals/signatures
7. **equipment_photo** - Photos of HVAC, lighting, or building equipment
8. **site_plan** - Site plans, location maps, or aerial views
9. **floor_plan** - Building floor plans or space layouts
10. **other** - Any image that doesn't fit the above categories

Consider the context that this is for LEED certification documentation. Look for:
- Building systems and equipment
- Architectural features
- Environmental monitoring data
- Compliance documentation
- Site conditions and materials

Response format (STRICT JSON ONLY - no additional text):
{
  "classification": "category_name",
  "confidence": 0.95,
  "reasoning": "Brief explanation of why this classification was chosen",
  "leed_relevance": "How this image relates to LEED certification",
  "key_features": ["feature1", "feature2", "feature3"]
}

IMPORTANT: Return ONLY the JSON object above. Do not include any explanatory text before or after the JSON. The response must be valid JSON that can be parsed directly.
`;
  }

  async classifyImage(imageBuffer, imageData) {
    try {
      logger.info(`Classifying image: ${imageData.fileName}`);

      // Check image format compatibility
      const fileExtension = path.extname(imageData.fileName).toLowerCase();
      const supportedFormats = ['.png', '.jpeg', '.jpg', '.gif', '.webp'];
      
      if (!supportedFormats.includes(fileExtension)) {
        logger.warn(`Unsupported image format: ${fileExtension} for ${imageData.fileName}`);
        return {
          classification: 'other',
          confidence: 0.1,
          reasoning: `Unsupported image format: ${fileExtension}`,
          leed_relevance: 'low',
          key_features: [],
          imageId: imageData.imageId,
          fileName: imageData.fileName,
          originalEstimate: imageData.metadata?.estimatedType,
          classifiedAt: new Date(),
          modelUsed: 'format_check_fallback'
        };
      }

      const base64Image = imageBuffer.toString('base64');
      
      // Use the correct MIME type based on file extension
      let mimeType = 'image/jpeg';
      if (fileExtension === '.png') mimeType = 'image/png';
      else if (fileExtension === '.gif') mimeType = 'image/gif';
      else if (fileExtension === '.webp') mimeType = 'image/webp';
      
      const visionResponse = await this.chatgptService.analyzeImageWithVision(
        this.classificationPrompt,
        base64Image,
        mimeType
      );

      // Handle the response object from ChatGPT service
      const response = visionResponse.success ? visionResponse.analysis : visionResponse.analysis;

      let classification;
      try {
        classification = this.parseClassificationResponse(response);
      } catch (parseError) {
        logger.warn(`Failed to parse classification response for ${imageData.fileName}, using fallback extraction`);
        classification = this.extractClassificationFromText(response);
      }

      const enhancedClassification = {
        ...classification,
        imageId: imageData.imageId,
        fileName: imageData.fileName,
        originalEstimate: imageData.metadata?.estimatedType,
        classifiedAt: new Date(),
        modelUsed: 'gpt-4-vision-preview',
        dimensions: imageData.dimensions,
        fileSize: imageData.fileSize,
        sourceCredit: imageData.credit,
        sourcePage: imageData.pageIndex,
      };

      logger.info(`Image classified as: ${classification.classification} (confidence: ${classification.confidence})`);
      return enhancedClassification;

    } catch (error) {
      logger.error(`Error classifying image ${imageData.fileName}:`, error);
      
      // Provide specific fallback based on error type
      let reasoning = 'Classification failed due to error';
      let confidence = 0.1;
      
      if (error.code === 'invalid_image_format') {
        reasoning = `Invalid image format: ${path.extname(imageData.fileName)}`;
        confidence = 0.05;
      } else if (error.status === 400) {
        reasoning = 'Bad request - likely image format or size issue';
        confidence = 0.05;
      } else if (error.status >= 500) {
        reasoning = 'Server error - temporary classification failure';
        confidence = 0.2;
      }
      
      return {
        classification: 'other',
        confidence,
        reasoning,
        leed_relevance: 'Unknown - classification failed',
        key_features: [],
        error: error.message,
        errorCode: error.code || 'unknown',
        errorStatus: error.status || 'unknown',
        imageId: imageData.imageId,
        fileName: imageData.fileName,
        classifiedAt: new Date(),
        modelUsed: 'fallback',
      };
    }
  }

  parseClassificationResponse(response) {
    // Handle non-string inputs
    if (!response || typeof response !== 'string') {
      throw new Error('Invalid response format');
    }

    // Try direct JSON parsing first
    try {
      return JSON.parse(response);
    } catch (directParseError) {
      // If direct parsing fails, try to extract JSON from the response
      
      // Look for JSON object in the response (may be wrapped in text)
      const jsonMatches = response.match(/\{[\s\S]*\}/);
      if (jsonMatches && jsonMatches[0]) {
        try {
          return JSON.parse(jsonMatches[0]);
        } catch (extractParseError) {
          // JSON found but still invalid
        }
      }

      // Try to find JSON between code blocks
      const codeBlockMatch = response.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i);
      if (codeBlockMatch && codeBlockMatch[1]) {
        try {
          return JSON.parse(codeBlockMatch[1]);
        } catch (codeBlockParseError) {
          // Code block JSON invalid
        }
      }

      // Try to clean up common formatting issues
      let cleaned = response.trim();
      
      // Remove common prefixes/suffixes
      cleaned = cleaned.replace(/^(here's the|here is the|the classification is:?|analysis:?)\s*/i, '');
      cleaned = cleaned.replace(/\s*(that's|that is|hope this helps).*$/i, '');
      
      // Remove extra whitespace and line breaks within JSON
      cleaned = cleaned.replace(/\n\s*/g, ' ').replace(/\s+/g, ' ');
      
      try {
        return JSON.parse(cleaned);
      } catch (cleanedParseError) {
        // All parsing attempts failed
        throw new Error(`Unable to parse classification response: ${response.substring(0, 100)}...`);
      }
    }
  }

  extractClassificationFromText(text) {
    try {
      // Handle non-string inputs (error objects, null, undefined)
      if (!text || typeof text !== 'string') {
        logger.warn('Invalid text input for classification extraction:', typeof text);
        return {
          classification: 'other',
          confidence: 0.1,
          reasoning: 'Invalid input - defaulting to other',
          leed_relevance: 'low',
          key_features: []
        };
      }

      const categories = [
        'photograph', 'scanned_document', 'technical_drawing', 'chart_graph',
        'form_table', 'certificate', 'equipment_photo', 'site_plan', 'floor_plan', 'other'
      ];

      let classification = 'other';
      let confidence = 0.5;
      let reasoning = 'Extracted from text response';

      for (const category of categories) {
        if (text.toLowerCase().includes(category)) {
          classification = category;
          break;
        }
      }

      const confidenceMatch = text.match(/(\d+\.?\d*)/);
      if (confidenceMatch) {
        const extractedConfidence = parseFloat(confidenceMatch[1]);
        if (extractedConfidence <= 1) {
          confidence = extractedConfidence;
        } else if (extractedConfidence <= 100) {
          confidence = extractedConfidence / 100;
        }
      }

      return {
        classification,
        confidence,
        reasoning,
        leed_relevance: 'Extracted from text - manual review recommended',
        key_features: [],
      };
    } catch (error) {
      logger.error('Error extracting classification from text:', error);
      return {
        classification: 'other',
        confidence: 0.1,
        reasoning: 'Failed to extract classification',
        leed_relevance: 'Unknown',
        key_features: [],
      };
    }
  }

  async classifyImages(images) {
    try {
      logger.info(`Starting classification of ${images.length} images`);
      
      const classifications = [];
      const batchSize = 3; // Process images in small batches to avoid overwhelming the API
      
      for (let i = 0; i < images.length; i += batchSize) {
        const batch = images.slice(i, i + batchSize);
        logger.info(`Processing classification batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(images.length / batchSize)}`);
        
        const batchPromises = batch.map(async (imageData) => {
          try {
            const imageBuffer = await fs.readFile(imageData.filePath);
            return await this.classifyImage(imageBuffer, imageData);
          } catch (error) {
            logger.error(`Error processing image ${imageData.fileName}:`, error);
            return {
              classification: 'other',
              confidence: 0.1,
              reasoning: 'Error during processing',
              error: error.message,
              imageId: imageData.imageId,
              fileName: imageData.fileName,
            };
          }
        });

        const batchResults = await Promise.allSettled(batchPromises);
        
        batchResults.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            classifications.push(result.value);
          } else {
            logger.error(`Classification failed for batch image ${i + index}:`, result.reason);
            classifications.push({
              classification: 'other',
              confidence: 0.1,
              reasoning: 'Batch processing failed',
              error: result.reason?.message || 'Unknown error',
              imageId: batch[index]?.imageId || 'unknown',
              fileName: batch[index]?.fileName || 'unknown',
            });
          }
        });

        // Small delay between batches to respect API rate limits
        if (i + batchSize < images.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      logger.info(`Completed classification of ${classifications.length} images`);
      return classifications;

    } catch (error) {
      logger.error('Error in batch image classification:', error);
      throw error;
    }
  }

  async updateImageWithClassification(imageData, classification) {
    return {
      ...imageData,
      classification: classification.classification,
      confidence: classification.confidence,
      reasoning: classification.reasoning,
      leedRelevance: classification.leed_relevance,
      keyFeatures: classification.key_features,
      classifiedAt: classification.classifiedAt,
      modelUsed: classification.modelUsed,
    };
  }

  getClassificationSummary(classifications) {
    const summary = {
      total: classifications.length,
      categories: {},
      averageConfidence: 0,
      highConfidence: 0, // confidence >= 0.8
      mediumConfidence: 0, // confidence >= 0.5 && < 0.8
      lowConfidence: 0, // confidence < 0.5
    };

    let totalConfidence = 0;

    classifications.forEach(classification => {
      const category = classification.classification;
      summary.categories[category] = (summary.categories[category] || 0) + 1;
      
      totalConfidence += classification.confidence;
      
      if (classification.confidence >= 0.8) {
        summary.highConfidence++;
      } else if (classification.confidence >= 0.5) {
        summary.mediumConfidence++;
      } else {
        summary.lowConfidence++;
      }
    });

    summary.averageConfidence = classifications.length > 0 ? totalConfidence / classifications.length : 0;

    return summary;
  }

  filterImagesByClassification(images, classifications, filters = {}) {
    const {
      includeCategories = [],
      excludeCategories = [],
      minConfidence = 0,
      maxConfidence = 1,
    } = filters;

    return images.filter((image, index) => {
      const classification = classifications[index];
      if (!classification) return false;

      // Category filters
      if (includeCategories.length > 0 && !includeCategories.includes(classification.classification)) {
        return false;
      }
      
      if (excludeCategories.length > 0 && excludeCategories.includes(classification.classification)) {
        return false;
      }

      // Confidence filters
      if (classification.confidence < minConfidence || classification.confidence > maxConfidence) {
        return false;
      }

      return true;
    });
  }
}

module.exports = ImageClassificationService;