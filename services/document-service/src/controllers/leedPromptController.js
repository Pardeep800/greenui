const Logger = require("@leed-ai/logger");
const { ValidationError } = require("@leed-ai/errors");
const mongoose = require("mongoose");
const LEEDPrompt = require("../models/LEEDPrompt");
const LEEDPromptService = require("../services/leedPromptService");

const logger = new Logger("leed-prompt-controller");

class LEEDPromptController {
  constructor() {
    this.promptService = new LEEDPromptService();
    this.uploadPrompt = this.uploadPrompt.bind(this);
    this.getPrompt = this.getPrompt.bind(this);
    this.setDefaultPrompt = this.setDefaultPrompt.bind(this);
    this.getAllPromptsForCredit = this.getAllPromptsForCredit.bind(this);
    this.deletePrompt = this.deletePrompt.bind(this);
    this.updatePrompt = this.updatePrompt.bind(this);
    this.addAPComment = this.addAPComment.bind(this);
    this.getAPComments = this.getAPComments.bind(this);
  }

  async uploadPrompt(req, res, next) {
    try {
      const {
        categoryCode,
        categoryName,
        creditCode,
        creditName,
        promptContent,
        creditType,
        creditPoints,
        leedVersion,
        isDefault = false,
        samples = [],
      } = req.body;
      const userId = req.user.userId;

      if (!categoryCode || !creditCode || !categoryName || !creditName) {
        throw new ValidationError(
          "Category code, category name, credit code, and credit name are required"
        );
      }

      const existingPrompt = await LEEDPrompt.findOne({
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        leedVersion: (leedVersion || "v4").toLowerCase(),
      }).sort({ version: -1 });

      const nextVersion = existingPrompt ? existingPrompt.version + 1 : 1;

      logger.info(`Determining version for new prompt`, {
        userId,
        categoryCode,
        creditCode,
        leedVersion,
        existingVersion: existingPrompt?.version || 0,
        nextVersion,
      });

      let fileInfo;
      let content = promptContent;

      if (req.file) {
        fileInfo = await this.promptService.uploadFile(
          req.file,
          userId,
          categoryCode,
          creditCode
        );

        content = await this.promptService.getFileContent(fileInfo.filePath);
      } else if (promptContent) {
        const timestamp = Date.now();
        const fileName = `prompt_${categoryCode}_${creditCode}_${timestamp}.txt`;

        fileInfo = await this.promptService.createTextFile(
          promptContent,
          fileName,
          userId,
          categoryCode,
          creditCode
        );
      } else {
        throw new ValidationError("Either file or prompt content is required");
      }

      let inputFiles = [];
      if (req.files && req.files.inputFiles) {
        const inputFilesList = Array.isArray(req.files.inputFiles)
          ? req.files.inputFiles
          : [req.files.inputFiles];
        inputFiles = await this.promptService.uploadInputFiles(
          inputFilesList,
          userId,
          categoryCode,
          creditCode
        );
      }

      const saveObject = {
        userId,
        categoryCode: categoryCode.toUpperCase(),
        categoryName,
        creditCode: creditCode.toUpperCase(),
        creditName,
        creditType: creditType || "cr",
        creditPoints: parseInt(creditPoints) || 0,
        leedVersion: leedVersion || "v4",
        promptContent: content,
        filePath: fileInfo.filePath,
        fileUrl: fileInfo.url,
        fileName: fileInfo.fileName,
        inputFiles,
        samples,
        isDefault: isDefault === true || isDefault === "true",
        createdBy: userId,
        lastModifiedBy: userId,
        version: nextVersion,
      };

      const newPrompt = new LEEDPrompt(saveObject);

      if (!newPrompt.isDefault) {
        await newPrompt.save();
      } else {
        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            await LEEDPrompt.updateMany(
              {
                categoryCode: categoryCode.toUpperCase(),
                creditCode: creditCode.toUpperCase(),
                leedVersion: (leedVersion || "v4").toLowerCase(),
                isDefault: true,
              },
              { isDefault: false },
              { session }
            );

            await newPrompt.save({ session });
          });
        } catch (txError) {
          if (txError?.code === 11000) {
            logger.warn(
              "Unique default constraint violated during upload; retry recommended",
              {
                userId,
                categoryCode,
                creditCode,
                leedVersion,
              }
            );
            return next(
              new CustomError(
                "A default already exists for this scope. Please retry.",
                409
              )
            );
          }
          throw txError;
        } finally {
          session.endSession();
        }
      }

      logger.info(`LEED prompt created successfully`, {
        userId,
        categoryCode,
        creditCode,
        leedVersion: newPrompt.leedVersion,
        version: newPrompt.version,
      });

      return res.status(201).json({
        success: true,
        message: "Prompt uploaded successfully",
        data: {
          categoryCode: newPrompt.categoryCode,
          categoryName: newPrompt.categoryName,
          creditCode: newPrompt.creditCode,
          creditName: newPrompt.creditName,
          creditType: newPrompt.creditType,
          creditPoints: newPrompt.creditPoints,
          leedVersion: newPrompt.leedVersion,
          enabled: newPrompt.enabled,
          fileName: newPrompt.fileName,
          filePath: newPrompt.fileUrl,
          inputFiles: newPrompt.inputFiles,
          samples: newPrompt.samples,
          isDefault: newPrompt.isDefault,
          version: newPrompt.version,
          result: newPrompt.result,
        },
      });
    } catch (error) {
      logger.error("Failed to upload prompt:", error);
      next(error);
    }
  }

  async getPrompt(req, res, next) {
    try {
      const { categoryCode, creditCode } = req.params;
      const userId = req.user.userId;

      if (!categoryCode || !creditCode) {
        throw new ValidationError("Category code and credit code are required");
      }

      // First try to get user-specific prompt
      let prompt = await LEEDPrompt.findOne({
        userId,
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        status: "active",
      }).select("-history -__v");

      // If no user-specific prompt found, try to get any available prompt (for OCR service)
      if (!prompt) {
        logger.info(
          `No user-specific prompt found for ${categoryCode}/${creditCode}, trying to find any available prompt`
        );

        // First try to get a default prompt
        prompt = await LEEDPrompt.findOne({
          categoryCode: categoryCode.toUpperCase(),
          creditCode: creditCode.toUpperCase(),
          status: "active",
          isDefault: true,
        }).select("-history -__v");

        // If no default found, get the latest version
        if (!prompt) {
          logger.info(
            `No default prompt found for ${categoryCode}/${creditCode}, trying latest version`
          );
          prompt = await LEEDPrompt.findOne({
            categoryCode: categoryCode.toUpperCase(),
            creditCode: creditCode.toUpperCase(),
            status: "active",
          })
            .select("-history -__v")
            .sort({ version: -1 }); // Get latest version
        }
      }

      if (!prompt) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Prompt not found",
            code: "PROMPT_NOT_FOUND",
          },
        });
      }

      let content = "";
      try {
        content = await this.promptService.getFileContent(prompt.filePath);
      } catch (fileError) {
        logger.error("Failed to retrieve prompt content:", fileError);
        content = prompt.promptContent;
      }

      logger.info(`LEED prompt retrieved successfully`, {
        userId,
        categoryCode,
        creditCode,
        version: prompt.version,
        leedVersion: prompt.leedVersion,
      });

      return res.status(200).json({
        success: true,
        message: "Prompt retrieved successfully",
        data: {
          categoryCode: prompt.categoryCode,
          categoryName: prompt.categoryName,
          creditCode: prompt.creditCode,
          creditName: prompt.creditName,
          creditType: prompt.creditType,
          creditPoints: prompt.creditPoints,
          leedVersion: prompt.leedVersion,
          enabled: prompt.enabled,
          promptContent: content,
          fileName: prompt.fileName,
          filePath: prompt.fileUrl,
          inputFiles: prompt.inputFiles,
          samples: prompt.samples,
          isDefault: prompt.isDefault,
          version: prompt.version,
          createdAt: prompt.createdAt,
          updatedAt: prompt.updatedAt,
          result: prompt.result,
        },
      });
    } catch (error) {
      logger.error("Failed to get prompt:", error);
      next(error);
    }
  }

  async setDefaultPrompt(req, res, next) {
    try {
      const { categoryCode, creditCode, version } = req.params;
      const userId = req.user.userId;

      logger.info(`Setting default prompt - Raw params:`, {
        rawParams: req.params,
        extractedParams: { categoryCode, creditCode, version },
      });

      if (!categoryCode || !creditCode) {
        throw new ValidationError("Category code and credit code are required");
      }

      if (!version) {
        throw new ValidationError("Version parameter is required");
      }

      if (isNaN(parseInt(version))) {
        throw new ValidationError("Version must be a valid number");
      }

      const filter = {
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        version: parseInt(version),
        status: "active",
      };

      logger.info(`Searching for prompt with filter:`, { filter });

      const prompt = await LEEDPrompt.findOne(filter);

      if (!prompt) {
        logger.warn(`Prompt not found`, {
          filter,
          params: req.params,
        });

        return res.status(404).json({
          success: false,
          error: {
            message: "Prompt not found",
            code: "PROMPT_NOT_FOUND",
          },
          data: filter,
          params: req.params,
          body: req.body,
        });
      }

      logger.info(`Found prompt`, {
        promptId: prompt._id,
        version: prompt.version,
        leedVersion: prompt.leedVersion,
        isDefault: prompt.isDefault,
      });

      const session = await mongoose.startSession();
      let updateResult;
      try {
        await session.withTransaction(async () => {
          updateResult = await LEEDPrompt.updateMany(
            {
              categoryCode: categoryCode.toUpperCase(),
              creditCode: creditCode.toUpperCase(),
              leedVersion: (prompt.leedVersion || "v4").toLowerCase(),
              isDefault: true,
            },
            { isDefault: false },
            { session }
          );

          prompt.isDefault = true;
          prompt.lastModifiedBy = userId;
          await prompt.save({ session });
        });
      } catch (txError) {
        if (txError?.code === 11000) {
          logger.warn(
            "Unique default constraint violated during setDefault; retry recommended",
            {
              userId,
              categoryCode,
              creditCode,
              version,
            }
          );
          return next(
            new CustomError(
              "A default already exists for this scope. Please retry.",
              409
            )
          );
        }
        throw txError;
      } finally {
        session.endSession();
      }

      logger.info(`Reset other prompts to non-default`, {
        updatedCount: updateResult.modifiedCount,
      });

      logger.info(`LEED prompt set as default successfully`, {
        userId,
        categoryCode,
        creditCode,
        version: prompt.version,
        leedVersion: prompt.leedVersion,
        promptId: prompt._id,
      });

      return res.status(200).json({
        success: true,
        message: "Prompt set as default successfully",
        data: {
          categoryCode: prompt.categoryCode,
          categoryName: prompt.categoryName,
          creditCode: prompt.creditCode,
          creditName: prompt.creditName,
          leedVersion: prompt.leedVersion,
          version: prompt.version,
          filePath: prompt.fileUrl,
          isDefault: prompt.isDefault,
        },
      });
    } catch (error) {
      logger.error("Failed to set default prompt:", {
        error: error.message,
        stack: error.stack,
        params: req.params,
        userId: req.user?.userId,
      });
      next(error);
    }
  }

  async updatePrompt(req, res, next) {
    try {
      const { categoryCode, creditCode, version } = req.params;
      const {
        categoryName,
        creditName,
        promptContent,
        creditType,
        creditPoints,
        enabled,
        samples,
      } = req.body;
      const userId = req.user.userId;

      logger.info(`Updating LEED prompt`, {
        userId,
        categoryCode,
        creditCode,
        version,
        hasPromptContent: Boolean(promptContent),
        hasSamples: Boolean(samples),
      });

      if (!categoryCode || !creditCode) {
        throw new ValidationError("Category code and credit code are required");
      }

      if (!version) {
        throw new ValidationError("Version parameter is required");
      }

      if (isNaN(parseInt(version))) {
        throw new ValidationError("Version must be a valid number");
      }

      if (!promptContent || !promptContent.trim()) {
        throw new ValidationError("Prompt content is required");
      }

      // Find the existing prompt
      const existingPrompt = await LEEDPrompt.findOne({
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        version: parseInt(version),
        status: "active",
      });

      if (!existingPrompt) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Prompt not found",
            code: "PROMPT_NOT_FOUND",
          },
        });
      }

      // Prepare update data
      const updateData = {
        promptContent: promptContent.trim(),
        lastModifiedBy: userId,
        updatedAt: new Date(),
      };

      // Update optional fields if provided
      if (categoryName !== undefined) {
        updateData.categoryName = categoryName.trim();
      }
      if (creditName !== undefined) {
        updateData.creditName = creditName.trim();
      }
      if (creditType !== undefined) {
        updateData.creditType = creditType;
      }
      if (creditPoints !== undefined) {
        updateData.creditPoints = creditPoints;
      }
      if (enabled !== undefined) {
        updateData.enabled = enabled;
      }

      // Handle samples if provided
      if (samples !== undefined) {
        let processedSamples = [];
        if (Array.isArray(samples)) {
          processedSamples = samples;
        } else if (typeof samples === "string") {
          try {
            processedSamples = JSON.parse(samples);
          } catch (parseError) {
            throw new ValidationError(
              "Invalid samples format - must be valid JSON array"
            );
          }
        }
        updateData.samples = processedSamples;
      }

      // Create file content for the updated prompt
      let fileInfo;
      if (promptContent) {
        const timestamp = Date.now();
        const fileName = `prompt_${categoryCode}_${creditCode}_v${version}_updated_${timestamp}.txt`;

        fileInfo = await this.promptService.createTextFile(
          promptContent,
          fileName,
          userId,
          categoryCode,
          creditCode
        );

        updateData.filePath = fileInfo.filePath;
        updateData.fileUrl = fileInfo.fileUrl;
        updateData.fileName = fileInfo.fileName;
      }

      // Update the prompt using updateOne to avoid triggering unique constraints
      const updateResult = await LEEDPrompt.updateOne(
        { _id: existingPrompt._id },
        { $set: updateData },
        { runValidators: true }
      );

      if (updateResult.modifiedCount === 0) {
        throw new Error("Failed to update prompt - no changes made");
      }

      // Fetch the updated prompt
      const updatedPrompt = await LEEDPrompt.findById(existingPrompt._id);

      if (!updatedPrompt) {
        throw new Error("Failed to update prompt");
      }

      logger.info(`LEED prompt updated successfully`, {
        userId,
        promptId: updatedPrompt._id,
        categoryCode: updatedPrompt.categoryCode,
        creditCode: updatedPrompt.creditCode,
        version: updatedPrompt.version,
        fileUrl: updatedPrompt.fileUrl,
      });

      return res.status(200).json({
        success: true,
        message: "Prompt updated successfully",
        data: {
          prompt: {
            _id: updatedPrompt._id,
            leedVersion: updatedPrompt.leedVersion,
            categoryCode: updatedPrompt.categoryCode,
            categoryName: updatedPrompt.categoryName,
            creditCode: updatedPrompt.creditCode,
            creditName: updatedPrompt.creditName,
            creditType: updatedPrompt.creditType,
            creditPoints: updatedPrompt.creditPoints,
            version: updatedPrompt.version,
            isDefault: updatedPrompt.isDefault,
            enabled: updatedPrompt.enabled,
            promptContent: updatedPrompt.promptContent,
            samples: updatedPrompt.samples || [],
            fileUrl: updatedPrompt.fileUrl,
            fileName: updatedPrompt.fileName,
            createdAt: updatedPrompt.createdAt,
            updatedAt: updatedPrompt.updatedAt,
            createdBy: updatedPrompt.createdBy,
            lastModifiedBy: updatedPrompt.lastModifiedBy,
          },
        },
      });
    } catch (error) {
      logger.error(`Error updating LEED prompt: ${error.message}`, {
        userId: req.user?.userId,
        categoryCode: req.params?.categoryCode,
        creditCode: req.params?.creditCode,
        version: req.params?.version,
        error: error.message,
        stack: error.stack,
      });
      next(error);
    }
  }

  async deletePrompt(req, res, next) {
    try {
      const { categoryCode, creditCode, version } = req.params;
      const userId = req.user.userId;

      logger.info(`Deleting LEED prompt`, {
        userId,
        categoryCode,
        creditCode,
        version,
        params: req.params,
      });

      if (!categoryCode || !creditCode) {
        throw new ValidationError("Category code and credit code are required");
      }

      if (!version) {
        throw new ValidationError("Version parameter is required");
      }

      if (isNaN(parseInt(version))) {
        throw new ValidationError("Version must be a valid number");
      }

      const prompt = await LEEDPrompt.findOne({
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        version: parseInt(version),
        status: "active",
      });

      if (!prompt) {
        return res.status(404).json({
          success: false,
          error: {
            message: "Prompt not found or already deleted",
            code: "PROMPT_NOT_FOUND",
          },
        });
      }

      const wasDefault = prompt.isDefault;
      let nextDefault = null;

      // Simple approach: update the prompt first to clear default flag, then handle replacement
      try {
        // First, immediately clear the default flag to avoid constraint violations
        if (wasDefault) {
          logger.info(`Prompt was default, immediately clearing default flag`, {
            userId,
            categoryCode,
            creditCode,
            leedVersion: prompt.leedVersion,
            currentVersion: prompt.version,
          });

          // Use updateOne to immediately clear the default flag
          await LEEDPrompt.updateOne(
            { _id: prompt._id },
            {
              $set: {
                isDefault: false,
                lastModifiedBy: userId,
              },
            }
          );

          logger.info(`Default flag cleared successfully`);
        }

        if (wasDefault) {
          logger.info(`Prompt was default, finding replacement`, {
            userId,
            categoryCode,
            creditCode,
            leedVersion: prompt.leedVersion,
            currentVersion: prompt.version,
          });

          nextDefault = await LEEDPrompt.findOne({
            categoryCode: categoryCode.toUpperCase(),
            creditCode: creditCode.toUpperCase(),
            leedVersion: prompt.leedVersion,
            status: "active",
            _id: { $ne: prompt._id },
          }).sort({ version: -1 });

          if (nextDefault) {
            logger.info(`Found replacement prompt, setting as new default`, {
              userId,
              categoryCode,
              creditCode,
              leedVersion: prompt.leedVersion,
              oldDefaultVersion: prompt.version,
              newDefaultId: nextDefault._id,
              newDefaultVersion: nextDefault.version,
            });

            // Use updateOne to avoid constraint issues
            await LEEDPrompt.updateOne(
              { _id: nextDefault._id },
              {
                $set: {
                  isDefault: true,
                  lastModifiedBy: userId,
                },
              }
            );

            logger.info(`Auto-assigned new default prompt after deletion`, {
              userId,
              categoryCode,
              creditCode,
              leedVersion: prompt.leedVersion,
              oldDefaultVersion: prompt.version,
              newDefaultId: nextDefault._id,
              newDefaultVersion: nextDefault.version,
            });
          }
        }

        // Now update the prompt to be deleted using updateOne
        logger.info(`Updating prompt to be deleted`, {
          userId,
          categoryCode,
          creditCode,
          version: prompt.version,
          leedVersion: prompt.leedVersion,
          promptId: prompt._id,
        });

        await LEEDPrompt.updateOne(
          { _id: prompt._id },
          {
            $set: {
              isDefault: false,
              status: "deleted",
              lastModifiedBy: userId,
            },
          }
        );

        logger.info(`Prompt marked as deleted successfully`);
      } catch (updateError) {
        logger.error("Error during update operations", {
          error: updateError.message,
          code: updateError.code,
          name: updateError.name,
          userId,
          categoryCode,
          creditCode,
          version,
        });

        // For updateOne operations, constraint violations are less likely
        // but we'll still handle them if they occur
        if (updateError?.code === 11000) {
          const constraintError = new Error(
            "Database constraint violation during delete operation. Please retry."
          );
          constraintError.code = "DUPLICATE_FIELD";
          constraintError.statusCode = 409;
          return next(constraintError);
        }

        throw updateError;
      }

      logger.info(`LEED prompt deleted successfully`, {
        userId,
        categoryCode,
        creditCode,
        version: prompt.version,
        leedVersion: prompt.leedVersion,
        promptId: prompt._id,
        wasDefault,
      });

      return res.status(200).json({
        success: true,
        message: "Prompt deleted successfully",
        data: {
          categoryCode: prompt.categoryCode,
          creditCode: prompt.creditCode,
          version: prompt.version,
          leedVersion: prompt.leedVersion,
          wasDefault,
          deletedAt: new Date(),
          defaultHandling: wasDefault
            ? nextDefault
              ? "reassigned"
              : "cleared"
            : "none",
        },
      });
    } catch (error) {
      logger.error("Failed to delete prompt:", error);
      next(error);
    }
  }

  async getAllPromptsForCredit(req, res, next) {
    try {
      const {
        page = "1",
        limit = "10",
        version,
        categoryCode,
        creditCode,
        isDefault,
        leedVersion,
      } = req.query;

      const filter = {
        status: "active",
      };

      if (categoryCode) {
        filter.categoryCode = categoryCode.toUpperCase();
      }

      if (version) {
        filter.version = parseInt(version);
      }

      if (creditCode) {
        filter.creditCode = creditCode.toUpperCase();
      }

      if (leedVersion) {
        filter.leedVersion = leedVersion.toLowerCase();
      }

      if (isDefault !== undefined) {
        filter.isDefault = isDefault === "true";
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { isDefault: -1, updatedAt: -1 },
        select:
          "promptId categoryCode creditCode categoryName creditName leedVersion isDefault filePath fileUrl fileName inputFiles result createdAt updatedAt version createdBy lastModifiedBy",
      };

      const prompts = await LEEDPrompt.paginate(filter, options);

      const transformedPrompts = await Promise.all(
        prompts.docs.map(async (prompt) => {
          let content = "";
          try {
            content = await this.promptService.getFileContent(prompt.filePath);
            logger.info(
              `Successfully retrieved file content for prompt: ${prompt.promptId}`,
              {
                promptId: prompt.promptId,
                filePath: prompt.filePath,
                contentLength: content.length,
              }
            );
          } catch (fileError) {
            logger.error(
              `Failed to retrieve file content for prompt: ${prompt.promptId}`,
              {
                promptId: prompt.promptId,
                filePath: prompt.filePath,
                error: fileError.message,
              }
            );
            content = prompt.promptContent || "";
          }

          return {
            categoryCode: prompt.categoryCode,
            creditCode: prompt.creditCode,
            categoryName: prompt.categoryName,
            creditName: prompt.creditName,
            leedVersion: prompt.leedVersion,
            version: prompt.version,
            isDefault: prompt.isDefault,
            promptContent: content,
            updatedAt: prompt.updatedAt,
          };
        })
      );

      logger.info(`Retrieved credit prompts with simplified data structure`, {
        totalDocs: prompts.totalDocs,
        page: prompts.page,
        promptsWithContent: transformedPrompts.length,
      });

      return res.status(200).json({
        success: true,
        message: "Credit prompts retrieved successfully",
        data: {
          prompts: transformedPrompts,
          pagination: {
            currentPage: prompts.page,
            totalPages: prompts.totalPages,
            totalDocs: prompts.totalDocs,
            limit: prompts.limit,
            hasPrevPage: prompts.hasPrevPage,
            hasNextPage: prompts.hasNextPage,
          },
        },
      });
    } catch (error) {
      logger.error("Failed to get user prompts:", error);
      next(error);
    }
  }

  async getPromptVersionHistory(req, res, next) {
    try {
      const { categoryCode, creditCode, version } = req.params;
      const { version: versionQuery, isDefault: isDefaultQuery } =
        req.query || {};

      if (!categoryCode || !creditCode) {
        throw new ValidationError("Category code and credit code are required");
      }

      const filter = {
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        status: "active",
      };

      const versionSelector =
        typeof version !== "undefined" ? version : versionQuery;
      if (typeof versionSelector !== "undefined") {
        if (versionSelector === "default") {
          filter.isDefault = true;
        } else {
          const parsed = parseInt(versionSelector);
          if (!isNaN(parsed)) {
            filter.version = parsed;
          }
        }
      }

      if (typeof isDefaultQuery !== "undefined") {
        filter.isDefault = isDefaultQuery === "true";
      }

      logger.info("Building prompt version history filter", {
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
        filter,
        params: req.params,
        query: req.query,
      });

      const prompts = await LEEDPrompt.find(filter)
        .sort({ isDefault: -1, version: -1, updatedAt: -1 })
        .select(
          "version leedVersion isDefault createdAt updatedAt createdBy lastModifiedBy promptContent filePath fileUrl fileName samples"
        )
        .lean();

      if (!prompts || prompts.length === 0) {
        return res.status(404).json({
          success: false,
          error: {
            message: "No prompts found for the specified category and credit",
            code: "PROMPTS_NOT_FOUND",
          },
        });
      }

      const promptsWithContent = await Promise.all(
        prompts.map(async (prompt) => {
          let content = "";
          try {
            content = await this.promptService.getFileContent(prompt.filePath);
          } catch (fileError) {
            logger.error(
              `Failed to retrieve file content for prompt version ${prompt.version}:`,
              fileError
            );
            content = prompt.promptContent || "";
          }

          return {
            version: prompt.version,
            leedVersion: prompt.leedVersion,
            isDefault: prompt.isDefault,
            createdAt: prompt.createdAt,
            updatedAt: prompt.updatedAt,
            createdBy: prompt.createdBy,
            lastModifiedBy: prompt.lastModifiedBy,
            fileName: prompt.fileName,
            filePath: prompt.fileUrl,
            samples: prompt.samples ?? [],
            promptContent: content,
          };
        })
      );

      logger.info(`Retrieved version history for prompt`, {
        categoryCode,
        creditCode,
        totalVersions: promptsWithContent.length,
      });

      return res.status(200).json({
        success: true,
        message: "Prompt version history retrieved successfully",
        data: promptsWithContent,
      });
    } catch (error) {
      logger.error("Failed to get prompt version history:", error);
      next(error);
    }
  }

  /**
   * Add an AP (Accredited Professional) comment for a specific credit
   */
  async addAPComment(req, res, next) {
    try {
      const {
        creditCode,
        categoryCode,
        jobId,
        projectId,
        analysisStatus,
        commentText,
        originalAnalysisData,
      } = req.body;
      const userId = req.user.userId;
      const userName = req.user.fullName || req.user.email;

      logger.info(`Adding AP comment`, {
        userId,
        categoryCode,
        creditCode,
        analysisStatus,
        jobId,
      });

      // Process uploaded files if any
      let commentFiles = [];
      if (req.files && req.files.commentFiles) {
        const filesList = Array.isArray(req.files.commentFiles)
          ? req.files.commentFiles
          : [req.files.commentFiles];

        commentFiles = await this.promptService.uploadInputFiles(
          filesList,
          userId,
          categoryCode,
          creditCode,
          "ap-comments"
        );
      }

      // Find or create the LEED prompt document for this credit
      let leedPrompt = await LEEDPrompt.findOne({
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
      });

      if (!leedPrompt) {
        // Create a placeholder prompt document if one doesn't exist
        leedPrompt = new LEEDPrompt({
          categoryCode: categoryCode.toUpperCase(),
          creditCode: creditCode.toUpperCase(),
          categoryName: `${categoryCode.toUpperCase()} Category`,
          creditName: `${creditCode.toUpperCase()} Credit`,
          promptContent: `Default prompt for ${creditCode.toUpperCase()}`,
          isDefault: false,
          createdBy: userId,
          lastModifiedBy: userId,
          apComments: [],
        });
      }

      // Create the AP comment
      const apComment = {
        userId,
        userName,
        commentText,
        commentFiles,
        jobId,
        projectId,
        analysisStatus,
        originalAnalysisData: originalAnalysisData
          ? JSON.parse(originalAnalysisData)
          : null,
        isProcessed: false,
        createdAt: new Date(),
      };

      // Add the comment to the prompt
      leedPrompt.apComments.push(apComment);
      leedPrompt.lastModifiedBy = userId;
      leedPrompt.updatedAt = new Date();

      await leedPrompt.save();

      logger.info(`AP comment added successfully`, {
        userId,
        categoryCode,
        creditCode,
        commentId: apComment.commentId,
      });

      return res.status(201).json({
        success: true,
        message: "AP comment added successfully",
        data: {
          commentId: apComment.commentId,
          creditCode,
          categoryCode,
          analysisStatus,
        },
      });
    } catch (error) {
      logger.error("Failed to add AP comment:", error);
      next(error);
    }
  }

  /**
   * Get AP comments for a specific credit
   */
  async getAPComments(req, res, next) {
    try {
      const { categoryCode, creditCode } = req.params;
      const { page = 1, limit = 10, status, userId: filterUserId } = req.query;

      logger.info(`Getting AP comments`, {
        categoryCode,
        creditCode,
        page,
        limit,
        status,
        filterUserId,
      });

      const leedPrompt = await LEEDPrompt.findOne({
        categoryCode: categoryCode.toUpperCase(),
        creditCode: creditCode.toUpperCase(),
      });

      if (
        !leedPrompt ||
        !leedPrompt.apComments ||
        leedPrompt.apComments.length === 0
      ) {
        return res.status(200).json({
          success: true,
          message: "No AP comments found for this credit",
          data: {
            comments: [],
            pagination: {
              currentPage: parseInt(page),
              totalPages: 0,
              totalItems: 0,
              itemsPerPage: parseInt(limit),
            },
          },
        });
      }

      // Filter comments based on query parameters
      let filteredComments = leedPrompt.apComments;

      if (status) {
        filteredComments = filteredComments.filter(
          (comment) => comment.analysisStatus === status
        );
      }

      if (filterUserId) {
        filteredComments = filteredComments.filter(
          (comment) => comment.userId === filterUserId
        );
      }

      // Sort by creation date (newest first)
      filteredComments.sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );

      // Pagination
      const startIndex = (parseInt(page) - 1) * parseInt(limit);
      const endIndex = startIndex + parseInt(limit);
      const paginatedComments = filteredComments.slice(startIndex, endIndex);

      const pagination = {
        currentPage: parseInt(page),
        totalPages: Math.ceil(filteredComments.length / parseInt(limit)),
        totalItems: filteredComments.length,
        itemsPerPage: parseInt(limit),
      };

      logger.info(`Retrieved AP comments`, {
        categoryCode,
        creditCode,
        totalComments: filteredComments.length,
        returnedComments: paginatedComments.length,
      });

      return res.status(200).json({
        success: true,
        message: "AP comments retrieved successfully",
        data: {
          comments: paginatedComments,
          pagination,
        },
      });
    } catch (error) {
      logger.error("Failed to get AP comments:", error);
      next(error);
    }
  }
}

module.exports = new LEEDPromptController();
