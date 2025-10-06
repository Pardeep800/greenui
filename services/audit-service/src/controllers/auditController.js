const AuditLog = require("../models/AuditLog");
const Logger = require("@leed-ai/logger");

const logger = new Logger("audit-controller");

async function getProjectStats(projectId, options = {}) {
  try {
    const { startDate, endDate } = options;

    const filter = { projectId };

    if (startDate || endDate) {
      filter.timestamp = {};
      if (startDate) filter.timestamp.$gte = new Date(startDate);
      if (endDate) filter.timestamp.$lte = new Date(endDate);
    }

    const stats = await AuditLog.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          successfulRequests: { $sum: { $cond: ["$success", 1, 0] } },
          failedRequests: { $sum: { $cond: ["$success", 0, 1] } },
          avgDuration: { $avg: "$duration" },
          totalFileUploads: {
            $sum: {
              $cond: [
                { $gt: ["$documentDetails.fileCount", 0] },
                "$documentDetails.fileCount",
                0,
              ],
            },
          },
          totalDataSize: {
            $sum: {
              $cond: [
                { $gt: ["$documentDetails.totalSize", 0] },
                "$documentDetails.totalSize",
                0,
              ],
            },
          },
          services: { $addToSet: "$service" },
          categories: { $addToSet: "$documentDetails.category" },
          operationTypes: { $addToSet: "$metadata.operationType" },
        },
      },
    ]);

    const baseStats = stats[0] || {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      avgDuration: 0,
      totalFileUploads: 0,
      totalDataSize: 0,
      services: [],
      categories: [],
      operationTypes: [],
    };

    return {
      ...baseStats,
      successRate:
        baseStats.totalRequests > 0
          ? (
              (baseStats.successfulRequests / baseStats.totalRequests) *
              100
            ).toFixed(2)
          : 0,
      servicesUsed: baseStats.services.filter(Boolean).length,
      categoriesUsed: baseStats.categories.filter(Boolean).length,
    };
  } catch (error) {
    logger.error("Error calculating project stats:", error);
    return null;
  }
}

async function getOrganizationStats(organizationId, options = {}) {
  try {
    const { startDate, endDate } = options;

    const filter = { organizationId };

    if (startDate || endDate) {
      filter.timestamp = {};
      if (startDate) filter.timestamp.$gte = new Date(startDate);
      if (endDate) filter.timestamp.$lte = new Date(endDate);
    }

    const stats = await AuditLog.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          successfulRequests: { $sum: { $cond: ["$success", 1, 0] } },
          failedRequests: { $sum: { $cond: ["$success", 0, 1] } },
          uniqueProjects: { $addToSet: "$projectId" },
          uniqueUsers: { $addToSet: "$userId" },
          services: { $addToSet: "$service" },
          totalFileUploads: {
            $sum: {
              $cond: [
                { $gt: ["$documentDetails.fileCount", 0] },
                "$documentDetails.fileCount",
                0,
              ],
            },
          },
          totalDataSize: {
            $sum: {
              $cond: [
                { $gt: ["$documentDetails.totalSize", 0] },
                "$documentDetails.totalSize",
                0,
              ],
            },
          },
        },
      },
    ]);

    const baseStats = stats[0] || {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      uniqueProjects: [],
      uniqueUsers: [],
      services: [],
      totalFileUploads: 0,
      totalDataSize: 0,
    };

    return {
      ...baseStats,
      successRate:
        baseStats.totalRequests > 0
          ? (
              (baseStats.successfulRequests / baseStats.totalRequests) *
              100
            ).toFixed(2)
          : 0,
      projectCount: baseStats.uniqueProjects.filter(Boolean).length,
      userCount: baseStats.uniqueUsers.filter(Boolean).length,
      servicesUsed: baseStats.services.filter(Boolean).length,
    };
  } catch (error) {
    logger.error("Error calculating organization stats:", error);
    return null;
  }
}

const auditController = {
  async getLogs(req, res) {
    try {
      const {
        page = 1,
        limit = 50,
        service,
        action,
        userId,
        success,
        startDate,
        endDate,

        projectId,
        organizationId,
        category,
        folderType,
        operationType,
        severity,
        batchOperation,
      } = req.query;

      const filter = {};

      if (service) filter.service = service;
      if (action) filter.action = action;
      if (userId) filter.userId = userId;
      if (success !== undefined) filter.success = success === "true";

      if (projectId) filter.projectId = projectId;
      if (organizationId) filter.organizationId = organizationId;
      if (category) filter["documentDetails.category"] = category;
      if (folderType) filter["documentDetails.folderType"] = folderType;
      if (operationType) filter["metadata.operationType"] = operationType;
      if (severity) filter["metadata.severity"] = severity;
      if (batchOperation !== undefined) {
        filter["metadata.batchOperation"] = batchOperation === "true";
      }

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: {
          events: result.docs,
          stats: null,
        },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching audit logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch audit logs",
        error: error.message,
      });
    }
  },

  async getProjectLogs(req, res) {
    try {
      const { projectId } = req.params;
      const {
        page = 1,
        limit = 50,
        service,
        action,
        api,
        startDate,
        endDate,
        category,
        folderType,
        operationType,
        method,
        status,
        success,
      } = req.query;

      if (!projectId) {
        return res.status(400).json({
          success: false,
          message: "Project ID is required",
        });
      }

      const filter = { projectId };

      if (service) filter.service = service;

      if (action) filter.action = action;

      if (api) {
        filter.api = { $regex: api, $options: "i" };
      }

      if (method) filter.method = method.toUpperCase();

      if (status) filter.status = parseInt(status);

      if (success !== undefined) filter.success = success === "true";

      if (category) filter["documentDetails.category"] = category;
      if (folderType) filter["documentDetails.folderType"] = folderType;
      if (operationType) filter["metadata.operationType"] = operationType;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const paginationOptions = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, paginationOptions);

      res.json({
        success: true,
        data: {
          projectId,
          events: result.docs,
          stats: await getProjectStats(projectId, { startDate, endDate }),
          filters: {
            service,
            action,
            api,
            method,
            status,
            success,
            category,
            folderType,
            operationType,
            startDate,
            endDate,
          },
        },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching project audit logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch project audit logs",
        error: error.message,
      });
    }
  },

  async getProjectStats(projectId, options = {}) {
    try {
      const { startDate, endDate } = options;

      const filter = { projectId };

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const stats = await AuditLog.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            successfulRequests: { $sum: { $cond: ["$success", 1, 0] } },
            failedRequests: { $sum: { $cond: ["$success", 0, 1] } },
            avgDuration: { $avg: "$duration" },
            totalFileUploads: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.fileCount", 0] },
                  "$documentDetails.fileCount",
                  0,
                ],
              },
            },
            totalDataSize: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.totalSize", 0] },
                  "$documentDetails.totalSize",
                  0,
                ],
              },
            },
            services: { $addToSet: "$service" },
            categories: { $addToSet: "$documentDetails.category" },
            operationTypes: { $addToSet: "$metadata.operationType" },
          },
        },
      ]);

      const baseStats = stats[0] || {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        avgDuration: 0,
        totalFileUploads: 0,
        totalDataSize: 0,
        services: [],
        categories: [],
        operationTypes: [],
      };

      return {
        ...baseStats,
        successRate:
          baseStats.totalRequests > 0
            ? (
                (baseStats.successfulRequests / baseStats.totalRequests) *
                100
              ).toFixed(2)
            : 0,
        servicesUsed: baseStats.services.filter(Boolean).length,
        categoriesUsed: baseStats.categories.filter(Boolean).length,
      };
    } catch (error) {
      logger.error("Error calculating project stats:", error);
      return null;
    }
  },

  async getOrganizationLogs(req, res) {
    try {
      const { organizationId } = req.params;
      const {
        page = 1,
        limit = 50,
        service,
        action,
        startDate,
        endDate,
        projectId,
      } = req.query;

      if (!organizationId) {
        return res.status(400).json({
          success: false,
          message: "Organization ID is required",
        });
      }

      const filter = { organizationId };
      if (service) filter.service = service;
      if (action) filter.action = action;
      if (projectId) filter.projectId = projectId;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: {
          organizationId,
          events: result.docs,
          stats: await getOrganizationStats(organizationId, {
            startDate,
            endDate,
          }),
        },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching organization audit logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch organization audit logs",
        error: error.message,
      });
    }
  },

  async getOrganizationStats(organizationId, options = {}) {
    try {
      const { startDate, endDate } = options;

      const filter = { organizationId };

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const stats = await AuditLog.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            successfulRequests: { $sum: { $cond: ["$success", 1, 0] } },
            failedRequests: { $sum: { $cond: ["$success", 0, 1] } },
            uniqueProjects: { $addToSet: "$projectId" },
            uniqueUsers: { $addToSet: "$userId" },
            services: { $addToSet: "$service" },
            totalFileUploads: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.fileCount", 0] },
                  "$documentDetails.fileCount",
                  0,
                ],
              },
            },
            totalDataSize: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.totalSize", 0] },
                  "$documentDetails.totalSize",
                  0,
                ],
              },
            },
          },
        },
      ]);

      const baseStats = stats[0] || {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        uniqueProjects: [],
        uniqueUsers: [],
        services: [],
        totalFileUploads: 0,
        totalDataSize: 0,
      };

      return {
        ...baseStats,
        successRate:
          baseStats.totalRequests > 0
            ? (
                (baseStats.successfulRequests / baseStats.totalRequests) *
                100
              ).toFixed(2)
            : 0,
        projectCount: baseStats.uniqueProjects.filter(Boolean).length,
        userCount: baseStats.uniqueUsers.filter(Boolean).length,
        servicesUsed: baseStats.services.filter(Boolean).length,
      };
    } catch (error) {
      logger.error("Error calculating organization stats:", error);
      return null;
    }
  },

  async getDocumentUploadStats(req, res) {
    try {
      const {
        projectId,
        organizationId,
        startDate,
        endDate,
        timeframe = "24h",
      } = req.query;

      if (!projectId && !organizationId) {
        return res.status(400).json({
          success: false,
          message: "Either projectId or organizationId is required",
        });
      }

      const filter = {
        service: "document-service",
        $or: [{ api: { $regex: /upload/ } }, { action: "CREATE" }],
      };

      if (projectId) filter.projectId = projectId;
      if (organizationId) filter.organizationId = organizationId;

      if (!startDate && !endDate) {
        const now = new Date();
        const timeframeHours = {
          "1h": 1,
          "24h": 24,
          "7d": 24 * 7,
          "30d": 24 * 30,
        };
        const hours = timeframeHours[timeframe] || 24;
        filter.timestamp = {
          $gte: new Date(now.getTime() - hours * 60 * 60 * 1000),
        };
      } else {
        if (startDate || endDate) {
          filter.timestamp = {};
          if (startDate) filter.timestamp.$gte = new Date(startDate);
          if (endDate) filter.timestamp.$lte = new Date(endDate);
        }
      }

      const stats = await AuditLog.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalUploadEvents: { $sum: 1 },
            totalFilesUploaded: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.fileCount", 0] },
                  "$documentDetails.fileCount",
                  0,
                ],
              },
            },
            totalBytesUploaded: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.totalSize", 0] },
                  "$documentDetails.totalSize",
                  0,
                ],
              },
            },
            successfulUploads: { $sum: { $cond: ["$success", 1, 0] } },
            failedUploads: { $sum: { $cond: ["$success", 0, 1] } },
            batchUploads: {
              $sum: { $cond: ["$metadata.batchOperation", 1, 0] },
            },
            categories: { $addToSet: "$documentDetails.category" },
            fileTypes: { $addToSet: "$documentDetails.fileTypes" },
            avgUploadDuration: { $avg: "$duration" },
          },
        },
      ]);

      const result = stats[0] || {
        totalUploadEvents: 0,
        totalFilesUploaded: 0,
        totalBytesUploaded: 0,
        successfulUploads: 0,
        failedUploads: 0,
        batchUploads: 0,
        categories: [],
        fileTypes: [],
        avgUploadDuration: 0,
      };

      result.fileTypes = result.fileTypes.flat().filter(Boolean);
      result.categories = result.categories.filter(Boolean);

      res.json({
        success: true,
        data: {
          timeframe,
          projectId,
          organizationId,
          uploadStats: {
            ...result,
            successRate:
              result.totalUploadEvents > 0
                ? (
                    (result.successfulUploads / result.totalUploadEvents) *
                    100
                  ).toFixed(2)
                : 0,
            avgFileSizeMB:
              result.totalFilesUploaded > 0
                ? (
                    result.totalBytesUploaded /
                    result.totalFilesUploaded /
                    (1024 * 1024)
                  ).toFixed(2)
                : 0,
          },
        },
      });
    } catch (error) {
      logger.error("Error fetching document upload stats:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch document upload stats",
        error: error.message,
      });
    }
  },

  async getStats(req, res) {
    try {
      const { service, startDate, endDate, projectId, organizationId } =
        req.query;

      const baseFilter = {};
      if (service) baseFilter.service = service;
      if (projectId) baseFilter.projectId = projectId;
      if (organizationId) baseFilter.organizationId = organizationId;

      if (startDate || endDate) {
        baseFilter.timestamp = {};
        if (startDate) baseFilter.timestamp.$gte = new Date(startDate);
        if (endDate) baseFilter.timestamp.$lte = new Date(endDate);
      }

      const stats = await AuditLog.aggregate([
        { $match: baseFilter },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            successfulRequests: { $sum: { $cond: ["$success", 1, 0] } },
            failedRequests: { $sum: { $cond: ["$success", 0, 1] } },
            avgDuration: { $avg: "$duration" },
            maxDuration: { $max: "$duration" },
            minDuration: { $min: "$duration" },
            uniqueUsers: { $addToSet: "$userId" },
            uniqueProjects: { $addToSet: "$projectId" },
            uniqueOrganizations: { $addToSet: "$organizationId" },
            uniqueServices: { $addToSet: "$service" },
            apiEndpoints: { $push: "$api" },
            actions: { $push: "$action" },
            statusCodes: { $push: "$status" },
            documentUploads: {
              $sum: {
                $cond: [
                  { $gt: ["$documentDetails.fileCount", 0] },
                  "$documentDetails.fileCount",
                  0,
                ],
              },
            },
          },
        },
      ]);

      const baseStats = stats[0] || {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        avgDuration: 0,
        maxDuration: 0,
        minDuration: 0,
        uniqueUsers: [],
        uniqueProjects: [],
        uniqueOrganizations: [],
        uniqueServices: [],
        apiEndpoints: [],
        actions: [],
        statusCodes: [],
        documentUploads: 0,
      };

      const successRate =
        baseStats.totalRequests > 0
          ? (
              (baseStats.successfulRequests / baseStats.totalRequests) *
              100
            ).toFixed(2)
          : 0;

      const apiStats = baseStats.apiEndpoints.reduce((acc, api) => {
        acc[api] = (acc[api] || 0) + 1;
        return acc;
      }, {});

      const actionStats = baseStats.actions.reduce((acc, action) => {
        acc[action] = (acc[action] || 0) + 1;
        return acc;
      }, {});

      const statusCodeStats = baseStats.statusCodes.reduce((acc, code) => {
        if (code) {
          acc[code] = (acc[code] || 0) + 1;
        }
        return acc;
      }, {});

      res.json({
        success: true,
        data: {
          overview: {
            totalRequests: baseStats.totalRequests,
            successfulRequests: baseStats.successfulRequests,
            failedRequests: baseStats.failedRequests,
            successRate: parseFloat(successRate),
            uniqueUsersCount: baseStats.uniqueUsers.filter((u) => u).length,
            uniqueProjectsCount: baseStats.uniqueProjects.filter((p) => p)
              .length,
            uniqueOrganizationsCount: baseStats.uniqueOrganizations.filter(
              (o) => o
            ).length,
            uniqueServicesCount: baseStats.uniqueServices.filter((s) => s)
              .length,
            documentUploadsCount: baseStats.documentUploads,
          },
          performance: {
            avgDuration: Math.round(baseStats.avgDuration || 0),
            maxDuration: baseStats.maxDuration || 0,
            minDuration: baseStats.minDuration || 0,
          },
          breakdown: {
            byApi: apiStats,
            byAction: actionStats,
            byStatusCode: statusCodeStats,
          },
          filters: {
            service,
            projectId,
            organizationId,
            startDate,
            endDate,
          },
        },
      });
    } catch (error) {
      logger.error("Error fetching enhanced audit stats:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch audit stats",
        error: error.message,
      });
    }
  },

  async getSecurityEvents(req, res) {
    try {
      const { startDate, endDate, limit = 50 } = req.query;

      const events = await AuditLog.findSecurityEvents({
        startDate,
        endDate,
        limit: parseInt(limit),
      });

      res.json({
        success: true,
        data: { events },
      });
    } catch (error) {
      logger.error("Error fetching security events:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch security events",
        error: error.message,
      });
    }
  },

  async getErrorEvents(req, res) {
    try {
      const { page = 1, limit = 50, service, startDate, endDate } = req.query;

      const filter = { success: false };
      if (service) filter.service = service;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: { events: result.docs },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching error events:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch error events",
        error: error.message,
      });
    }
  },

  async getUserLogs(req, res) {
    try {
      const { userId } = req.params;
      const {
        page = 1,
        limit = 50,
        service,
        action,
        startDate,
        endDate,
      } = req.query;

      if (!userId) {
        return res.status(400).json({
          success: false,
          message: "User ID is required",
        });
      }

      const filter = { userId };
      if (service) filter.service = service;
      if (action) filter.action = action;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: { events: result.docs },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching user logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch user logs",
        error: error.message,
      });
    }
  },

  async getServiceLogs(req, res) {
    try {
      const { service } = req.params;
      const {
        page = 1,
        limit = 50,
        action,
        userId,
        startDate,
        endDate,
        projectId,
      } = req.query;

      if (!service) {
        return res.status(400).json({
          success: false,
          message: "Service name is required",
        });
      }

      const filter = { service };
      if (action) filter.action = action;
      if (userId) filter.userId = userId;
      if (projectId) filter.projectId = projectId;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: { events: result.docs },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error fetching service logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to fetch service logs",
        error: error.message,
      });
    }
  },

  async searchLogs(req, res) {
    try {
      const {
        q,
        page = 1,
        limit = 50,
        service,
        action,
        startDate,
        endDate,
        projectId,
        organizationId,
      } = req.query;

      if (!q) {
        return res.status(400).json({
          success: false,
          message: "Search query is required",
        });
      }

      const filter = {
        $or: [
          { api: { $regex: q, $options: "i" } },
          { userEmail: { $regex: q, $options: "i" } },
          { action: { $regex: q, $options: "i" } },
          { "documentDetails.category": { $regex: q, $options: "i" } },
          {
            "documentDetails.filenames": {
              $elemMatch: { $regex: q, $options: "i" },
            },
          },
        ],
      };

      if (service) filter.service = service;
      if (action) filter.action = action;
      if (projectId) filter.projectId = projectId;
      if (organizationId) filter.organizationId = organizationId;

      if (startDate || endDate) {
        filter.timestamp = {};
        if (startDate) filter.timestamp.$gte = new Date(startDate);
        if (endDate) filter.timestamp.$lte = new Date(endDate);
      }

      const options = {
        page: parseInt(page),
        limit: Math.min(parseInt(limit), 100),
        sort: { timestamp: -1 },
        lean: true,
      };

      const result = await AuditLog.paginate(filter, options);

      res.json({
        success: true,
        data: { events: result.docs },
        pagination: {
          page: result.page,
          limit: result.limit,
          total: result.totalDocs,
          pages: result.totalPages,
          hasNextPage: result.hasNextPage,
          hasPrevPage: result.hasPrevPage,
        },
      });
    } catch (error) {
      logger.error("Error searching logs:", error);
      res.status(500).json({
        success: false,
        message: "Failed to search logs",
        error: error.message,
      });
    }
  },
};

module.exports = auditController;
