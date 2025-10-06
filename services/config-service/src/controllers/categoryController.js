const Logger = require("@leed-ai/logger");
const Category = require("../models/Category");
const storageFactory = require("../services/storageFactory");
const { serviceCommunicator } = require("@leed-ai/event-bus");

const logger = new Logger("category-controller");

class CategoryController {
  async getCategories(req, res, next) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        stage,
        leedVersion,
        typology,
        guidelines,
        projectId,
      } = req.query;

      let query = {};

      if (leedVersion) {
        query.leedVersion = leedVersion;
      }

      if (search) {
        query = {
          ...query,
          $or: [
            { categoryName: { $regex: search, $options: "i" } },
            { categoryCode: { $regex: search, $options: "i" } },
          ],
        };
      }

      // Stage filtering should be applied to credits, not categories
      // Remove stage from initial query - will be handled in findByTypology or additional filtering

      if (guidelines && guidelines !== "") {
        query.guidelines = guidelines;
      }

      // If projectId is provided, fetch project details to get typology
      let resolvedTypology = typology;

      if (projectId && !typology) {
        try {
          // Use serviceCommunicator to fetch project details
          const authHeader = req.headers.authorization;
          const token =
            authHeader && authHeader.startsWith("Bearer ")
              ? authHeader.substring(7)
              : null;

          const projectResponse = await serviceCommunicator.get({
            service: "project-service",
            endpoint: `/projects/${projectId}`,
            token: token,
            timeout: 5000,
          });

          const response = {
            success: projectResponse?.success || false,
            data:
              projectResponse?.data?.data?.project ||
              projectResponse?.data?.data ||
              null,
          };

          if (response?.success && response?.data?.typology) {
            resolvedTypology = response.data.typology;
          } else {
            logger.warn("Project not found or no typology set", {
              projectId,
              response: response
                ? {
                    success: response.success,
                    data: response.data
                      ? Object.keys(response.data)
                      : "no data",
                    hasTypology: response.data?.typology ? true : false,
                  }
                : "no response",
            });
          }
        } catch (error) {
          logger.warn(
            "Failed to fetch project details, proceeding without typology",
            {
              projectId,
              error: error.message,
            }
          );
        }
      }

      if (parseInt(limit) === 0) {
        let categories;

        // Use the new static method for typology-based queries
        if (resolvedTypology) {
          logger.info("Using findByTypology method");
          categories = await Category.findByTypology(
            resolvedTypology,
            leedVersion,
            stage,
            guidelines
          );
          logger.info(
            "findByTypology returned categories count:",
            categories.length
          );
        } else {
          logger.info("Using basic find with query:", query);
          categories = await Category.find(query).sort({ createdAt: -1 });
          logger.info(
            "Basic find returned categories count:",
            categories.length
          );
        }

        // Additional stage filtering if needed (only when not using typology)
        let filteredCategories = categories;
        if (stage && stage !== "" && !resolvedTypology) {
          logger.info("Applying additional stage filtering for stage:", stage);
          filteredCategories = categories.map((category) => {
            const categoryObj =
              typeof category.toObject === "function"
                ? category.toObject()
                : category;
            const originalCreditsCount = categoryObj.credits.length;
            categoryObj.credits = categoryObj.credits.filter(
              (credit) => credit.stage === stage
            );

            return categoryObj;
          });
        }

        return res.json({
          success: true,
          data: filteredCategories,
          pagination: {
            page: 1,
            limit: "All",
            total: filteredCategories.length,
            pages: 1,
            hasNext: false,
            hasPrev: false,
          },
          filters: {
            typology: resolvedTypology,
            leedVersion,
            stage,
            guidelines,
          },
        });
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { createdAt: -1 },
      };

      let result;
      if (resolvedTypology) {
        // For paginated results with typology, we need to handle this differently
        // since our findByTypology method returns processed objects, not mongoose documents
        const allCategories = await Category.findByTypology(
          resolvedTypology,
          leedVersion,
          stage,
          guidelines
        );

        // Manual pagination
        const startIndex = (parseInt(page) - 1) * parseInt(limit);
        const endIndex = startIndex + parseInt(limit);
        const paginatedCategories = allCategories.slice(startIndex, endIndex);

        result = {
          docs: paginatedCategories,
          page: parseInt(page),
          limit: parseInt(limit),
          totalDocs: allCategories.length,
          totalPages: Math.ceil(allCategories.length / parseInt(limit)),
          hasNextPage: endIndex < allCategories.length,
          hasPrevPage: parseInt(page) > 1,
        };
      } else {
        result = await Category.paginate(query, options);
      }

      let filteredDocs = result.docs;
      if (stage && stage !== "" && !resolvedTypology) {
        // Only apply additional stage filtering if typology filtering wasn't already applied
        filteredDocs = result.docs.map((category) => {
          const categoryObj =
            typeof category.toObject === "function"
              ? category.toObject()
              : category;
          categoryObj.credits = categoryObj.credits.filter(
            (credit) => credit.stage === stage
          );
          return categoryObj;
        });
      }

      res.json({
        success: true,
        data: filteredDocs,
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNext: result.hasNextPage,
          hasPrev: result.hasPrevPage,
        },
        filters: {
          typology: resolvedTypology,
          leedVersion,
          stage,
          guidelines,
        },
      });
    } catch (error) {
      logger.error("Error fetching categories:", error);
      next(error);
    }
  }

  async getCategory(req, res, next) {
    try {
      const { categoryId } = req.params;
      let category = await Category.findOne({ categoryId });

      if (!category) {
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      res.json({
        success: true,
        data: category,
      });
    } catch (error) {
      logger.error("Error fetching category:", error);
      next(error);
    }
  }

  async createCategory(req, res, next) {
    try {
      const { categoryName, categoryCode, stage, credits = [] } = req.body;

      const category = new Category({
        categoryName,
        categoryCode,
        stage,
        credits,
      });

      await category.save();

      logger.info(`Category created successfully: ${category.categoryId}`);
      res.status(201).json({
        success: true,
        message: "Category created successfully",
        data: category,
      });
    } catch (error) {
      logger.error("Error creating category:", error);
      next(error);
    }
  }

  async updateCategory(req, res, next) {
    try {
      const { categoryId } = req.params;
      const updates = req.body;

      const category = await Category.findOneAndUpdate(
        { categoryId },
        updates,
        { new: true, runValidators: true }
      );

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      logger.info(`Category updated successfully: ${categoryId}`);
      res.json({
        success: true,
        message: "Category updated successfully",
        data: category,
      });
    } catch (error) {
      logger.error("Error updating category:", error);
      next(error);
    }
  }

  async deleteCategory(req, res, next) {
    try {
      const { categoryId } = req.params;

      const category = await Category.findOneAndDelete({ categoryId });

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      logger.info(`Category deleted successfully: ${categoryId}`);
      res.json({
        success: true,
        message: "Category deleted successfully",
      });
    } catch (error) {
      logger.error("Error deleting category:", error);
      next(error);
    }
  }

  async getCreditsByCategory(req, res, next) {
    try {
      const { categoryId } = req.params;
      const { stage, page = 1, limit = 10 } = req.query;

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      let credits = category.credits;

      if (stage) {
        credits = credits.filter((credit) => credit.stage === stage);
      }

      if (parseInt(limit) === 0) {
        return res.json({
          success: true,
          data: credits,
          pagination: {
            page: 1,
            limit: "All",
            total: credits.length,
            pages: 1,
          },
          category: {
            categoryId: category.categoryId,
            categoryName: category.categoryName,
            categoryCode: category.categoryCode,
            stage: category.stage,
          },
        });
      }

      const skip = (page - 1) * limit;
      const paginatedCredits = credits.slice(skip, skip + parseInt(limit));
      const total = credits.length;

      res.json({
        success: true,
        data: paginatedCredits,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
        category: {
          categoryId: category.categoryId,
          categoryName: category.categoryName,
          categoryCode: category.categoryCode,
          stage: category.stage,
        },
      });
    } catch (error) {
      logger.error("Error fetching credits by category:", error);
      next(error);
    }
  }

  async addCreditToCategory(req, res, next) {
    try {
      const { categoryId } = req.params;
      const { creditName, points, stage, applicableFor } = req.body;

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      const newCredit = {
        creditName,
        points,
        stage,
        applicableFor,
        categoryId: category.categoryId, // Use the actual categoryId
      };

      category.credits.push(newCredit);
      await category.save();

      logger.info(
        `Credit added to category ${category.categoryId}: ${newCredit.creditId}`
      );
      res.status(201).json({
        success: true,
        message: "Credit added successfully",
        data: newCredit,
      });
    } catch (error) {
      logger.error("Error adding credit to category:", error);
      next(error);
    }
  }

  async updateCreditInCategory(req, res, next) {
    try {
      const { categoryId, creditId } = req.params;
      const updates = req.body;
      console.log(updates, creditId);

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Try to find credit by creditId first, then by creditCode
      let credit = category.credits.id(creditId);

      if (!credit) {
        // If not found by creditId, try to find by creditCode
        credit = category.credits.find((c) => c.creditCode === creditId);
      }

      if (!credit) {
        return res.status(404).json({
          success: false,
          message: "Credit not found",
        });
      }

      Object.assign(credit, updates);
      console.log(credit);
      await category.save();

      logger.info(
        `Credit updated in category ${category.categoryId}: ${credit.creditId || credit.creditCode}`
      );
      res.json({
        success: true,
        message: "Credit updated successfully",
        data: credit,
      });
    } catch (error) {
      logger.error("Error updating credit in category:", error);
      next(error);
    }
  }

  async deleteCreditFromCategory(req, res, next) {
    try {
      const { categoryId, creditId } = req.params;

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Try to find credit by creditId first, then by creditCode
      let creditIndex = category.credits.findIndex(
        (credit) => credit._id.toString() === creditId
      );

      if (creditIndex === -1) {
        // If not found by creditId, try to find by creditCode
        creditIndex = category.credits.findIndex(
          (credit) => credit.creditCode === creditId
        );
      }

      if (creditIndex === -1) {
        return res.status(404).json({
          success: false,
          message: "Credit not found",
        });
      }

      category.credits.splice(creditIndex, 1);
      await category.save();

      logger.info(
        `Credit deleted from category ${category.categoryId}: ${creditId}`
      );
      res.json({
        success: true,
        message: "Credit deleted successfully",
      });
    } catch (error) {
      logger.error("Error deleting credit from category:", error);
      next(error);
    }
  }

  async getAllCredits(req, res, next) {
    try {
      const {
        stage,
        search,
        page = 1,
        limit = 10,
        typology,
        leedVersion,
        guidelines,
      } = req.query;

      logger.info("Getting all credits with typology filtering", {
        stage,
        search,
        page,
        limit,
        typology,
        leedVersion,
        guidelines,
      });

      // If typology is specified, use the model's typology-aware method
      if (typology) {
        const categories = await Category.findByTypology(
          typology,
          leedVersion,
          stage,
          guidelines
        );

        let allCredits = [];
        categories.forEach((category) => {
          if (category.credits) {
            category.credits.forEach((credit) => {
              allCredits.push({
                ...credit,
                category: {
                  categoryId: category.categoryId,
                  categoryName: category.categoryName,
                  categoryCode: category.categoryCode,
                },
              });
            });
          }
        });

        // Apply search filter
        if (search) {
          allCredits = allCredits.filter(
            (credit) =>
              credit.creditName &&
              credit.creditName.toLowerCase().includes(search.toLowerCase())
          );
        }

        // Apply stage filter (if not already applied by typology filtering)
        if (stage) {
          allCredits = allCredits.filter((credit) => credit.stage === stage);
        }

        if (parseInt(limit) === 0) {
          return res.json({
            success: true,
            data: allCredits,
            pagination: {
              page: 1,
              limit: "All",
              total: allCredits.length,
              pages: 1,
            },
            filters: {
              typology,
              leedVersion,
              stage,
              guidelines,
            },
          });
        }

        // Manual pagination for typology-filtered results
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + parseInt(limit);
        const paginatedCredits = allCredits.slice(startIndex, endIndex);

        return res.json({
          success: true,
          data: paginatedCredits,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: allCredits.length,
            pages: Math.ceil(allCredits.length / limit),
          },
          filters: {
            typology,
            leedVersion,
            stage,
            guidelines,
          },
        });
      }

      // Original logic for non-typology queries
      let pipeline = [{ $unwind: "$credits" }];

      const matchConditions = {};
      if (leedVersion) {
        matchConditions.leedVersion = leedVersion;
      }
      if (stage) {
        matchConditions["credits.stage"] = stage;
      }
      if (search) {
        matchConditions["credits.creditName"] = {
          $regex: search,
          $options: "i",
        };
      }
      if (guidelines) {
        matchConditions.guidelines = guidelines;
      }

      if (Object.keys(matchConditions).length > 0) {
        pipeline.push({ $match: matchConditions });
      }

      pipeline.push({
        $project: {
          credit: "$credits",
          categoryInfo: {
            categoryId: "$categoryId",
            categoryName: "$categoryName",
            categoryCode: "$categoryCode",
          },
        },
      });

      if (parseInt(limit) === 0) {
        const credits = await Category.aggregate(pipeline);

        return res.json({
          success: true,
          data: credits.map((item) => ({
            ...item.credit,
            category: item.categoryInfo,
          })),
          pagination: {
            page: 1,
            limit: "All",
            total: credits.length,
            pages: 1,
          },
          filters: {
            leedVersion,
            stage,
            guidelines,
          },
        });
      }

      const skip = (page - 1) * limit;
      pipeline.push({ $skip: skip }, { $limit: parseInt(limit) });

      const [credits, totalResult] = await Promise.all([
        Category.aggregate(pipeline),
        Category.aggregate([
          { $unwind: "$credits" },
          ...(Object.keys(matchConditions).length > 0
            ? [{ $match: matchConditions }]
            : []),
          { $count: "total" },
        ]),
      ]);

      const total = totalResult.length > 0 ? totalResult[0].total : 0;

      res.json({
        success: true,
        data: credits.map((item) => ({
          ...item.credit,
          category: item.categoryInfo,
        })),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
        filters: {
          leedVersion,
          stage,
          guidelines,
        },
      });
    } catch (error) {
      logger.error("Error fetching all credits:", error);
      next(error);
    }
  }

  async updateCreditSamples(req, res, next) {
    try {
      const { categoryId, creditId } = req.params;

      let samples;
      if (req.isMultipart) {
        // For multipart, samples come as a JSON string
        try {
          samples = JSON.parse(req.body.samples);
        } catch (parseError) {
          logger.error("Failed to parse samples JSON string:", parseError);
          return res.status(400).json({
            success: false,
            message: "Invalid samples JSON format",
          });
        }
      } else {
        // For JSON, samples come directly
        samples = req.body.samples;
      }

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Try to find credit by creditId first, then by creditCode
      let credit = category.credits.id(creditId);

      if (!credit) {
        // If not found by creditId, try to find by creditCode
        credit = category.credits.find((c) => c.creditCode === creditId);
      }

      if (!credit) {
        return res.status(404).json({
          success: false,
          message: "Credit not found",
        });
      }

      // Initialize aiEngine if it doesn't exist
      if (!credit.aiEngine) {
        credit.aiEngine = {
          workflow: [],
          samples: [],
        };
      }

      // Prepare upsert containers
      const transformedSamples = [];
      const upsertedSamplesByName = new Map();
      let updatedCount = 0;
      let createdCount = 0;

      if (req.isMultipart) {
        logger.info("Processing multipart request", {
          filesCount: req.files ? req.files.length : 0,
          files: req.files
            ? req.files.map((f) => ({
                fieldname: f.fieldname,
                originalname: f.originalname,
              }))
            : [],
          bodyKeys: Object.keys(req.body),
          samples: samples,
          user: req.user?.email,
        });
      }

      // Index existing samples by name for efficient upsert
      const existingSamples = Array.isArray(credit.aiEngine?.samples)
        ? credit.aiEngine.samples
        : [];
      const existingByName = new Map();
      for (let idx = 0; idx < existingSamples.length; idx++) {
        const existing = existingSamples[idx];
        if (existing && typeof existing.name === "string") {
          existingByName.set(existing.name, { index: idx, sample: existing });
        }
      }

      // Process incoming samples and transform
      for (let i = 0; i < samples.length; i++) {
        const sample = samples[i];
        const transformed = {
          name: sample.name,
        };

        if (sample.type === "text") {
          transformed.text = sample.content;
          transformed.url = null;
        } else if (sample.type === "file") {
          // Handle file upload
          if (req.files && req.files.length > i) {
            const file = req.files[i];

            try {
              // Store file in Azure
              const fileInfo = await storageFactory.storeFile(file, {
                organizationId: req.user?.organizationId || "system",
                categoryId: category.categoryCode || category.categoryName, // Use category code if available
                creditId: credit.creditCode || credit.creditName, // Use credit code if available
                preserveOriginalName: true,
              });

              // Store full URL reference in the sample (not just blob path)
              transformed.url = fileInfo.url;
              transformed.text = null;

              logger.info(`File uploaded for sample: ${sample.name}`, {
                fileName: fileInfo.originalName,
                blobPath: fileInfo.blobPath,
                url: fileInfo.url,
                size: fileInfo.size,
                user: req.user?.email,
              });
            } catch (uploadError) {
              logger.error(
                `Failed to upload file for sample: ${sample.name}`,
                uploadError
              );
              throw new Error(
                `Failed to upload file for sample: ${sample.name}`
              );
            }
          } else {
            throw new Error(`File not found for sample: ${sample.name}`);
          }
        }

        // Mark transformed for upsert
        transformedSamples.push(transformed);
      }

      // Upsert by sample.name: update matching names, insert new ones, preserve unmatched existing samples
      const mergedSamples = [...existingSamples];
      for (const transformed of transformedSamples) {
        const match = existingByName.get(transformed.name);
        if (match) {
          // Update existing sample fields while preserving any additional properties
          mergedSamples[match.index] = {
            ...match.sample,
            name: transformed.name,
            text:
              typeof transformed.text !== "undefined"
                ? transformed.text
                : match.sample.text,
            url:
              typeof transformed.url !== "undefined"
                ? transformed.url
                : match.sample.url,
          };
          updatedCount++;
        } else {
          mergedSamples.push(transformed);
          createdCount++;
        }
      }

      // Apply merged result
      credit.aiEngine.samples = mergedSamples;

      await category.save();

      logger.info(
        `Samples updated for credit ${credit.creditId || credit.creditCode} in category ${category.categoryId || category.categoryCode}`,
        {
          incomingSampleCount: transformedSamples.length,
          updatedCount,
          createdCount,
          finalSampleCount: mergedSamples.length,
          fileCount: mergedSamples.filter((s) => s.url).length,
          textCount: mergedSamples.filter((s) => s.text).length,
          user: req.user?.email,
          isMultipart: req.isMultipart,
        }
      );

      res.json({
        success: true,
        message: "Credit samples updated successfully",
        data: {
          creditId: credit.creditId,
          samples: credit.aiEngine.samples,
        },
      });
    } catch (error) {
      logger.error("Error updating credit samples:", error);
      next(error);
    }
  }

  async deleteCreditSample(req, res, next) {
    try {
      const { categoryId, creditId, sampleIndex } = req.params;
      const parsedSampleIndex = parseInt(sampleIndex);

      // Try to find by categoryId first, then by categoryCode
      let category = await Category.findOne({ categoryId });

      if (!category) {
        // If not found by categoryId, try to find by categoryCode
        category = await Category.findOne({ categoryCode: categoryId });
      }

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      // Try to find credit by creditId first, then by creditCode
      let credit = category.credits.id(creditId);

      if (!credit) {
        // If not found by creditId, try to find by creditCode
        credit = category.credits.find((c) => c.creditCode === creditId);
      }

      if (!credit) {
        return res.status(404).json({
          success: false,
          message: "Credit not found",
        });
      }

      // Check if aiEngine and samples exist
      if (!credit.aiEngine || !credit.aiEngine.samples) {
        return res.status(404).json({
          success: false,
          message: "No samples found for this credit",
        });
      }

      // Check if sample index is valid
      if (parsedSampleIndex >= credit.aiEngine.samples.length) {
        return res.status(400).json({
          success: false,
          message: `Sample index ${parsedSampleIndex} is out of range. Total samples: ${credit.aiEngine.samples.length}`,
        });
      }

      const sampleToDelete = credit.aiEngine.samples[parsedSampleIndex];

      // If sample has a URL, delete the file from Azure (type is not stored in schema)
      if (sampleToDelete.url) {
        try {
          await storageFactory.deleteFile(sampleToDelete.url);
          logger.info(`File deleted from Azure: ${sampleToDelete.url}`, {
            categoryId: category.categoryId || category.categoryCode,
            creditId: credit.creditId || credit.creditCode,
            sampleIndex: parsedSampleIndex,
            user: req.user?.email,
          });
        } catch (deleteError) {
          logger.warn(
            `Failed to delete file from Azure: ${sampleToDelete.url}`,
            deleteError
          );
          // Continue with sample deletion even if file deletion fails
        }
      }

      // Remove the sample from the array
      const deletedSample = credit.aiEngine.samples.splice(
        parsedSampleIndex,
        1
      )[0];

      await category.save();

      logger.info(
        `Sample deleted from credit ${credit.creditId || credit.creditCode} in category ${category.categoryId || category.categoryCode}`,
        {
          sampleIndex: parsedSampleIndex,
          sampleName: deletedSample.name,
          sampleType: deletedSample.type,
          remainingSamples: credit.aiEngine.samples.length,
          user: req.user?.email,
        }
      );

      res.json({
        success: true,
        message: "Sample deleted successfully",
        data: {
          creditId: credit.creditId,
          deletedSample,
          remainingSamples: credit.aiEngine.samples.length,
          totalSamples: credit.aiEngine.samples.length,
        },
      });
    } catch (error) {
      logger.error("Error deleting credit sample:", error);
      next(error);
    }
  }
}

module.exports = new CategoryController();
