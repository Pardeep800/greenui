const { v4: uuidv4 } = require("uuid");
const Logger = require("@leed-ai/logger");
const { Error, ErrorCodes, CustomError } = require("@leed-ai/errors");
const { redis } = require("@leed-ai/database");
const OcrJob = require("../models/OcrJob");
const ChatGPTService = require("../services/chatgptService");
const DocumentProcessor = require("../services/documentProcessor");
const DynamicPromptManager = require("../services/dynamicPromptManager");
const ReportGenerator = require("../services/reportGenerator");
const pdfService = require("../services/pdfService");
const ImageExtractionService = require("../services/imageExtractionService");
const ImageClassificationService = require("../services/imageClassificationService");
const ImageStorageService = require("../services/imageStorageService");
const FloorPlanDetector = require("../services/floorPlanDetector");
const FloorPlanAnalyzer = require("../services/floorPlanAnalyzer");
const { publishEvent } = require("../integrations/eventBusIntegration");
const { PROJECT_EVENTS, AI_EVENTS } = require("@leed-ai/event-bus");

const logger = new Logger("ocr-controller");

class OcrController {
  constructor() {
    this.chatgptService = new ChatGPTService();
    this.documentProcessor = new DocumentProcessor();
    this.dynamicPromptManager = new DynamicPromptManager();
    this.reportGenerator = new ReportGenerator();
    this.imageExtractionService = new ImageExtractionService();
    this.imageClassificationService = new ImageClassificationService();
    this.imageStorageService = new ImageStorageService();
    this.floorPlanDetector = new FloorPlanDetector();
    this.floorPlanAnalyzer = new FloorPlanAnalyzer();
    this.activeStreams = new Map();
  }

  async extractDocuments(req, res) {
    const jobId = uuidv4();

    try {
      const {
        projectId,
        files,
        credits,
        options = {},
        apProfessionalComments = [],
        enhancementFlags = {},
        originalJobId,
      } = req.body;
      const { organizationId, userId } = req.user;
      const authToken =
        req.headers.authorization?.replace("Bearer ", "") || null;

      logger.info(`Starting OCR extraction job: ${jobId}`, {
        projectId,
        credits,
        userId,
        organizationId,
        hasAPComments: apProfessionalComments.length > 0,
        isEnhanced: Object.keys(enhancementFlags).length > 0,
        originalJobId,
      });

      const ocrJob = new OcrJob({
        jobId,
        projectId,
        organizationId,
        userId,
        authToken,
        files: Object.fromEntries(
          Object.entries(files || {}).map(([k, v]) => [
            String(k).toUpperCase().replace(/\s+/g, ""),
            v,
          ])
        ),
        credits: (credits || []).map((c) =>
          String(c).toUpperCase().replace(/\s+/g, "")
        ),
        options,
        status: "queued",
        createdAt: new Date(),
        // Enhanced fields for AP comments
        apProfessionalComments,
        enhancementFlags,
        originalJobId,
      });

      await ocrJob.save();

      res.json({
        success: true,
        data: {
          jobId,
          status: "queued",
          message:
            apProfessionalComments.length > 0
              ? "Enhanced OCR extraction job with AP comments has been queued successfully"
              : "OCR extraction job has been queued successfully",
          estimatedCompletion: this.calculateEstimatedCompletion(files),
          isEnhanced:
            apProfessionalComments.length > 0 ||
            Object.keys(enhancementFlags).some((key) => enhancementFlags[key]),
          originalJobId,
        },
      });

      await this.processOcrJob(jobId);
      logger.info(
        `🎯 processOcrJob call completed (await) for jobId: ${jobId}`
      );
    } catch (error) {
      logger.error(`Error starting OCR extraction job: ${jobId}`, error);

      try {
        await OcrJob.findOneAndUpdate(
          { jobId },
          {
            status: "failed",
            error: error.message,
            completedAt: new Date(),
          }
        );
      } catch (dbError) {
        logger.error("Failed to update job status in DB:", dbError);
      }

      throw new CustomError(
        "Failed to start OCR extraction",
        ErrorCodes.INTERNAL_SERVER_ERROR,
        500,
        { jobId, error: error.message }
      );
    }
  }

  async processOcrJob(jobId) {
    try {
      const job = await OcrJob.findOne({ jobId });
      if (!job) {
        logger.error(`❌ Job ${jobId} not found in database`);
        throw new Error(`Job ${jobId} not found`);
      }

      logger.info(
        `✅ Found job in database: ${jobId}, credits: ${job.credits}, files: ${JSON.stringify(Object.keys(job.files))}`
      );

      await this.updateJobStatus(jobId, "processing", 0, {
        stage: "initializing",
        subText: "Starting document analysis...",
        totalCredits: job.credits.length,
        processedCredits: 0,
        creditProgress: {},
      });

      const results = {};
      let overallProgress = 0;
      const totalCredits = job.credits.length;
      let totalFiles = 0;

      // Count total files for better progress tracking
      Object.values(job.files).forEach((creditFiles) => {
        totalFiles += Object.keys(creditFiles).length;
      });

      let processedFiles = 0;
      const creditProgress = {};

      // Initialize credit progress tracking
      job.credits.forEach((credit) => {
        creditProgress[credit] = {
          status: "pending",
          progress: 0,
          startTime: null,
          completedAt: null,
          currentFile: null,
          filesCount: Object.keys(job.files[credit] || {}).length,
          processedFiles: 0,
        };
      });

      await this.updateJobStatus(jobId, "processing", 5, {
        stage: "processing_credits",
        subText: "Initializing credit analysis...",
        totalFiles,
        processedFiles: 0,
        totalCredits,
        processedCredits: 0,
        creditProgress,
      });

      for (let i = 0; i < job.credits.length; i++) {
        const credit = job.credits[i];
        const creditFiles = job.files[credit];

        if (!creditFiles) {
          logger.warn(`No files found for credit: ${credit}`);
          creditProgress[credit].status = "skipped";
          creditProgress[credit].completedAt = new Date();
          continue;
        }

        logger.info(`Processing credit: ${credit} (${i + 1}/${totalCredits})`);

        // Update credit status to processing
        creditProgress[credit].status = "processing";
        creditProgress[credit].startTime = new Date();
        creditProgress[credit].progress = 0;

        await this.updateJobStatus(
          jobId,
          "processing",
          Math.floor(5 + (i / totalCredits) * 85), // 5-90% for credit processing, 10% for final report
          {
            stage: "processing_credits",
            subText: `Analyzing credit ${credit} (${i + 1}/${totalCredits})...`,
            totalFiles,
            processedFiles,
            totalCredits,
            processedCredits: i,
            currentCredit: credit,
            creditProgress: { ...creditProgress },
          }
        );

        const creditResult = await this.processCreditFiles(
          credit,
          creditFiles,
          job.options,
          job.authToken,
          jobId,
          totalFiles,
          processedFiles,
          job.apProfessionalComments || [],
          job.enhancementFlags || {},
          creditProgress,
          i,
          totalCredits
        );

        logger.info(`✅ processCreditFiles completed for credit: ${credit}`);
        results[credit] = creditResult;

        // Update credit completion status
        creditProgress[credit].status = "completed";
        creditProgress[credit].progress = 100;
        creditProgress[credit].completedAt = new Date();
        processedFiles += Object.keys(creditFiles).length;

        await this.updateJobStatus(
          jobId,
          "processing",
          Math.floor(5 + ((i + 1) / totalCredits) * 85),
          {
            stage: "processing_credits",
            subText: `Completed credit ${credit} (${i + 1}/${totalCredits})`,
            totalFiles,
            processedFiles,
            totalCredits,
            processedCredits: i + 1,
            currentCredit: i + 1 < totalCredits ? job.credits[i + 1] : null,
            creditProgress: { ...creditProgress },
          }
        );
      }

      // Process extracted images
      const updatedJob = await OcrJob.findOne({ jobId });
      const imageExtractionEnabled =
        process.env.ENABLE_IMAGE_EXTRACTION !== "false" &&
        updatedJob?.options?.enable_image_extraction !== false;

      if (
        updatedJob &&
        updatedJob.totalExtractedImages > 0 &&
        imageExtractionEnabled
      ) {
        await this.processExtractedImages(jobId, updatedJob);
      }

      await this.updateJobStatus(jobId, "processing", 90, {
        stage: "generating_report",
        subText: "Generating final analysis report...",
        totalFiles,
        processedFiles,
        totalCredits,
        processedCredits: totalCredits,
        currentCredit: null,
        creditProgress: { ...creditProgress },
      });

      const finalReport = await this.reportGenerator.generateFinalReport(
        results,
        job.credits
      );

      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          status: "completed",
          progress: 100,
          results: finalReport,
          completedAt: new Date(),
          stage: "completed",
          subText: "Analysis completed successfully",
          totalCredits,
          processedCredits: totalCredits,
          creditProgress,
        }
      );

      await this.updateJobStatus(jobId, "completed", 100, {
        stage: "completed",
        subText: "Analysis completed successfully",
        totalFiles,
        processedFiles,
        totalCredits,
        processedCredits: totalCredits,
        creditProgress: { ...creditProgress },
      });

      // Publish score update event when OCR extraction completes successfully
      await this.publishScoreUpdateEvent(job, finalReport, results);

      logger.info(`OCR extraction job completed: ${jobId}`);
    } catch (error) {
      logger.error(`❌ OCR extraction job failed: ${jobId}`, {
        error: error.message,
        stack: error.stack,
        jobId,
      });

      try {
        await OcrJob.findOneAndUpdate(
          { jobId },
          {
            status: "failed",
            error: error.message,
            completedAt: new Date(),
          }
        );
        logger.info(`Updated job ${jobId} status to failed in database`);
      } catch (dbError) {
        logger.error("Failed to update job status in DB:", dbError);
      }

      await this.updateJobStatus(jobId, "failed", 0, {
        stage: "failed",
        subText: `Analysis failed: ${error.message}`,
      });
    }
  }

  async processCreditFiles(
    credit,
    files,
    options,
    authToken,
    jobId = null,
    totalFiles = 0,
    startProcessedFiles = 0,
    apComments = [],
    enhancementFlags = {},
    creditProgress = {},
    creditIndex = 0,
    totalCredits = 1
  ) {
    const results = {};
    let currentFileIndex = 0;
    const filesArray = Object.entries(files);
    const creditFilesCount = filesArray.length;

    logger.info(
      `🔍 Processing ${creditFilesCount} files for credit ${credit}: ${filesArray.map(([name]) => name).join(", ")}`
    );

    for (const [filename, fileUrl] of filesArray) {
      try {
        logger.info(`Processing file: ${filename} for credit: ${credit}`);

        // Update credit-level progress
        if (jobId && creditProgress && creditProgress[credit]) {
          creditProgress[credit].currentFile = filename;
          creditProgress[credit].processedFiles = currentFileIndex;
          creditProgress[credit].progress = Math.floor(
            (currentFileIndex / creditFilesCount) * 100
          );
        }

        if (jobId && totalFiles > 0) {
          const overallProgress = Math.floor(
            5 +
              (creditIndex / totalCredits) * 85 +
              (currentFileIndex / creditFilesCount) * (85 / totalCredits)
          );
          await this.updateJobStatus(jobId, "processing", overallProgress, {
            stage: "processing_credits",
            subText: `Analyzing ${filename} for ${credit}...`,
            totalFiles,
            processedFiles: startProcessedFiles + currentFileIndex,
            totalCredits,
            processedCredits: creditIndex,
            currentCredit: credit,
            creditProgress: { ...creditProgress },
          });
        }

        logger.info(
          `About to extract content for file: ${filename} from URL: ${fileUrl}`
        );

        // Calculate overall progress for use in processing
        const overallProgress =
          jobId && totalFiles > 0
            ? Math.floor(
                5 +
                  (creditIndex / totalCredits) * 85 +
                  (currentFileIndex / creditFilesCount) * (85 / totalCredits)
              )
            : 50; // Default fallback progress

        // Check if this is a floor plan document
        const isFloorPlan = this.floorPlanDetector.isFloorPlan(filename);
        logger.info(`Floor plan detection for ${filename}: ${isFloorPlan}`);

        let documentContent;
        if (isFloorPlan) {
          try {
            logger.info(
              `Processing floor plan: ${filename} for credit ${credit}`
            );

            if (jobId) {
              await this.updateJobStatus(jobId, "processing", overallProgress, {
                stage: "analyzing_floor_plan",
                subText: `Analyzing floor plan ${filename} with ChatGPT Vision...`,
                totalFiles,
                processedFiles: startProcessedFiles + currentFileIndex,
                totalCredits,
                processedCredits: creditIndex,
                currentCredit: credit,
                creditProgress: { ...creditProgress },
              });
            }

            const floorPlanResult =
              await this.floorPlanAnalyzer.analyzeFloorPlan(
                fileUrl,
                filename,
                credit,
                { enhancedAnalysis: true }
              );

            if (floorPlanResult.success) {
              documentContent = floorPlanResult.extractedText;
              logger.info(`Floor plan analysis completed for ${filename}`, {
                analysisType: floorPlanResult.analysisType,
                confidence: floorPlanResult.confidence,
              });
            } else {
              throw new Error("Floor plan analysis failed");
            }
          } catch (floorPlanError) {
            logger.warn(
              `Floor plan analysis failed for ${filename}, falling back to regular extraction:`,
              floorPlanError
            );
            // Fallback to regular document processing
            try {
              documentContent = await this.documentProcessor.extractContent(
                fileUrl,
                filename
              );
            } catch (extractionError) {
              logger.warn(
                `Regular text extraction failed for ${filename}, attempting ChatGPT Vision fallback:`,
                extractionError
              );
              // If text extraction fails, try ChatGPT Vision as final fallback
              if (filename.toLowerCase().endsWith(".pdf")) {
                try {
                  const visionResult =
                    await this.floorPlanAnalyzer.analyzeFloorPlan(
                      fileUrl,
                      filename,
                      credit,
                      { enhancedAnalysis: true, forceVisionAnalysis: true }
                    );

                  if (visionResult.success) {
                    documentContent = visionResult.extractedText;
                    logger.info(
                      `ChatGPT Vision fallback successful for ${filename}`
                    );
                  } else {
                    throw new Error("ChatGPT Vision fallback failed");
                  }
                } catch (visionError) {
                  logger.error(
                    `All extraction methods failed for ${filename}:`,
                    visionError
                  );
                  throw new Error(
                    `No content could be extracted from ${filename}. Document may be corrupted or require manual processing.`
                  );
                }
              } else {
                throw extractionError;
              }
            }
          }
        } else {
          // Regular document processing
          try {
            documentContent = await this.documentProcessor.extractContent(
              fileUrl,
              filename
            );
          } catch (extractionError) {
            logger.warn(
              `Regular text extraction failed for ${filename}, attempting ChatGPT Vision fallback:`,
              extractionError
            );
            // If text extraction fails, try ChatGPT Vision as fallback for PDFs
            if (filename.toLowerCase().endsWith(".pdf")) {
              try {
                const visionResult =
                  await this.floorPlanAnalyzer.analyzeFloorPlan(
                    fileUrl,
                    filename,
                    credit,
                    { enhancedAnalysis: true, forceVisionAnalysis: true }
                  );

                if (visionResult.success) {
                  documentContent = visionResult.extractedText;
                  logger.info(
                    `ChatGPT Vision fallback successful for ${filename}`
                  );
                } else {
                  throw new Error("ChatGPT Vision fallback failed");
                }
              } catch (visionError) {
                logger.error(
                  `All extraction methods failed for ${filename}:`,
                  visionError
                );
                throw new Error(
                  `No content could be extracted from ${filename}. Document may be corrupted or require manual processing.`
                );
              }
            } else {
              throw extractionError;
            }
          }
        }

        logger.info(`Content extraction completed for file: ${filename}`);

        // Debug logging before image extraction check
        logger.info(
          `Processing file: ${filename}, isPDF: ${filename.toLowerCase().endsWith(".pdf")}`
        );

        // Extract images from PDF files
        let extractedImages = [];
        const imageExtractionEnabled =
          process.env.ENABLE_IMAGE_EXTRACTION !== "false" &&
          options.enable_image_extraction !== false;

        if (filename.toLowerCase().endsWith(".pdf") && imageExtractionEnabled) {
          try {
            logger.info(`Extracting images from PDF: ${filename}`);

            if (jobId) {
              await this.updateJobStatus(jobId, "processing", overallProgress, {
                stage: "extracting_images",
                subText: `Extracting images from ${filename}...`,
                totalFiles,
                processedFiles: startProcessedFiles + currentFileIndex,
                totalCredits,
                processedCredits: creditIndex,
                currentCredit: credit,
                creditProgress: { ...creditProgress },
              });
            }

            logger.info(
              `Starting image extraction for ${filename} with URL: ${fileUrl}`
            );
            extractedImages =
              await this.imageExtractionService.extractImagesFromURL(
                fileUrl,
                credit,
                filename
              );
            logger.info(
              `Image extraction completed for ${filename}. Extracted ${extractedImages.length} images`
            );

            if (extractedImages.length > 0) {
              logger.info(
                `Extracted ${extractedImages.length} images from ${filename}`
              );

              // Update job with extracted images
              if (jobId) {
                const job = await OcrJob.findOne({ jobId });
                if (job) {
                  // Add all extracted images data without triggering individual saves
                  if (!job.extractedImages[credit]) {
                    job.extractedImages[credit] = [];
                  }
                  extractedImages.forEach((imageData) => {
                    job.extractedImages[credit].push(imageData);
                  });

                  // Update total extracted images count
                  job.totalExtractedImages = Object.values(
                    job.extractedImages
                  ).reduce((total, images) => total + images.length, 0);

                  // Add all temp image paths at once
                  const imagePaths = extractedImages.map((img) => img.filePath);
                  if (imagePaths.length > 0) {
                    job.tempImagePaths = job.tempImagePaths || [];
                    imagePaths.forEach((path) => {
                      if (!job.tempImagePaths.includes(path)) {
                        job.tempImagePaths.push(path);
                      }
                    });
                  }

                  // Update image extraction status and save only once
                  job.imageExtractionStatus = "processing";
                  await job.save();

                  logger.info(
                    `Updated job ${jobId} with ${extractedImages.length} extracted images`
                  );
                }
              }
            } else {
              logger.warn(`No images extracted from ${filename}`);
            }
          } catch (imageError) {
            logger.error(
              `Failed to extract images from ${filename}:`,
              imageError
            );
            logger.error(`Image extraction error details:`, {
              message: imageError.message,
              stack: imageError.stack,
              filename,
              fileUrl,
              credit,
            });
            // Continue processing even if image extraction fails
          }
        } else if (
          filename.toLowerCase().endsWith(".pdf") &&
          !imageExtractionEnabled
        ) {
          logger.info(
            `Image extraction disabled via environment variable or request option for ${filename}`
          );
        }

        const prompt = await this.dynamicPromptManager.getPromptForCredit(
          credit,
          authToken
        );

        const templateFieldSchema = this.buildTemplateFieldSchema(
          credit,
          filename
        );
        const compositePrompt = `${prompt}\n\n${templateFieldSchema}`;

        logger.info(`Using prompt for credit: ${prompt}`);

        logger.info(`Retrieved prompt for credit: ${credit}`, {
          metadata: {
            service: "ocr-controller",
            credit,
            promptLength: prompt ? prompt.length : 0,
            timestamp: new Date().toISOString(),
          },
          credit,
          promptLength: prompt ? prompt.length : 0,
        });

        // Debug level logging for prompt content (useful for development)
        logger.debug(`Prompt content for ${credit}:`, {
          metadata: {
            service: "ocr-controller",
            credit,
            timestamp: new Date().toISOString(),
          },
          credit,
          prompt: prompt
            ? prompt.substring(0, 500) + (prompt.length > 500 ? "..." : "")
            : "No prompt found",
        });

        const analysis = await this.chatgptService.analyzeDocument(
          documentContent,
          compositePrompt,
          {
            credit,
            filename,
            apComments,
            enhancementFlags,
            ...options,
          }
        );

        results[filename] = {
          filename,
          credit,
          content: documentContent,
          analysis,
          extractedImages: extractedImages,
          imageCount: extractedImages.length,
          processedAt: new Date(),
        };

        currentFileIndex++;

        // Update progress after successful file processing
        if (jobId && totalFiles > 0) {
          const updatedProgress = Math.floor(
            5 +
              (creditIndex / totalCredits) * 85 +
              (currentFileIndex / creditFilesCount) * (85 / totalCredits)
          );

          // Update credit progress
          if (creditProgress && creditProgress[credit]) {
            creditProgress[credit].processedFiles = currentFileIndex;
            creditProgress[credit].progress = Math.floor(
              (currentFileIndex / creditFilesCount) * 100
            );
          }

          await this.updateJobStatus(jobId, "processing", updatedProgress, {
            stage: "processing_credits",
            subText: `Completed ${filename} for ${credit}. ${creditFilesCount - currentFileIndex} files remaining...`,
            totalFiles,
            processedFiles: startProcessedFiles + currentFileIndex,
            totalCredits,
            processedCredits: creditIndex,
            currentCredit: credit,
            creditProgress: { ...creditProgress },
          });
        }

        logger.info(`Successfully processed file: ${filename}`);
      } catch (error) {
        logger.error(`Failed to process file: ${filename}`, {
          message: error.message,
          stack: error.stack,
          code: error.code,
          status: error.status,
        });
        results[filename] = {
          filename,
          credit,
          error: error.message,
          processedAt: new Date(),
        };

        currentFileIndex++;

        // Update progress even on error to keep progress moving
        if (jobId && totalFiles > 0) {
          const updatedProgress = Math.floor(
            5 +
              (creditIndex / totalCredits) * 85 +
              (currentFileIndex / creditFilesCount) * (85 / totalCredits)
          );

          // Update credit progress on error
          if (creditProgress && creditProgress[credit]) {
            creditProgress[credit].processedFiles = currentFileIndex;
            creditProgress[credit].progress = Math.floor(
              (currentFileIndex / creditFilesCount) * 100
            );
          }

          await this.updateJobStatus(jobId, "processing", updatedProgress, {
            stage: "processing_credits",
            subText: `Error processing ${filename} for ${credit}. Continuing with next file...`,
            totalFiles,
            processedFiles: startProcessedFiles + currentFileIndex,
            totalCredits,
            processedCredits: creditIndex,
            currentCredit: credit,
            creditProgress: { ...creditProgress },
          });
        }
      }
    }

    return results;
  }

  async processExtractedImages(jobId, job) {
    const imageExtractionEnabled =
      process.env.ENABLE_IMAGE_EXTRACTION !== "false" &&
      job?.options?.enable_image_extraction !== false;

    if (!imageExtractionEnabled) {
      logger.info(
        `Image processing disabled via environment variable or request option for job ${jobId}`
      );
      return;
    }

    try {
      logger.info(
        `Processing ${job.totalExtractedImages} extracted images for job ${jobId}`
      );

      // Collect all extracted images from all credits
      const allImages = [];
      Object.keys(job.extractedImages).forEach((credit) => {
        const creditImages = job.extractedImages[credit] || [];
        allImages.push(...creditImages);
      });

      if (allImages.length === 0) {
        logger.info("No images to process");
        return;
      }

      // Update status to image processing
      await job.updateImageExtractionStatus("completed");
      await job.updateImageClassificationStatus("processing");

      await this.updateJobStatus(jobId, "processing", 85, {
        stage: "classifying_images",
        subText: `Classifying ${allImages.length} extracted images...`,
      });

      // Classify images
      const classifications =
        await this.imageClassificationService.classifyImages(allImages);

      // Update images with classifications
      let imageIndex = 0;
      Object.keys(job.extractedImages).forEach((credit) => {
        const creditImages = job.extractedImages[credit] || [];
        creditImages.forEach((image, idx) => {
          const classification = classifications[imageIndex];
          if (classification) {
            job.extractedImages[credit][idx] = {
              ...image,
              classification: classification.classification,
              confidence: classification.confidence,
              reasoning: classification.reasoning,
              leedRelevance: classification.leed_relevance,
              keyFeatures: classification.key_features,
              classifiedAt: classification.classifiedAt,
              modelUsed: classification.modelUsed,
            };
          }
          imageIndex++;
        });
      });

      // Mark the extractedImages field as modified for Mongoose to detect changes
      job.markModified("extractedImages");

      await job.updateImageClassificationStatus("completed");
      await job.save();

      await this.updateJobStatus(jobId, "processing", 87, {
        stage: "uploading_images",
        subText: `Uploading ${allImages.length} images to storage...`,
      });

      // Upload images to Azure (optional)
      if (
        process.env.AZURE_STORAGE_CONNECTION_STRING ||
        (process.env.AZURE_STORAGE_ACCOUNT_NAME &&
          process.env.AZURE_STORAGE_ACCOUNT_KEY)
      ) {
        try {
          const uploadResults = await this.imageStorageService.uploadImages(
            allImages,
            job.organizationId,
            job.projectId
          );

          // Update images with Azure URLs
          imageIndex = 0;
          Object.keys(job.extractedImages).forEach((credit) => {
            const creditImages = job.extractedImages[credit] || [];
            creditImages.forEach((image, idx) => {
              const uploadResult = uploadResults.results.find(
                (r) => r.imageId === image.imageId
              );
              if (uploadResult && uploadResult.success) {
                job.extractedImages[credit][idx].azureUrl =
                  uploadResult.uploadResult.azureUrl;
                job.extractedImages[credit][idx].blobName =
                  uploadResult.uploadResult.blobName;
                job.extractedImages[credit][idx].storageStatus =
                  "azure_uploaded";
              } else {
                job.extractedImages[credit][idx].storageStatus = "temp_only";
              }
            });
          });

          // Mark the extractedImages field as modified for Mongoose to detect changes
          job.markModified("extractedImages");

          await job.save();
          logger.info(
            `Successfully uploaded ${uploadResults.successful} out of ${uploadResults.total} images`
          );
        } catch (uploadError) {
          logger.error("Error uploading images to Azure:", uploadError);
          // Continue without Azure upload
        }
      }

      logger.info(
        `Successfully processed ${allImages.length} images for job ${jobId}`
      );
    } catch (error) {
      logger.error(
        `Error processing extracted images for job ${jobId}:`,
        error
      );
      await job.updateImageClassificationStatus("failed");
      await job.save();
      throw error;
    }
  }

  async getExtractionStatus(req, res) {
    try {
      const { jobId } = req.params;
      const { organizationId } = req.user;

      const job = await OcrJob.findOne({ jobId, organizationId });

      if (!job) {
        throw new CustomError(
          "OCR job not found",
          ErrorCodes.NOT_FOUND_ERROR,
          404,
          {
            jobId,
          }
        );
      }

      const response = {
        success: true,
        data: {
          jobId: job.jobId,
          status: job.status,
          progress: {
            percentage: job.progress || 0,
            stage:
              job.stage ||
              (job.status === "completed"
                ? "completed"
                : job.status === "failed"
                  ? "failed"
                  : "processing"),
            subText: job.subText || `Status: ${job.status}`,
            totalFiles: job.totalFiles || 0,
            processedFiles: job.processedFiles || 0,
            // Enhanced credit progress information
            totalCredits: job.totalCredits || 0,
            processedCredits: job.processedCredits || 0,
            currentCredit: job.currentCredit || null,
            creditProgress: job.creditProgress || {},
          },
          createdAt: job.createdAt,
          startedAt: job.startedAt,
          completedAt: job.completedAt,
          estimatedCompletion: job.estimatedCompletion,
          error: job.error,
          documents_generation_status: job.documents_generation_status,
        },
      };

      if (job.status === "completed" && job.results) {
        response.data.results = job.results;
      }

      // Include extracted images data for debugging
      if (job.extractedImages) {
        response.data.extractedImages = job.extractedImages;
      }
      if (job.totalExtractedImages !== undefined) {
        response.data.totalExtractedImages = job.totalExtractedImages;
      }
      if (job.imageExtractionStatus) {
        response.data.imageExtractionStatus = job.imageExtractionStatus;
      }

      if (job.documents) {
        // Filter out buffer data and undefined entries from documents
        const filteredDocuments = {};

        Object.keys(job.documents).forEach((category) => {
          if (
            job.documents[category] &&
            typeof job.documents[category] === "object"
          ) {
            filteredDocuments[category] = {};
            Object.keys(job.documents[category]).forEach((subCategory) => {
              if (Array.isArray(job.documents[category][subCategory])) {
                filteredDocuments[category][subCategory] = job.documents[
                  category
                ][subCategory]
                  .filter((doc) => {
                    return (
                      doc &&
                      doc.filename !== undefined &&
                      doc.filename !== "undefined" &&
                      doc.filename !== "undefined.docx" &&
                      doc.filename !== null &&
                      typeof doc.filename === "string" &&
                      doc.filename.trim() !== ""
                    );
                  })
                  .map((doc) => ({
                    type: doc.type,
                    filename: doc.filename,
                    url: doc.url,
                    download_url: doc.download_url,
                    size: doc.size,
                    mimeType: doc.mimeType,
                    // Exclude buffer data from response
                  }));
              }
            });
          }
        });

        response.data.documents = filteredDocuments;
      }

      res.json(response);
    } catch (error) {
      logger.error("Error getting OCR status:", error);
      throw error;
    }
  }

  async cancelExtraction(req, res) {
    try {
      const { jobId } = req.params;
      const { organizationId, userId } = req.user;

      logger.info(`Cancelling OCR extraction job: ${jobId}`, {
        jobId,
        userId,
        organizationId,
      });

      // Find the job
      const job = await OcrJob.findOne({ jobId, organizationId });

      if (!job) {
        throw new CustomError(
          "OCR job not found",
          ErrorCodes.NOT_FOUND_ERROR,
          404,
          {
            jobId,
          }
        );
      }

      // Check if job can be cancelled
      if (job.status === "completed") {
        return res.status(400).json({
          success: false,
          error: {
            message: "Cannot cancel completed job",
            code: "JOB_ALREADY_COMPLETED",
          },
        });
      }

      if (job.status === "failed") {
        return res.status(400).json({
          success: false,
          error: {
            message: "Cannot cancel failed job",
            code: "JOB_ALREADY_FAILED",
          },
        });
      }

      if (job.status === "cancelled") {
        return res.status(400).json({
          success: false,
          error: {
            message: "Job is already cancelled",
            code: "JOB_ALREADY_CANCELLED",
          },
        });
      }

      // Update job status to cancelled
      await OcrJob.findOneAndUpdate(
        { jobId, organizationId },
        {
          status: "cancelled",
          completedAt: new Date(),
          error: "Job cancelled by user",
          progress: job.progress || 0,
          stage: "cancelled",
          subText: "Job cancelled by user",
        },
        { new: true }
      );

      // Close any active streams for this job
      if (this.activeStreams.has(jobId)) {
        try {
          const sendUpdate = this.activeStreams.get(jobId);
          sendUpdate({
            status: "cancelled",
            progress: {
              percentage: job.progress || 0,
              stage: "cancelled",
              subText: "Job cancelled by user",
            },
            jobId,
            error: "Job cancelled by user",
          });
        } catch (streamError) {
          logger.warn(
            `Failed to send cancellation update to stream: ${jobId}`,
            {
              error: streamError.message,
            }
          );
        }
        this.activeStreams.delete(jobId);
      }

      // Publish cancellation event
      try {
        await publishEvent("ocr.job.cancelled", {
          jobId,
          organizationId,
          userId,
          cancelledAt: new Date(),
          reason: "User cancelled",
        });
      } catch (eventError) {
        logger.warn(`Failed to publish cancellation event for job: ${jobId}`, {
          error: eventError.message,
        });
      }

      logger.info(`OCR extraction job cancelled successfully: ${jobId}`, {
        jobId,
        userId,
        organizationId,
      });

      res.json({
        success: true,
        message: "OCR extraction job cancelled successfully",
        data: {
          jobId,
          status: "cancelled",
          cancelledAt: new Date(),
        },
      });
    } catch (error) {
      logger.error("Error cancelling OCR extraction:", error);
      throw error;
    }
  }

  async streamExtractionProgress(req, res) {
    try {
      const { jobId } = req.params;
      const { organizationId } = req.user;

      const job = await OcrJob.findOne({ jobId, organizationId });

      if (!job) {
        return res.status(404).json({
          success: false,
          error: { message: "Job not found", code: "JOB_NOT_FOUND" },
        });
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Cache-Control",
      });

      const sendUpdate = (data) => {
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      this.activeStreams.set(jobId, sendUpdate);

      const initialStatus = await OcrJob.findOne({ jobId, organizationId });
      sendUpdate({
        jobId: initialStatus.jobId,
        status: initialStatus.status,
        progress: initialStatus.progress || 0,
        timestamp: new Date().toISOString(),
      });

      req.on("close", () => {
        this.activeStreams.delete(jobId);
        logger.info(`Stream closed for job: ${jobId}`);
      });
    } catch (error) {
      logger.error("Error setting up progress stream:", error);
      res.status(500).json({
        success: false,
        error: { message: "Failed to setup progress stream" },
      });
    }
  }

  async updateJobStatus(jobId, status, progress = null, additionalData = {}) {
    try {
      const updateData = {
        status,
        ...additionalData,
      };

      if (progress !== null) {
        updateData.progress = progress;
      }

      // Save stage and subText if provided
      if (additionalData.stage) {
        updateData.stage = additionalData.stage;
      }
      if (additionalData.subText) {
        updateData.subText = additionalData.subText;
      }
      if (additionalData.totalFiles !== undefined) {
        updateData.totalFiles = additionalData.totalFiles;
      }
      if (additionalData.processedFiles !== undefined) {
        updateData.processedFiles = additionalData.processedFiles;
      }
      // Enhanced credit progress fields
      if (additionalData.totalCredits !== undefined) {
        updateData.totalCredits = additionalData.totalCredits;
      }
      if (additionalData.processedCredits !== undefined) {
        updateData.processedCredits = additionalData.processedCredits;
      }
      if (additionalData.currentCredit !== undefined) {
        updateData.currentCredit = additionalData.currentCredit;
      }
      if (additionalData.creditProgress) {
        updateData.creditProgress = additionalData.creditProgress;
      }

      if (status === "processing" && !additionalData.startedAt) {
        updateData.startedAt = new Date();
      }

      await OcrJob.findOneAndUpdate({ jobId }, updateData);

      // Prepare streaming data with enhanced credit progress
      const streamData = {
        jobId,
        status,
        progress: {
          percentage: progress || 0,
          stage: additionalData.stage || status,
          subText: additionalData.subText || `Status: ${status}`,
          totalFiles: additionalData.totalFiles || 0,
          processedFiles: additionalData.processedFiles || 0,
          totalCredits: additionalData.totalCredits || 0,
          processedCredits: additionalData.processedCredits || 0,
          currentCredit: additionalData.currentCredit || null,
          creditProgress: additionalData.creditProgress || {},
        },
        timestamp: new Date().toISOString(),
      };

      if (this.activeStreams.has(jobId)) {
        const sendUpdate = this.activeStreams.get(jobId);
        sendUpdate(streamData);
      }

      await redis.publish(`ocr:progress:${jobId}`, JSON.stringify(streamData));
    } catch (error) {
      logger.error(`Failed to update job status for ${jobId}:`, {
        message: error.message,
        stack: error.stack,
        code: error.code,
        name: error.name,
      });
    }
  }

  calculateEstimatedCompletion(files) {
    let totalFiles = 0;

    Object.values(files).forEach((creditFiles) => {
      totalFiles += Object.keys(creditFiles).length;
    });

    const estimatedMinutesPerFile = 2;
    const estimatedMinutes = totalFiles * estimatedMinutesPerFile;

    return new Date(Date.now() + estimatedMinutes * 60 * 1000).toISOString();
  }

  async getServiceStatus(req, res) {
    try {
      const checks = {
        chatgpt: false,
        documentProcessor: false,
        dynamicPrompts: false,
      };

      // Test ChatGPT service
      try {
        if (this.chatgptService.isConfigured()) {
          checks.chatgpt = true;
        }
      } catch (error) {
        logger.warn("ChatGPT service check failed:", error);
      }

      // Test document processor
      try {
        checks.documentProcessor = this.documentProcessor !== null;
      } catch (error) {
        logger.warn("Document processor check failed:", error);
      }

      // Test dynamic prompts
      try {
        const testToken = req.headers.authorization?.replace("Bearer ", "");
        if (testToken) {
          const testPrompt = await this.dynamicPromptManager.getPromptForCredit(
            "IEQCR3",
            testToken
          );
          checks.dynamicPrompts = testPrompt !== null && testPrompt.length > 0;
        }
      } catch (error) {
        logger.warn("Dynamic prompts check failed:", error);
      }

      res.json({
        success: true,
        data: {
          status: "operational",
          checks,
          timestamp: new Date(),
          cacheSize: this.dynamicPromptManager.getCacheSize(),
        },
      });
    } catch (error) {
      logger.error("Service status check failed:", error);
      res.status(500).json({
        success: false,
        error: {
          message: "Service status check failed",
          details: error.message,
        },
      });
    }
  }

  async sendDocumentsEmail(req, res) {
    try {
      const startTime = Date.now();
      const correlationId = uuidv4();

      logger.info("📧 Document email request initiated", {
        correlationId,
        requestBody: req.body,
        userId: req.user?.userId,
        organizationId: req.user?.organizationId,
        timestamp: new Date().toISOString(),
      });

      const { jobId, to, cc = [], subject, message } = req.body;
      const { userId, organizationId } = req.user;

      // Validate required fields
      if (!jobId) {
        logger.error("❌ Missing required field: jobId", { correlationId });
        return res.status(400).json({
          success: false,
          error: {
            message: "Job ID is required",
            code: 400,
          },
        });
      }

      if (!to || (Array.isArray(to) && to.length === 0)) {
        logger.error("❌ Missing or empty required field: to", {
          correlationId,
          to,
        });
        return res.status(400).json({
          success: false,
          error: {
            message: "Recipient email(s) are required",
            code: 400,
          },
        });
      }

      // Normalize email fields to arrays for consistent processing
      const normalizedTo = Array.isArray(to) ? to : [to];
      const normalizedCc = Array.isArray(cc) ? cc : cc ? [cc] : [];

      // Validate email formats
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalidToEmails = normalizedTo.filter(
        (email) => !emailRegex.test(email)
      );
      const invalidCcEmails = normalizedCc.filter(
        (email) => !emailRegex.test(email)
      );

      if (invalidToEmails.length > 0) {
        logger.error("❌ Invalid recipient email format(s)", {
          correlationId,
          invalidEmails: invalidToEmails,
        });
        return res.status(400).json({
          success: false,
          error: {
            message: `Invalid recipient email format(s): ${invalidToEmails.join(
              ", "
            )}`,
            code: 400,
          },
        });
      }

      if (invalidCcEmails.length > 0) {
        logger.error("❌ Invalid CC email format(s)", {
          correlationId,
          invalidEmails: invalidCcEmails,
        });
        return res.status(400).json({
          success: false,
          error: {
            message: `Invalid CC email format(s): ${invalidCcEmails.join(
              ", "
            )}`,
            code: 400,
          },
        });
      }

      logger.info("📧 Email validation completed", {
        correlationId,
        jobId,
        userId,
        organizationId,
        recipientCount: normalizedTo.length,
        ccCount: normalizedCc.length,
        subject,
        messageLength: message?.length || 0,
      });

      // Fetch the OCR job to get documents
      logger.info("🔍 Fetching OCR job", { correlationId, jobId });

      const ocrJob = await OcrJob.findOne({
        jobId,
        $or: [{ userId }, { organizationId }],
      });

      if (!ocrJob) {
        logger.error("❌ OCR job not found or access denied", {
          correlationId,
          jobId,
          userId,
          organizationId,
        });
        return res.status(404).json({
          success: false,
          error: {
            message: "OCR job not found or access denied",
            code: 404,
          },
        });
      }

      logger.info("✅ OCR job found", {
        correlationId,
        jobId,
        projectId: ocrJob.projectId,
        documentCount: Object.keys(ocrJob.documents || {}).length,
        jobStatus: ocrJob.status,
        documentsGenerationStatus: ocrJob.documents_generation_status,
      });

      // Check if documents are available and generation is complete
      if (!ocrJob.documents || Object.keys(ocrJob.documents).length === 0) {
        logger.error("❌ No documents available for OCR job", {
          correlationId,
          jobId,
          projectId: ocrJob.projectId,
          documents: ocrJob.documents,
        });
        return res.status(400).json({
          success: false,
          error: {
            message:
              "No documents available for this job. Please ensure document generation is complete.",
            code: 400,
          },
        });
      }

      if (ocrJob.documents_generation_status !== "completed") {
        logger.error("❌ Document generation not completed", {
          correlationId,
          jobId,
          projectId: ocrJob.projectId,
          documentsGenerationStatus: ocrJob.documents_generation_status,
        });
        return res.status(400).json({
          success: false,
          error: {
            message:
              "Document generation is not yet complete. Please wait for the process to finish.",
            code: 400,
          },
        });
      }

      const documentCount = Object.keys(ocrJob.documents).length;
      logger.info("📄 Documents validation completed", {
        correlationId,
        documentCount,
        documentTypes: Object.keys(ocrJob.documents),
        documentsGenerationStatus: ocrJob.documents_generation_status,
      });

      // Get all documents organized by category and credit
      const { documents, totalFileCount } = this.flattenDocumentStructure(
        ocrJob.documents
      );

      // Prepare email data for notification service
      const emailData = {
        type: "document_sharing",
        to: normalizedTo.map((email) => email),
        cc: normalizedCc.map((email) => email),
        subject:
          subject ||
          `Your GREEN AI documents are ready - Job ${jobId.slice(0, 8)}`,
        template: "document-sharing",
        data: {
          projectName: ocrJob.projectId || "LEED Analysis",
          projectType: "LEED Analysis",
          projectDescription: "Generated LEED analysis documents",
          message:
            message ||
            "Your GREEN AI documents have been successfully generated and are ready for review.",
          documents,
          jobId: ocrJob.jobId,
          projectId: ocrJob.projectId,
          organizationId: ocrJob.organizationId,
          organizationName: ocrJob.organizationId,
          supportEmail: "support@leed-ai.com",
          platformName: "GREEN AI Platform",
          totalFiles: totalFileCount,
          jobStatus: ocrJob.status,
          documentsGenerationStatus: ocrJob.documents_generation_status,
          processingCompletedAt: ocrJob.updatedAt || ocrJob.createdAt,
          leedScore: ocrJob.result?.leedAnalysis?.overallScore || 0,
          completionPercentage:
            ocrJob.result?.leedAnalysis?.completionPercentage || 0,
        },
        priority: "high",
        category: "document_sharing",
        tags: ["documents", "project", "leed", "ocr"],
        metadata: {
          service: "ocr-service",
          jobId: ocrJob.jobId,
          projectId: ocrJob.projectId,
          correlationId,
          documentCount: documents.length,
          totalFileCount,
          requestTimestamp: new Date().toISOString(),
          processingTime: Date.now() - startTime,
          ocrJobStatus: ocrJob.status,
          documentsGenerationStatus: ocrJob.documents_generation_status,
        },
      };

      logger.info("📧 Email data prepared", {
        correlationId,
        template: emailData.template,
        recipientCount: emailData.to.length,
        ccCount: emailData.cc.length,
        subject: emailData.subject,
        documentCount: emailData.metadata.documentCount,
        totalFileCount: emailData.metadata.totalFileCount,
        priority: emailData.priority,
        category: emailData.category,
        type: emailData.type,
      });

      // Send email via notification service using event bus
      try {
        logger.info("🚀 Publishing email event to notification service", {
          correlationId,
          eventType: "notification.email.send.requested",
        });

        await publishEvent("notification.email.send.requested", emailData);

        const totalProcessingTime = Date.now() - startTime;
        logger.info("✅ Document email request published successfully", {
          correlationId,
          eventPublished: true,
          totalProcessingTime,
          emailData: {
            jobId: emailData.metadata.jobId,
            projectId: emailData.metadata.projectId,
            recipientCount: emailData.to.length,
            ccCount: emailData.cc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
            template: emailData.template,
            priority: emailData.priority,
            category: emailData.category,
            type: emailData.type,
          },
        });

        res.status(200).json({
          success: true,
          message: "Document email request sent successfully",
          data: {
            jobId: ocrJob.jobId,
            projectId: ocrJob.projectId,
            recipientCount: normalizedTo.length,
            ccCount: normalizedCc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
            correlationId,
            estimatedDeliveryTime: "2-5 minutes",
            processingTime: `${totalProcessingTime}ms`,
            documentsGenerationStatus: ocrJob.documents_generation_status,
            leedScore: ocrJob.result?.leedAnalysis?.overallScore || 0,
            completionPercentage:
              ocrJob.result?.leedAnalysis?.completionPercentage || 0,
          },
        });
      } catch (eventError) {
        const totalProcessingTime = Date.now() - startTime;
        logger.error("❌ Failed to publish document email event", {
          correlationId,
          error: eventError.message,
          stack: eventError.stack,
          totalProcessingTime,
          emailData: {
            jobId: emailData.metadata.jobId,
            projectId: emailData.metadata.projectId,
            recipientCount: emailData.to.length,
            ccCount: emailData.cc.length,
            documentCount: emailData.metadata.documentCount,
            totalFileCount: emailData.metadata.totalFileCount,
          },
        });

        return res.status(500).json({
          success: false,
          error: {
            message:
              "Failed to send document email request. Please try again later.",
            code: 500,
          },
        });
      }
    } catch (error) {
      logger.error("❌ Document email request failed with unexpected error", {
        error: error.message,
        stack: error.stack,
        requestBody: req.body,
        userId: req.user?.userId,
        organizationId: req.user?.organizationId,
        timestamp: new Date().toISOString(),
      });

      res.status(500).json({
        success: false,
        error: {
          message: "An unexpected error occurred while processing your request",
          code: 500,
        },
      });
    }
  }

  flattenDocumentStructure(documents) {
    if (!documents || typeof documents !== "object") {
      return { documents: [], totalFileCount: 0, categories: [] };
    }

    const flattenedDocuments = [];
    let totalFileCount = 0;
    const categories = [];

    Object.entries(documents).forEach(([categoryKey, categoryData]) => {
      if (categoryData && typeof categoryData === "object") {
        Object.entries(categoryData).forEach(([creditKey, creditData]) => {
          if (creditData && typeof creditData === "object") {
            Object.entries(creditData).forEach(([docType, files]) => {
              if (Array.isArray(files)) {
                files.forEach((file) => {
                  flattenedDocuments.push({
                    category: categoryKey,
                    credit: creditKey,
                    type: docType,
                    name: file.filename || file.name || "Unknown Document",
                    url: file.download_url || file.url,
                    size: file.size || "Unknown",
                    format: file.format || "PDF",
                    generated_at: file.generated_at || new Date().toISOString(),
                  });
                  totalFileCount++;
                });
              }
            });
          }
        });
        categories.push(categoryKey);
      }
    });

    return {
      documents: flattenedDocuments,
      totalFileCount,
      categories: [...new Set(categories)],
    };
  }

  async generateDocuments(req, res) {
    try {
      const { jobId, projectId: routeProjectId } = req.params;
      const { organizationId, userId } = req.user;
      const authToken =
        req.headers.authorization?.replace("Bearer ", "") || null;

      logger.info(`Generating documents for job: ${jobId}`, {
        jobId,
        userId,
        organizationId,
        routeProjectId,
      });

      // Get the completed OCR job
      const ocrJob = await OcrJob.findOne({ jobId });
      if (!ocrJob) {
        return res.status(404).json({
          success: false,
          error: {
            message: "OCR job not found",
            code: "JOB_NOT_FOUND",
          },
        });
      }

      // Use project ID from route if provided, otherwise use job's project ID
      const effectiveProjectId = routeProjectId || ocrJob.projectId;

      // Validate project ID
      if (!effectiveProjectId) {
        return res.status(400).json({
          success: false,
          error: {
            message: "Project ID is required for document generation",
            code: "MISSING_PROJECT_ID",
          },
        });
      }

      // Check if job belongs to the requesting organization
      if (ocrJob.organizationId !== organizationId) {
        return res.status(403).json({
          success: false,
          error: {
            message: "Access denied to this job",
            code: "ACCESS_DENIED",
          },
        });
      }

      // Check if job is completed
      if (ocrJob.status !== "completed") {
        return res.status(400).json({
          success: false,
          error: {
            message: "Cannot generate documents for incomplete job",
            code: "JOB_NOT_COMPLETED",
          },
        });
      }

      // Check if job has results
      if (!ocrJob.results) {
        return res.status(400).json({
          success: false,
          error: {
            message: "No results available for document generation",
            code: "NO_RESULTS",
          },
        });
      }

      // Set document generation status to processing
      ocrJob.documents_generation_status = "processing";
      await ocrJob.save();

      // Notify status update
      await redis.publish(
        `ocr:progress:${jobId}`,
        JSON.stringify({
          status: ocrJob.status,
          progress: ocrJob.progress,
          documents_generation_status: "processing",
          jobId,
          createdAt: ocrJob.createdAt,
          startedAt: ocrJob.startedAt,
          completedAt: ocrJob.completedAt,
          results: ocrJob.results,
        })
      );

      // Generate documents asynchronously
      this.processDocumentGeneration(
        jobId,
        ocrJob,
        authToken,
        effectiveProjectId
      ).catch((error) => {
        logger.error(`Document generation failed for job ${jobId}:`, error);
      });

      res.json({
        success: true,
        message: "Document generation started",
        data: {
          jobId,
          status: "processing",
          documents_generation_status: "processing",
        },
      });
    } catch (error) {
      logger.error("Failed to initiate document generation:", {
        message: error.message,
        stack: error.stack,
        jobId: req.params.jobId,
      });

      return res.status(500).json({
        success: false,
        error: {
          message: "Failed to initiate document generation",
          code: "DOCUMENT_GENERATION_ERROR",
        },
      });
    }
  }

  async processDocumentGeneration(
    jobId,
    ocrJob,
    authToken,
    effectiveProjectId = null
  ) {
    try {
      logger.info(`Processing document generation for job: ${jobId}`);

      // Use the effective project ID if provided, otherwise fall back to job's project ID
      const projectId = effectiveProjectId || ocrJob.projectId;

      // Fetch real project information from project service
      let projectInfo = {
        projectName: "LEED Project",
        projectNumber: "N/A",
        projectType: "Schools",
        projectLocation: "N/A",
        projectSize: "N/A",
        owner: "TBD",
        architect: "TBD",
        contractor: "TBD",
      };

      if (projectId && authToken) {
        try {
          logger.info(`Fetching project data for ID: ${projectId}`);
          const axios = require("axios");
          const projectServiceUrl =
            process.env.PROJECT_SERVICE_URL || "http://project-service:3003";

          const response = await axios.get(
            `${projectServiceUrl}/projects/${projectId}`,
            {
              headers: {
                Authorization: `Bearer ${authToken}`,
                "Content-Type": "application/json",
              },
              timeout: 5000,
            }
          );

          if (
            response.data &&
            response.data.success &&
            response.data.data &&
            response.data.data.project
          ) {
            const project = response.data.data.project;
            logger.info(`Successfully fetched project data: ${project.name}`);

            projectInfo = {
              projectName: project.name || projectInfo.projectName,
              projectNumber:
                project.projectNumber ||
                project.projectId ||
                projectInfo.projectNumber,
              projectType:
                project.typology || project.type || projectInfo.projectType,
              projectLocation:
                project.projectOwner?.address ||
                project.location ||
                project.address ||
                projectInfo.projectLocation,
              projectSize: project.builtUpArea
                ? `${project.builtUpArea} sq ft`
                : projectInfo.projectSize,
              owner:
                project.projectOwner?.name ||
                project.owner ||
                projectInfo.owner,
              architect:
                project.architect ||
                project.architectName ||
                projectInfo.architect,
              contractor:
                project.contractor ||
                project.contractorName ||
                projectInfo.contractor,
            };
          }
        } catch (apiError) {
          logger.warn(`Failed to fetch project data: ${apiError.message}`);
          // Continue with fallback values
        }
      }

      const jobContext = {
        jobId,
        projectId,
        organizationId: ocrJob.organizationId,
        credits: ocrJob.credits,
        files: ocrJob.files,
        projectName: projectInfo.projectName,
        projectNumber: projectInfo.projectNumber,
        projectType: projectInfo.projectType,
        projectLocation: projectInfo.projectLocation,
        projectSize: projectInfo.projectSize,
        owner: projectInfo.owner,
        architect: projectInfo.architect,
        contractor: projectInfo.contractor,
        authToken: authToken,
        // Include extracted images information
        extractedImages: ocrJob.extractedImages || {},
        totalExtractedImages: ocrJob.totalExtractedImages || 0,
        imageExtractionStatus: ocrJob.imageExtractionStatus,
        imageClassificationStatus: ocrJob.imageClassificationStatus,
      };

      logger.info(`Using project context for document generation:`, {
        projectName: jobContext.projectName,
        projectType: jobContext.projectType,
        projectLocation: jobContext.projectLocation,
      });

      const documents = await this.reportGenerator.generateDocuments(
        ocrJob.results,
        jobContext
      );

      logger.info(`Document generation completed for job: ${jobId}`, {
        totalCredits: Object.keys(documents).length,
        documentTypes: Object.keys(documents).map((credit) => ({
          credit,
          documentCount: {
            gaps: documents[credit]?.gaps?.length || 0,
            suggestions: documents[credit]?.suggestions?.length || 0,
            submissions: documents[credit]?.submissions?.length || 0,
            scorecards: documents[credit]?.scorecard?.length || 0,
          },
        })),
      });

      // Add download URLs to each document for frontend access
      try {
        this.addDownloadUrlsToDocuments(documents, jobId);

        logger.info(`Document URLs generated for job: ${jobId}`);
      } catch (urlError) {
        logger.warn(`URL generation failed for job ${jobId}:`, {
          message: urlError.message,
        });
        // Continue with original documents even if URL generation fails
      }

      // Update job with generated documents - with retry logic for MongoDB stability
      let saveSuccess = false;
      let saveAttempts = 0;
      const maxSaveAttempts = 3;

      while (!saveSuccess && saveAttempts < maxSaveAttempts) {
        saveAttempts++;
        try {
          // Filter out buffer data before storing documents
          const documentsForStorage = {};
          Object.keys(documents).forEach((category) => {
            if (
              documents[category] &&
              typeof documents[category] === "object"
            ) {
              documentsForStorage[category] = {};
              Object.keys(documents[category]).forEach((subCategory) => {
                if (Array.isArray(documents[category][subCategory])) {
                  documentsForStorage[category][subCategory] = documents[
                    category
                  ][subCategory].map((doc) => ({
                    type: doc.type,
                    filename: doc.filename,
                    url: doc.url,
                    download_url: doc.download_url,
                    size: doc.size,
                    mimeType: doc.mimeType,
                    // Exclude buffer from storage
                  }));
                }
              });
            }
          });

          ocrJob.documents = documentsForStorage;
          ocrJob.documents_generation_status = "completed";
          await ocrJob.save();
          saveSuccess = true;
          logger.info(
            `Successfully saved job documents (attempt ${saveAttempts})`
          );
        } catch (saveError) {
          logger.warn(
            `Failed to save job documents (attempt ${saveAttempts}/${maxSaveAttempts}):`,
            {
              message: saveError.message,
            }
          );

          if (saveAttempts >= maxSaveAttempts) {
            throw saveError;
          }

          // Wait before retry with exponential backoff
          const delayMs = Math.min(1000 * Math.pow(2, saveAttempts - 1), 5000);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }

      // Update credit scores via event bus
      try {
        logger.info(
          `Publishing credit score update event for project: ${ocrJob.projectId}`
        );

        // Extract credit scores from the generated scorecard data
        const scorecardData = documents.scorecard || {};
        const creditScores = this.extractCreditScoresFromDocuments(
          documents,
          ocrJob.results
        );

        if (Object.keys(creditScores).length > 0) {
          // Transform credit scores to scorecard format
          const scorecard = this.transformCreditScoresToScorecard(creditScores);

          // Publish PROJECT_SCORE_UPDATED event
          await publishEvent(PROJECT_EVENTS.PROJECT_SCORE_UPDATED, {
            projectId: ocrJob.projectId,
            scorecard: scorecard,
            lastAnalyzedAt: new Date().toISOString(),
            metadata: {
              jobId: jobId,
              documentsGenerated: Object.keys(documents).length,
              creditsAnalyzed: Object.keys(creditScores).length,
              source: "ocr-service",
              userId: ocrJob.userId,
              organizationId: ocrJob.organizationId,
            },
          });

          logger.info(
            `Credit score update event published for project: ${ocrJob.projectId}`,
            {
              creditsAnalyzed: Object.keys(creditScores).length,
              eventType: PROJECT_EVENTS.PROJECT_SCORE_UPDATED,
            }
          );

          // Also publish analysis completion event
          await publishEvent(PROJECT_EVENTS.PROJECT_ANALYSIS_COMPLETED, {
            projectId: ocrJob.projectId,
            status: "completed",
            completedAt: new Date().toISOString(),
            summary: {
              documentsGenerated: Object.keys(documents).length,
              creditsAnalyzed: Object.keys(creditScores).length,
              totalFiles: ocrJob.files?.length || 0,
              processingTime: Date.now() - new Date(ocrJob.createdAt).getTime(),
            },
            metadata: {
              jobId: jobId,
              source: "ocr-service",
              userId: ocrJob.userId,
              organizationId: ocrJob.organizationId,
            },
          });

          logger.info(
            `Analysis completion event published for project: ${ocrJob.projectId}`
          );
        } else {
          logger.warn(
            `No credit scores found to update for project: ${ocrJob.projectId}`
          );
        }
      } catch (creditUpdateError) {
        logger.warn(
          `Failed to update credit scores for project ${ocrJob.projectId}:`,
          {
            message: creditUpdateError.message,
            stack: creditUpdateError.stack,
          }
        );
        // Don't fail the entire process if credit updates fail
      }

      // Notify completion
      await redis.publish(
        `ocr:progress:${jobId}`,
        JSON.stringify({
          status: ocrJob.status,
          progress: ocrJob.progress,
          documents_generation_status: "completed",
          documents: documents,
          jobId,
          createdAt: ocrJob.createdAt,
          startedAt: ocrJob.startedAt,
          completedAt: ocrJob.completedAt,
          results: ocrJob.results,
        })
      );

      logger.info(`Document generation completed for job: ${jobId}`, {
        documentCount: Object.keys(documents).length,
      });

      // Cleanup extracted images after successful document generation
      const imageExtractionEnabled =
        process.env.ENABLE_IMAGE_EXTRACTION !== "false" &&
        ocrJob?.options?.enable_image_extraction !== false;
      if (imageExtractionEnabled) {
        await this.cleanupExtractedImages(jobId, ocrJob);
      }
    } catch (error) {
      logger.error(`Document generation failed for job ${jobId}:`, {
        message: error.message,
        stack: error.stack,
      });

      // Update job with failure status
      ocrJob.documents_generation_status = "failed";
      ocrJob.error = JSON.stringify({
        message: error.message,
        code: "DOCUMENT_GENERATION_FAILED",
        timestamp: new Date(),
      });
      await ocrJob.save();

      // Notify failure
      await redis.publish(
        `ocr:progress:${jobId}`,
        JSON.stringify({
          status: ocrJob.status,
          progress: ocrJob.progress,
          documents_generation_status: "failed",
          error: ocrJob.error,
          jobId,
          createdAt: ocrJob.createdAt,
          startedAt: ocrJob.startedAt,
          completedAt: ocrJob.completedAt,
          results: ocrJob.results,
        })
      );
    }
  }

  addDownloadUrlsToDocuments(documents, jobId) {
    // Add download URLs to each document for frontend access
    Object.keys(documents).forEach((creditKey) => {
      const creditDocuments = documents[creditKey];

      Object.keys(creditDocuments).forEach((docType) => {
        if (Array.isArray(creditDocuments[docType])) {
          creditDocuments[docType].forEach((doc) => {
            // Add URL for downloading the document content
            // If document has documentId, use document service endpoint
            if (doc.documentId) {
              doc.url = `${
                process.env.API_GATEWAY_URL || "http://localhost:3000"
              }/api/documents/${doc.documentId}/download`;
              doc.download_url = doc.url;
            } else {
              // Fallback to OCR service endpoint for legacy documents
              doc.url = `${
                process.env.BASE_URL || "http://localhost:3000"
              }/api/ocr/download-document/${jobId}/${creditKey}/${docType}/${encodeURIComponent(
                doc.filename || doc.name
              )}`;
              doc.download_url = doc.url;
            }

            // Add file size estimation
            if (typeof doc.content === "string") {
              doc.size = Buffer.byteLength(doc.content, "utf8");
            } else if (typeof doc.content === "object") {
              doc.size = Buffer.byteLength(JSON.stringify(doc.content), "utf8");
            }

            // Add MIME type
            if (doc.filename && doc.filename.endsWith(".md")) {
              doc.mimeType = "text/markdown";
            } else {
              doc.mimeType = "text/plain";
            }
          });
        }
      });
    });
  }

  async downloadDocument(req, res) {
    try {
      const { jobId, creditKey, docType, filename } = req.params;

      logger.info(`Document download requested:`, {
        jobId,
        creditKey,
        docType,
        filename,
      });

      // Get the job
      const ocrJob = await OcrJob.findOne({ jobId });
      if (!ocrJob) {
        return res.status(404).json({
          success: false,
          error: "Job not found",
        });
      }

      // Find the document
      const documents = ocrJob.documents;
      if (
        !documents ||
        !documents[creditKey] ||
        !documents[creditKey][docType]
      ) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      const docArray = documents[creditKey][docType];
      const document = docArray.find(
        (doc) => (doc.filename || doc.name) === decodeURIComponent(filename)
      );

      if (!document) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      // Check if this document has a PDF URL (prioritize PDF over other formats)
      if (document.pdf_url) {
        logger.info(`Redirecting to PDF URL for ${filename}`, {
          jobId,
          creditKey,
          docType,
          pdf_url: document.pdf_url,
        });
        return res.redirect(document.pdf_url);
      }

      // Check if this document has an Azure URL
      if (document.url && document.url.includes("blob.core.windows.net")) {
        // Redirect to Azure blob URL for direct download
        return res.redirect(document.url);
      }

      // Handle local content
      let content = "";
      let contentType = "text/plain";
      let downloadFilename = decodeURIComponent(filename);

      if (typeof document.content === "string") {
        content = document.content;
        contentType = filename.endsWith(".md")
          ? "text/markdown"
          : filename.endsWith(".html")
            ? "text/html"
            : "text/plain";
      } else if (typeof document.content === "object") {
        // Format structured content as markdown
        content = this.formatStructuredContentAsMarkdown(
          document.content,
          document.name
        );
        contentType = "text/markdown";
        if (!downloadFilename.endsWith(".md")) {
          downloadFilename = downloadFilename.replace(/\.[^/.]+$/, "") + ".md";
        }
      } else {
        content = JSON.stringify(document.content, null, 2);
        contentType = "application/json";
      }

      // Set headers for download
      res.setHeader("Content-Type", contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${downloadFilename}"`
      );
      res.setHeader("Content-Length", Buffer.byteLength(content, "utf8"));

      res.send(content);
    } catch (error) {
      logger.error("Document download failed:", error);
      res.status(500).json({
        success: false,
        error: "Download failed",
        message: error.message,
      });
    }
  }

  formatStructuredContentAsMarkdown(content, title) {
    let markdown = `# ${title}

`;

    if (content.summary) {
      markdown += `## Summary
${content.summary}

`;
    }

    if (content.gapAnalysis) {
      markdown += `## Gap Analysis
${content.gapAnalysis}

`;
    }

    if (content.recommendations) {
      markdown += `## Recommendations
${content.recommendations}

`;
    }

    if (content.scoreCard) {
      markdown += `## Score Card
${content.scoreCard}

`;
    }

    if (content.compliance) {
      markdown += `## Compliance Status
**${content.compliance.toUpperCase()}**

`;
    }

    if (
      content.pointsTargeted !== undefined ||
      content.pointsAchieved !== undefined
    ) {
      markdown += `## Points Summary
`;
      markdown += `- **Points Targeted**: ${content.pointsTargeted || 0}
`;
      markdown += `- **Points Achieved**: ${content.pointsAchieved || 0}

`;
    }

    if (content.metadata) {
      markdown += `## Document Metadata
`;
      markdown += `- **Model**: ${content.metadata.model || "N/A"}
`;
      markdown += `- **Tokens Used**: ${content.metadata.tokensUsed || "N/A"}
`;
      markdown += `- **Generated At**: ${content.metadata.processedAt || "N/A"}
`;
      markdown += `- **Cost**: $${content.metadata.cost || "N/A"}

`;
    }

    return markdown;
  }

  async downloadPDF(req, res) {
    try {
      const { jobId, creditKey, docType, filename } = req.params;
      const { organizationId } = req.user;

      logger.info(`PDF download requested:`, {
        jobId,
        creditKey,
        docType,
        filename,
        organizationId,
      });

      // Get the job
      const ocrJob = await OcrJob.findOne({ jobId });
      if (!ocrJob) {
        return res.status(404).json({
          success: false,
          error: "Job not found",
        });
      }

      // Check if job belongs to the requesting organization
      if (ocrJob.organizationId !== organizationId) {
        return res.status(403).json({
          success: false,
          error: "Access denied to this job",
        });
      }

      // Find the document
      const documents = ocrJob.documents;
      if (
        !documents ||
        !documents[creditKey] ||
        !documents[creditKey][docType]
      ) {
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      const docArray = documents[creditKey][docType];
      let document = docArray.find(
        (doc) => (doc.filename || doc.name) === decodeURIComponent(filename)
      );

      // If not found with exact filename, try matching pdf_filename
      if (!document) {
        document = docArray.find(
          (doc) => doc.pdf_filename === decodeURIComponent(filename)
        );
      }

      // If still not found, try matching without .pdf extension
      if (!document) {
        const filenameWithoutPdf = decodeURIComponent(filename).replace(
          /\.pdf$/,
          ""
        );
        document = docArray.find(
          (doc) => (doc.filename || doc.name) === filenameWithoutPdf
        );
      }

      if (!document) {
        logger.warn(`Document not found for PDF download:`, {
          jobId,
          creditKey,
          docType,
          filename: decodeURIComponent(filename),
          availableDocuments: docArray.map((doc) => ({
            filename: doc.filename || doc.name,
            pdf_filename: doc.pdf_filename,
          })),
        });
        return res.status(404).json({
          success: false,
          error: "Document not found",
        });
      }

      // Check if this document has a PDF URL
      if (document.pdf_url) {
        logger.info(`Redirecting to PDF SAS URL for ${filename}`, {
          jobId,
          creditKey,
          docType,
          pdf_url: document.pdf_url,
        });
        return res.redirect(document.pdf_url);
      }

      // If no PDF available, try to generate one on-the-fly
      if (document.content) {
        try {
          let markdownContent = "";

          if (typeof document.content === "object") {
            markdownContent = pdfService.formatStructuredContent(
              document.content,
              document.name
            );
          } else {
            markdownContent = document.content;
          }

          const pdfBuffer = await pdfService.generatePDFFromMarkdown(
            markdownContent,
            document.name
          );

          res.setHeader("Content-Type", "application/pdf");
          res.setHeader(
            "Content-Disposition",
            `attachment; filename="${filename}"`
          );
          res.send(pdfBuffer);
        } catch (pdfError) {
          logger.error("On-the-fly PDF generation failed:", pdfError);
          return res.status(500).json({
            success: false,
            error: "PDF generation failed",
            message: pdfError.message,
          });
        }
      } else {
        return res.status(404).json({
          success: false,
          error: "No content available for PDF generation",
        });
      }
    } catch (error) {
      logger.error("PDF download failed:", error);
      res.status(500).json({
        success: false,
        error: "Download failed",
        message: error.message,
      });
    }
  }

  async cleanupExtractedImages(jobId, ocrJob) {
    try {
      logger.info(`Starting cleanup of extracted images for job: ${jobId}`);

      if (!ocrJob.tempImagePaths || ocrJob.tempImagePaths.length === 0) {
        logger.info("No temporary images to cleanup");
        return;
      }

      await ocrJob.markImageCleanup("processing");

      // Clean up temporary files
      await this.imageExtractionService.cleanupTempImages(
        ocrJob.tempImagePaths
      );

      // Clean up Azure images if they were uploaded (optional - you might want to keep them)
      // Uncomment the following lines if you want to delete Azure images as well
      /*
      if (ocrJob.totalExtractedImages > 0) {
        try {
          await this.imageStorageService.cleanupProjectImages(
            ocrJob.organizationId,
            ocrJob.projectId
          );
          logger.info(`Cleaned up Azure images for job: ${jobId}`);
        } catch (azureError) {
          logger.warn(`Failed to cleanup Azure images for job ${jobId}:`, azureError.message);
        }
      }
      */

      // Update job cleanup status
      await ocrJob.markImageCleanup("completed");

      // Clear temp paths array
      ocrJob.tempImagePaths = [];
      await ocrJob.save();

      logger.info(`Image cleanup completed for job: ${jobId}`);
    } catch (error) {
      logger.error(`Error during image cleanup for job ${jobId}:`, error);
      await ocrJob.markImageCleanup("failed");
      await ocrJob.save();
      // Don't throw error as this shouldn't fail the document generation process
    }
  }

  extractCreditScoresFromDocuments(documents, results) {
    const creditScores = {};

    try {
      // Extract scores from the scorecard in documents if available
      if (documents.scorecard && documents.scorecard.creditScores) {
        Object.assign(creditScores, documents.scorecard.creditScores);
      }

      // Extract scores from results.creditAnalysis if available
      if (results && results.creditAnalysis) {
        Object.entries(results.creditAnalysis).forEach(
          ([creditCode, creditData]) => {
            if (!creditScores[creditCode]) {
              creditScores[creditCode] = {};
            }

            // Extract points information directly from analysis results
            // Use analysis results first, then fall back to default
            const pointsTargeted =
              creditData.pointsTargeted ||
              creditData.points ||
              creditData.pointsAvailable ||
              1; // Simple fallback, no hardcoded values
            const pointsAchieved =
              creditData.pointsAchieved ||
              (creditData.compliance === "compliant" ? pointsTargeted : 0);

            creditScores[creditCode] = {
              ...creditScores[creditCode],
              pointsTargeted: pointsTargeted,
              pointsAchieved: pointsAchieved,
              filesContributing: creditData.files
                ? Object.keys(creditData.files).length
                : 0,
              detailedBreakdown: {
                complianceDistribution:
                  this.calculateComplianceDistribution(creditData),
                averageCompliance: this.calculateAverageCompliance(creditData),
                fileScores: this.extractFileScores(creditData.files || {}),
              },
            };
          }
        );
      }

      // Extract scores from individual credit documents
      Object.entries(documents).forEach(([creditCode, creditDocs]) => {
        if (
          creditCode === "scorecard" ||
          creditCode === "executiveSummary" ||
          creditCode === "report"
        ) {
          return; // Skip non-credit documents
        }

        if (!creditScores[creditCode]) {
          creditScores[creditCode] = {
            pointsTargeted: 1, // Simple fix: use 1 instead of hardcoded defaults
            pointsAchieved: 0,
            filesContributing: 0,
            detailedBreakdown: {
              complianceDistribution: {
                compliant: 0,
                nonCompliant: 0,
                partial: 0,
                unknown: 0,
              },
              averageCompliance: 0,
              fileScores: [],
            },
          };
        }

        // Count number of files contributing to this credit
        let fileCount = 0;
        Object.values(creditDocs).forEach((docArray) => {
          if (Array.isArray(docArray)) {
            fileCount += docArray.length;
          }
        });

        creditScores[creditCode].filesContributing = Math.max(
          creditScores[creditCode].filesContributing,
          fileCount
        );
      });

      logger.info(
        `Extracted credit scores for ${
          Object.keys(creditScores).length
        } credits`
      );
      return creditScores;
    } catch (error) {
      logger.error("Failed to extract credit scores:", {
        error: error.message,
        stack: error.stack,
      });
      return {};
    }
  }

  calculateComplianceDistribution(creditData) {
    const distribution = {
      compliant: 0,
      nonCompliant: 0,
      partial: 0,
      unknown: 0,
    };

    if (creditData.files) {
      Object.values(creditData.files).forEach((file) => {
        const compliance = file.analysis?.compliance || "unknown";
        switch (compliance.toLowerCase()) {
          case "compliant":
            distribution.compliant++;
            break;
          case "non-compliant":
          case "noncompliant":
            distribution.nonCompliant++;
            break;
          case "partial":
            distribution.partial++;
            break;
          default:
            distribution.unknown++;
        }
      });
    }

    return distribution;
  }

  calculateAverageCompliance(creditData) {
    if (!creditData.files) return 0;

    const files = Object.values(creditData.files);
    if (files.length === 0) return 0;

    const compliantFiles = files.filter(
      (file) => file.analysis?.compliance?.toLowerCase() === "compliant"
    ).length;

    return Math.round((compliantFiles / files.length) * 100);
  }

  extractFileScores(files) {
    return Object.entries(files).map(([filename, file]) => ({
      filename,
      compliance: file.analysis?.compliance || "unknown",
      score: file.analysis?.score || 0,
      confidence: file.analysis?.confidence || 0,
    }));
  }

  getDefaultPointsForCredit(creditCode) {
    // Default points based on credit type
    if (
      creditCode.includes("pr") ||
      creditCode.includes("Pr") ||
      creditCode.includes("P")
    ) {
      return 0; // Prerequisites have 0 points
    }
    if (creditCode.startsWith("LT")) return 15;
    if (creditCode.startsWith("SS")) return 12;
    if (creditCode.startsWith("WE")) return 12;
    if (creditCode.startsWith("EA")) return 33;
    if (creditCode.startsWith("MR")) return 13;
    if (creditCode.startsWith("IEQ")) return 16;
    if (creditCode.startsWith("IN")) return 6;

    return 1; // Default fallback
  }

  transformCreditScoresToScorecard(creditScores) {
    const scorecard = {};

    console.log("🔄 Transforming credit scores to scorecard:", creditScores);

    // Group credits by category (e.g., LT, SS, WE, EA, MR, IEQ, IN)
    Object.entries(creditScores).forEach(([creditCode, creditData]) => {
      const categoryCode = this.extractCategoryFromCreditCode(creditCode);

      // Get credit and category information from database
      const creditInfo = this.getCreditInfoFromDatabase(creditCode);
      const categoryName = this.getCategoryName(categoryCode);

      if (!scorecard[categoryCode]) {
        scorecard[categoryCode] = {
          category_name: categoryName,
          category_code: categoryCode,
        };
      }

      scorecard[categoryCode][creditCode] = {
        points_targeted: creditData.pointsTargeted || 0,
        points_achieved: creditData.pointsAchieved || 0,
        compliance_status: this.determineComplianceStatus(creditData),
        credit_name: creditInfo?.creditName || creditCode,
        credit_code: creditCode,
        category_name: categoryName,
        category_code: categoryCode,
        credit_type: creditInfo?.type || "Credit",
        max_points: creditInfo?.maxPoints || 0,
        is_required: creditInfo?.isRequired || false,
        last_analyzed: new Date().toISOString(),
        analysis_summary: {
          total_files: creditData.filesContributing || 0,
          compliant_files:
            creditData.detailedBreakdown?.complianceDistribution?.compliant ||
            0,
          non_compliant_files:
            creditData.detailedBreakdown?.complianceDistribution
              ?.nonCompliant || 0,
          partial_files:
            creditData.detailedBreakdown?.complianceDistribution?.partial || 0,
          unknown_files:
            creditData.detailedBreakdown?.complianceDistribution?.unknown || 0,
          average_compliance:
            creditData.detailedBreakdown?.averageCompliance || 0,
        },
        performance_metrics: {
          efficiency_rate:
            creditData.pointsTargeted > 0
              ? Math.round(
                  (creditData.pointsAchieved / creditData.pointsTargeted) * 100
                )
              : 0,
          risk_level: this.assessCreditRiskLevel(creditData),
        },
      };

      console.log(`📊 Transformed credit ${creditCode}:`, {
        targeted: creditData.pointsTargeted,
        achieved: creditData.pointsAchieved,
        stored_targeted: scorecard[categoryCode][creditCode].points_targeted,
        stored_achieved: scorecard[categoryCode][creditCode].points_achieved,
      });
    });

    console.log(
      "✅ Final scorecard structure:",
      JSON.stringify(scorecard, null, 2)
    );
    return scorecard;
  }

  extractCategoryFromCreditCode(creditCode) {
    // Extract category prefix from credit codes like "LTcr1", "SSpreq1", etc.
    const match = creditCode.match(/^([A-Z]{1,3})/);
    if (match) {
      return match[1];
    }

    // Fallback for unknown patterns
    return "GEN"; // General category
  }

  determineComplianceStatus(creditData) {
    if (!creditData.detailedBreakdown?.complianceDistribution) {
      return "unknown";
    }

    const { compliant, nonCompliant, partial, unknown } =
      creditData.detailedBreakdown.complianceDistribution;
    const total = compliant + nonCompliant + partial + unknown;

    if (total === 0) return "unknown";

    // If majority are compliant (>60%), mark as compliant
    if (compliant / total > 0.6) {
      return "compliant";
    }

    // If majority are non-compliant (>60%), mark as non-compliant
    if (nonCompliant / total > 0.6) {
      return "non_compliant";
    }

    // If there's a mix or partial compliance
    if (partial > 0 || (compliant > 0 && nonCompliant > 0)) {
      return "partial";
    }

    return "unknown";
  }

  assessCreditRiskLevel(creditData) {
    const complianceStatus = this.determineComplianceStatus(creditData);
    const efficiencyRate =
      creditData.pointsTargeted > 0
        ? (creditData.pointsAchieved / creditData.pointsTargeted) * 100
        : 0;

    // High risk: Non-compliant or very low efficiency
    if (complianceStatus === "non_compliant" || efficiencyRate < 30) {
      return "high";
    }

    // Medium risk: Partial compliance or moderate efficiency
    if (complianceStatus === "partial" || efficiencyRate < 70) {
      return "medium";
    }

    // Low risk: Compliant with good efficiency
    if (complianceStatus === "compliant" && efficiencyRate >= 70) {
      return "low";
    }

    return "unknown";
  }

  /**
   * Publish score update event after successful OCR extraction
   * @param {Object} job - The OCR job object
   * @param {Object} finalReport - The final analysis report
   * @param {Object} results - The processing results
   */
  async publishScoreUpdateEvent(job, finalReport, results) {
    try {
      logger.info(
        `Publishing OCR completion score update for project: ${job.projectId}`,
        {
          jobId: job.jobId,
          creditsProcessed: job.credits.length,
          organizationId: job.organizationId,
          userId: job.userId,
        }
      );

      // Extract credit scores from post-processed final report instead of raw results
      const creditScores = this.extractCreditScoresFromOCRResults(
        finalReport,
        job.credits
      );

      if (Object.keys(creditScores).length === 0) {
        logger.warn(
          `No credit scores extracted from OCR results for job: ${job.jobId}`
        );
        return;
      }

      // Transform to scorecard format for project service
      const scorecard = this.transformCreditScoresToScorecard(creditScores);

      // Publish score update event
      await publishEvent(PROJECT_EVENTS.PROJECT_SCORE_UPDATED, {
        projectId: job.projectId,
        scorecard: scorecard,
        lastAnalyzedAt: new Date().toISOString(),
        metadata: {
          jobId: job.jobId,
          source: "ocr-service-extraction",
          extractionType: "document_analysis",
          creditsAnalyzed: job.credits.length,
          processedFiles: Object.values(job.files).reduce(
            (total, fileMap) => total + Object.keys(fileMap).length,
            0
          ),
          userId: job.userId,
          organizationId: job.organizationId,
          completedAt: new Date().toISOString(),
        },
      });

      logger.info(
        `✅ Score update event published for OCR extraction completion`,
        {
          projectId: job.projectId,
          jobId: job.jobId,
          creditsAnalyzed: job.credits.length,
          categoriesUpdated: Object.keys(scorecard).length,
        }
      );
    } catch (error) {
      logger.error(
        `Failed to publish score update event for OCR job: ${job.jobId}`,
        error
      );
      // Don't throw error to prevent failing the entire OCR process
    }
  }

  /**
   * Extract credit scores from OCR processing results
   * @param {Object} results - The OCR processing results
   * @param {Array} credits - The list of processed credits
   * @returns {Object} Extracted credit scores
   */
  extractCreditScoresFromOCRResults(results, credits) {
    const creditScores = {};

    try {
      credits.forEach((creditCode) => {
        let creditResult = results[creditCode];
        let compliance = "unknown";
        let pointsTargeted = 0;
        let pointsAchieved = 0;

        // Handle final report format (post-processed)
        if (
          results.hasOwnProperty(creditCode) &&
          results[creditCode].overallCompliance
        ) {
          const individualResult = results[creditCode];
          compliance = individualResult.overallCompliance;
          pointsTargeted = individualResult.pointsTargeted || 0;
          pointsAchieved = individualResult.pointsAchieved || 0;

          logger.info(
            `Using post-processed compliance for ${creditCode}: ${compliance}`
          );
        }
        // Handle raw OCR results format (legacy)
        else if (results[creditCode]) {
          creditResult = results[creditCode];

          // Extract points information from various possible locations
          // First, try to get from direct credit result fields
          if (creditResult.pointsTargeted !== undefined) {
            pointsTargeted = Number(creditResult.pointsTargeted) || 0;
          }
          if (creditResult.pointsAchieved !== undefined) {
            pointsAchieved = Number(creditResult.pointsAchieved) || 0;
          }

          // Check for post-processed results structure from individual files
          if (pointsTargeted === 0 && creditResult.files) {
            Object.values(creditResult.files).forEach((file) => {
              if (file.analysis) {
                pointsTargeted = Math.max(
                  pointsTargeted,
                  file.analysis.pointsTargeted || 0
                );
                pointsAchieved = Math.max(
                  pointsAchieved,
                  file.analysis.pointsAchieved || 0
                );
              }
            });
          }

          // Check direct creditResult structure (filename-based structure)
          if (pointsTargeted === 0) {
            Object.keys(creditResult).forEach((key) => {
              if (
                key !== "files" &&
                typeof creditResult[key] === "object" &&
                creditResult[key].analysis
              ) {
                if (creditResult[key].analysis.pointsTargeted !== undefined) {
                  const targetedValue =
                    Number(creditResult[key].analysis.pointsTargeted) || 0;
                  pointsTargeted = Math.max(pointsTargeted, targetedValue);
                }
                if (creditResult[key].analysis.pointsAchieved !== undefined) {
                  const achievedValue =
                    Number(creditResult[key].analysis.pointsAchieved) || 0;
                  pointsAchieved = Math.max(pointsAchieved, achievedValue);
                }
              }
            });
          }

          // If not found, try to extract from analysis or compliance data
          if (pointsTargeted === 0 && creditResult.analysis) {
            pointsTargeted = this.extractPointsFromAnalysis(
              creditResult.analysis,
              creditCode
            );
          }
          if (pointsAchieved === 0 && creditResult.analysis) {
            pointsAchieved = this.calculateAchievedPoints(
              creditResult.analysis,
              pointsTargeted
            );
          }

          // Simple fallback - use 1 instead of hardcoded values
          if (pointsTargeted === 0) {
            console.log(`🔍 DEBUG: Using fallback points for ${creditCode}: 1`);
            pointsTargeted = 1;
          }

          // If still no achieved points, but credit is marked compliant, award the targeted points
          if (
            pointsAchieved === 0 &&
            creditResult.compliance === "compliant" &&
            pointsTargeted > 0
          ) {
            pointsAchieved = pointsTargeted;
          }

          compliance =
            creditResult.compliance ||
            this.determineComplianceFromAnalysis(creditResult.analysis);
        }

        if (creditResult || results[creditCode]) {
          creditScores[creditCode] = {
            pointsTargeted,
            pointsAchieved,
            filesContributing: creditResult
              ? Object.keys(creditResult.files || {}).length
              : 0,
            complianceStatus: compliance,
            lastAnalyzed: new Date().toISOString(),
          };

          logger.info(`Extracted score for credit ${creditCode}:`, {
            targeted: pointsTargeted,
            achieved: pointsAchieved,
            compliance: compliance,
          });
        }
      });
    } catch (error) {
      logger.error("Error extracting credit scores from OCR results:", error);
    }

    return creditScores;
  }

  /**
   * Extract points value from analysis text or data
   * @param {Object|String} analysis - The analysis data or text
   * @param {String} creditCode - The credit code for default lookup
   * @returns {Number} The points value
   */
  extractPointsFromAnalysis(analysis, creditCode) {
    if (!analysis) {
      console.log(`🔍 DEBUG: No analysis for ${creditCode}, using 1 point`);
      return 1; // Simple fallback instead of hardcoded values
    }

    // If analysis is a string, try to extract points from text
    if (typeof analysis === "string") {
      const pointsMatch = analysis.match(/(\d+)\s*points?/i);
      if (pointsMatch) {
        return parseInt(pointsMatch[1], 10);
      }
    }

    // If analysis is an object, check various properties
    if (typeof analysis === "object") {
      if (analysis.pointsTargeted) return Number(analysis.pointsTargeted);
      if (analysis.points) return Number(analysis.points);
      if (analysis.pointsAvailable) return Number(analysis.pointsAvailable);
      if (analysis.maxPoints) return Number(analysis.maxPoints);
    }

    return 1;
  }

  /**
   * Calculate achieved points based on analysis and compliance
   * @param {Object|String} analysis - The analysis data
   * @param {Number} maxPoints - Maximum points available
   * @returns {Number} The achieved points
   */
  calculateAchievedPoints(analysis, maxPoints) {
    if (!analysis) return 0;

    // If analysis indicates full compliance
    if (typeof analysis === "string") {
      const lowerAnalysis = analysis.toLowerCase();
      if (
        lowerAnalysis.includes("compliant") &&
        !lowerAnalysis.includes("non-compliant")
      ) {
        return maxPoints;
      }
      if (lowerAnalysis.includes("partial")) {
        return Math.floor(maxPoints / 2); // Award half points for partial compliance
      }
      if (
        lowerAnalysis.includes("non-compliant") ||
        lowerAnalysis.includes("not compliant")
      ) {
        return 0;
      }
    }

    // If analysis is an object with compliance info
    if (typeof analysis === "object") {
      if (analysis.compliance === "compliant") return maxPoints;
      if (analysis.compliance === "partial") return Math.floor(maxPoints / 2);
      if (analysis.compliance === "non-compliant") return 0;

      if (analysis.pointsAchieved !== undefined) {
        return Number(analysis.pointsAchieved);
      }
    }

    // Conservative default: award points only if we're confident
    return 0;
  }

  /**
   * Determine compliance status from analysis
   * @param {Object|String} analysis - The analysis data
   * @returns {String} The compliance status
   */
  determineComplianceFromAnalysis(analysis) {
    if (!analysis) return "unknown";

    if (typeof analysis === "string") {
      const lowerAnalysis = analysis.toLowerCase();
      if (
        lowerAnalysis.includes("compliant") &&
        !lowerAnalysis.includes("non-compliant")
      ) {
        return "compliant";
      }
      if (lowerAnalysis.includes("partial")) {
        return "partial";
      }
      if (
        lowerAnalysis.includes("non-compliant") ||
        lowerAnalysis.includes("not compliant")
      ) {
        return "non-compliant";
      }
    }

    if (typeof analysis === "object" && analysis.compliance) {
      return analysis.compliance;
    }

    return "pending_review";
  }

  getCreditInfoFromDatabase(creditCode) {
    const { getCreditInfo } = require("../utils/creditScoring");
    return getCreditInfo(creditCode);
  }

  getCategoryName(categoryCode) {
    const categoryNames = {
      IEQ: "Indoor Environmental Quality",
      LT: "Location & Transportation",
      SS: "Sustainable Sites",
      WE: "Water Efficiency",
      EA: "Energy & Atmosphere",
      MR: "Materials & Resources",
      IN: "Innovation",
      GEN: "General",
    };
    return categoryNames[categoryCode] || categoryCode;
  }

  async getOcrHistory(req, res, next) {
    try {
      const { projectId } = req.params;
      const { page = 1, limit = 20, status, startDate, endDate } = req.query;
      const { userId, organizationId } = req.user;

      logger.info(`Getting OCR history for project: ${projectId}`, {
        userId,
        organizationId,
        page,
        limit,
        status,
        startDate,
        endDate,
      });

      // Test basic database connection first
      const testCount = await OcrJob.countDocuments();
      logger.info(`Total OCR jobs in database: ${testCount}`);

      const filter = { projectId };

      if (status) {
        filter.status = status;
      }

      if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) filter.createdAt.$gte = new Date(startDate);
        if (endDate) filter.createdAt.$lte = new Date(endDate);
      }

      logger.info(`Query filter:`, filter);

      // Check count for this specific project
      const projectJobCount = await OcrJob.countDocuments(filter);
      logger.info(`Jobs for project ${projectId}: ${projectJobCount}`);

      // If no jobs, return empty result
      if (projectJobCount === 0) {
        return res.json({
          success: true,
          data: {
            jobs: [],
            pagination: {
              page: parseInt(page),
              limit: parseInt(limit),
              total: 0,
              pages: 0,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }

      // Use manual pagination to avoid mongoose-paginate-v2 issues
      const pageNum = parseInt(page);
      const limitNum = parseInt(limit);
      const skip = (pageNum - 1) * limitNum;

      logger.info(`Manual pagination: skip=${skip}, limit=${limitNum}`);

      const jobs = await OcrJob.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean()
        .exec();

      const totalDocs = projectJobCount; // We already have this
      const totalPages = Math.ceil(totalDocs / limitNum);
      const hasNextPage = pageNum < totalPages;
      const hasPrevPage = pageNum > 1;

      logger.info(`OCR history retrieved successfully`, {
        projectId,
        totalJobs: totalDocs,
        currentPage: pageNum,
        totalPages,
        jobsReturned: jobs.length,
      });

      res.json({
        success: true,
        data: {
          jobs,
          pagination: {
            page: pageNum,
            limit: limitNum,
            total: totalDocs,
            pages: totalPages,
            hasNextPage,
            hasPrevPage,
          },
        },
      });
    } catch (error) {
      logger.error("Get OCR history failed:", error);
      next(error);
    }
  }

  buildTemplateFieldSchema(credit, filename) {
    const code = String(credit || "").toUpperCase();
    const baseSchema = `\nCONTEXT:\n- Filename: ${filename || "Unknown"}\n- Credit: ${code}\n\nRETURN STRICT JSON ONLY. Keys required by our document templates:\n{
  "analysisSummary": string,
  "complianceStatus": "compliant"|"partial"|"non-compliant"|"under review",
  "requirements": string[],
  "pointsAvailable": number,
  "pointsAchieved": number,
  "executiveSummary": string,
  "overallAssessment": string,
  "keyFindings": string[],
  "recommendations": string[],
  "criticalRecommendations": string[],
  "importantRecommendations": string[],
  "suggestedRecommendations": string[],
  "implementationStrategy": string,
  "monitoringPlan": string,
  "calculations": {
    "methodology": string,
    "inputs": [{"name": string, "value": string|number, "unit": string}],
    "results": [{"name": string, "value": string|number, "unit": string}],
    "assumptions": string[]
  },
  "fileAnalysis": {"files": [{"filename": string, "type": string, "role": string, "notes": string}]},
  "compliancePath": {"narrative": string},
  "analysisResults": string,
  "complianceAnalysis": string,
  "findings": string[],
  "conclusion": string,
  "hvacProtectionMeasures": string,
  "sourceControlMeasures": string,
  "pathwayInterruption": string,
  "hvacFilterInfo": string,
  "hvacFilterRating": string,
  "filterReplacementDates": string[]
}\nRULES:\n- Populate fields using document evidence; if unknown, use "" or [].\n- Align pointsAchieved with complianceStatus.\n- Use units on all numeric values in calculations.\n- Output JSON only.`;

    if (code === "IEQPR1") {
      return (
        baseSchema +
        `\n\nADD THESE IEQPR1 FIELDS:\n{
  "ventilationStandard": string,
  "systemTypes": string[],
  "zoneOutdoorAirRates": [{"zone": string, "people": number, "area": number, "Rp": number, "Ra": number, "Voz": number, "unit": "L/s"|"cfm"}],
  "globalOutdoorAir": {"Vot": number, "unit": "L/s"|"cfm"},
  "unmetLoadHours": number,
  "dcv": boolean,
  "co2Monitoring": boolean,
  "economizer": boolean,
  "erv_hrv": boolean,
  "filtration": {"minMERV": string},
  "exceptions": string[]
}`
      );
    }

    return baseSchema;
  }
}

module.exports = new OcrController();
