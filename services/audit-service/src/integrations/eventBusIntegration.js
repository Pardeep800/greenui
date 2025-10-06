const { getAuditEventSubscriber } = require("../events/eventSubscriber");

class AuditEventBusIntegration {
  constructor() {
    this.subscriber = null;
    this.isInitialized = false;
    this.auditBuffer = [];
    this.bufferFlushInterval = null;
    this.metricsCache = new Map();
  }

  async initialize() {
    try {
      console.log("🔄 Initializing Audit Service Event Bus Integration...");

      // Initialize subscriber (audit service primarily listens to events)
      this.subscriber = getAuditEventSubscriber();
      await this.subscriber.initialize();

      // Start metrics collection
      this.startMetricsCollection();

      this.isInitialized = true;
      console.log(
        "✅ Audit Service Event Bus Integration initialized successfully"
      );

      return {
        subscriber: this.subscriber,
      };
    } catch (error) {
      console.error(
        "❌ Failed to initialize Audit Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }

  // Audit Query and Reporting
  async generateAuditReport(reportData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Generate audit report based on criteria
      const report = await this.createAuditReport({
        ...reportData,
        ...requestContext,
      });

      return { success: true, report };
    } catch (error) {
      console.error("❌ Failed to generate audit report:", error);
      throw error;
    }
  }

  async getAuditLogs(queryData, req) {
    try {
      // Query audit logs from database
      const logs = await this.queryAuditLogs(queryData);

      return {
        success: true,
        logs,
        totalCount: logs.length,
        pagination: queryData.pagination,
      };
    } catch (error) {
      console.error("❌ Failed to get audit logs:", error);
      throw error;
    }
  }

  async getSecurityEvents(queryData, req) {
    try {
      // Query security-specific events
      const securityEvents = await this.querySecurityEvents(queryData);

      return {
        success: true,
        events: securityEvents,
        totalCount: securityEvents.length,
      };
    } catch (error) {
      console.error("❌ Failed to get security events:", error);
      throw error;
    }
  }

  // Real-time Monitoring and Metrics
  async getSystemMetrics(req) {
    try {
      const metrics = {
        eventProcessingRate: this.getEventProcessingRate(),
        errorRate: this.getErrorRate(),
        securityAlertsCount: this.getSecurityAlertsCount(),
        userActivityMetrics: this.getUserActivityMetrics(),
        systemHealthMetrics: this.getSystemHealthMetrics(),
        timestamp: new Date().toISOString(),
      };

      return { success: true, metrics };
    } catch (error) {
      console.error("❌ Failed to get system metrics:", error);
      throw error;
    }
  }

  async getComplianceReport(complianceData, req) {
    try {
      // Generate compliance report for regulations
      const report = await this.generateComplianceReport(complianceData);

      return { success: true, report };
    } catch (error) {
      console.error("❌ Failed to get compliance report:", error);
      throw error;
    }
  }

  // Security Monitoring
  async getSecurityDashboard(req) {
    try {
      const dashboard = {
        recentSecurityEvents: await this.getRecentSecurityEvents(),
        failedLoginAttempts: await this.getFailedLoginAttempts(),
        unauthorizedAccessAttempts: await this.getUnauthorizedAccessAttempts(),
        suspiciousActivities: await this.getSuspiciousActivities(),
        securityAlerts: await this.getActiveSecurityAlerts(),
        timestamp: new Date().toISOString(),
      };

      return { success: true, dashboard };
    } catch (error) {
      console.error("❌ Failed to get security dashboard:", error);
      throw error;
    }
  }

  // Performance Analytics
  async getPerformanceAnalytics(analyticsData, req) {
    try {
      const analytics = {
        systemPerformance: await this.getSystemPerformanceMetrics(
          analyticsData
        ),
        serviceMetrics: await this.getServiceMetrics(analyticsData),
        errorAnalysis: await this.getErrorAnalysis(analyticsData),
        userBehaviorAnalytics: await this.getUserBehaviorAnalytics(
          analyticsData
        ),
        timestamp: new Date().toISOString(),
      };

      return { success: true, analytics };
    } catch (error) {
      console.error("❌ Failed to get performance analytics:", error);
      throw error;
    }
  }

  // Alert Management
  async createAlert(alertData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Create security or system alert
      const alert = await this.createSystemAlert({
        ...alertData,
        ...requestContext,
        createdBy: req.user?.id,
      });

      return { success: true, alert };
    } catch (error) {
      console.error("❌ Failed to create alert:", error);
      throw error;
    }
  }

  // Data Retention and Archival
  async archiveOldAuditData(archivalData, req) {
    try {
      const requestContext = this.extractRequestContext(req);

      // Archive old audit data based on retention policy
      const result = await this.performDataArchival({
        ...archivalData,
        ...requestContext,
      });

      return { success: true, result };
    } catch (error) {
      console.error("❌ Failed to archive old audit data:", error);
      throw error;
    }
  }

  // Metrics Collection
  startMetricsCollection() {
    // Start collecting real-time metrics
    this.metricsInterval = setInterval(() => {
      this.collectRealTimeMetrics();
    }, 30000); // Every 30 seconds
  }

  collectRealTimeMetrics() {
    try {
      // Collect and cache current metrics
      const timestamp = new Date().toISOString();

      this.metricsCache.set("eventProcessingRate", {
        value: this.calculateEventProcessingRate(),
        timestamp,
      });

      this.metricsCache.set("errorRate", {
        value: this.calculateErrorRate(),
        timestamp,
      });

      this.metricsCache.set("systemHealth", {
        value: this.calculateSystemHealth(),
        timestamp,
      });
    } catch (error) {
      console.error("❌ Failed to collect real-time metrics:", error);
    }
  }

  // Helper methods for metrics calculation
  getEventProcessingRate() {
    const cached = this.metricsCache.get("eventProcessingRate");
    return cached?.value || 0;
  }

  getErrorRate() {
    const cached = this.metricsCache.get("errorRate");
    return cached?.value || 0;
  }

  getSecurityAlertsCount() {
    return this.metricsCache.get("securityAlerts")?.value || 0;
  }

  getUserActivityMetrics() {
    return {
      activeUsers: 0,
      totalSessions: 0,
      averageSessionDuration: 0,
    };
  }

  getSystemHealthMetrics() {
    const cached = this.metricsCache.get("systemHealth");
    return cached?.value || { status: "unknown" };
  }

  calculateEventProcessingRate() {
    // Implementation would calculate actual processing rate
    return Math.floor(Math.random() * 100); // Placeholder
  }

  calculateErrorRate() {
    // Implementation would calculate actual error rate
    return Math.random() * 5; // Placeholder
  }

  calculateSystemHealth() {
    // Implementation would calculate actual system health
    return { status: "healthy", uptime: "99.9%" };
  }

  // Database query methods (placeholders)
  async createAuditReport(reportData) {
    console.log("Creating audit report:", reportData);
    return { id: "report_123", status: "generated" };
  }

  async queryAuditLogs(queryData) {
    console.log("Querying audit logs:", queryData);
    return [];
  }

  async querySecurityEvents(queryData) {
    console.log("Querying security events:", queryData);
    return [];
  }

  async getRecentSecurityEvents() {
    return [];
  }

  async getFailedLoginAttempts() {
    return [];
  }

  async getUnauthorizedAccessAttempts() {
    return [];
  }

  async getSuspiciousActivities() {
    return [];
  }

  async getActiveSecurityAlerts() {
    return [];
  }

  async getSystemPerformanceMetrics(data) {
    return { cpu: 50, memory: 60, disk: 40 };
  }

  async getServiceMetrics(data) {
    return { services: {} };
  }

  async getErrorAnalysis(data) {
    return { totalErrors: 0, errorTypes: {} };
  }

  async getUserBehaviorAnalytics(data) {
    return { patterns: [] };
  }

  async createSystemAlert(alertData) {
    console.log("Creating system alert:", alertData);
    return { id: "alert_123", status: "created" };
  }

  async performDataArchival(archivalData) {
    console.log("Performing data archival:", archivalData);
    return { archivedRecords: 0 };
  }

  async generateComplianceReport(complianceData) {
    console.log("Generating compliance report:", complianceData);
    return { id: "compliance_123", status: "generated" };
  }

  extractRequestContext(req) {
    if (!req || typeof req !== "object") {
      return {
        ipAddress: "system",
        userAgent: "system",
        timestamp: new Date().toISOString(),
      };
    }

    return {
      ipAddress: req.ip || req.connection?.remoteAddress || "unknown",
      userAgent: req.get?.("User-Agent") || "unknown",
      timestamp: new Date().toISOString(),
    };
  }

  // Health check
  async getHealthStatus() {
    if (!this.isInitialized) {
      return { status: "not_initialized" };
    }

    try {
      const subscriberHealth = await this.subscriber.healthCheck();

      return {
        status: "healthy",
        subscriber: subscriberHealth,
        metricsCache: this.metricsCache.size,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Graceful shutdown
  async shutdown() {
    try {
      console.log("🔄 Shutting down Audit Service Event Bus Integration...");

      // Clear metrics interval
      if (this.metricsInterval) {
        clearInterval(this.metricsInterval);
      }

      if (this.subscriber) {
        await this.subscriber.disconnect();
      }

      this.isInitialized = false;
      console.log(
        "✅ Audit Service Event Bus Integration shut down successfully"
      );
    } catch (error) {
      console.error(
        "❌ Failed to shutdown Audit Service Event Bus Integration:",
        error
      );
      throw error;
    }
  }
}

// Singleton instance
let auditEventBusIntegration = null;

const getAuditEventBusIntegration = () => {
  if (!auditEventBusIntegration) {
    auditEventBusIntegration = new AuditEventBusIntegration();
  }
  return auditEventBusIntegration;
};

// Express route handlers with event integration
const createEventIntegratedHandlers = () => {
  return {
    // Get audit logs handler
    getAuditLogs: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const queryData = {
          startDate: req.query.startDate,
          endDate: req.query.endDate,
          eventType: req.query.eventType,
          userId: req.query.userId,
          service: req.query.service,
          pagination: {
            page: parseInt(req.query.page) || 1,
            limit: parseInt(req.query.limit) || 50,
          },
        };

        const result = await integration.getAuditLogs(queryData, req);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "AUDIT_QUERY_FAILED",
        });
      }
    },

    // Get system metrics handler
    getMetrics: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const result = await integration.getSystemMetrics(req);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "METRICS_FAILED",
        });
      }
    },

    // Get security dashboard handler
    getSecurityDashboard: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const result = await integration.getSecurityDashboard(req);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "SECURITY_DASHBOARD_FAILED",
        });
      }
    },

    // Generate audit report handler
    generateReport: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const reportData = {
          reportType: req.body.reportType,
          startDate: req.body.startDate,
          endDate: req.body.endDate,
          filters: req.body.filters || {},
          format: req.body.format || "json",
        };

        const result = await integration.generateAuditReport(reportData, req);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "REPORT_GENERATION_FAILED",
        });
      }
    },

    // Get performance analytics handler
    getAnalytics: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const analyticsData = {
          timeRange: req.query.timeRange || "24h",
          services: req.query.services ? req.query.services.split(",") : [],
          metrics: req.query.metrics ? req.query.metrics.split(",") : [],
        };

        const result = await integration.getPerformanceAnalytics(
          analyticsData,
          req
        );

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        res.status(400).json({
          success: false,
          error: error.message,
          code: error.code || "ANALYTICS_FAILED",
        });
      }
    },

    // Health check handler
    healthCheck: async (req, res) => {
      try {
        const integration = getAuditEventBusIntegration();
        const health = await integration.getHealthStatus();

        const statusCode = health.status === "healthy" ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: "error",
          error: error.message,
          timestamp: new Date().toISOString(),
        });
      }
    },
  };
};

module.exports = {
  AuditEventBusIntegration,
  getAuditEventBusIntegration,
  createEventIntegratedHandlers,
};
