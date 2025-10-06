const Project = require("../models/Project");
const Logger = require("@leed-ai/logger");
const { serviceCommunicator } = require("@leed-ai/event-bus");

const logger = new Logger("project-service-dashboard-controller");

class DashboardController {
  constructor() {
    this.getDashboardStats = this.getDashboardStats.bind(this);
    this.getDashboardProjects = this.getDashboardProjects.bind(this);
  }

  async getDashboardStats(req, res, next) {
    try {
      const {
        startDate,
        endDate,
        includeActivities = true,
        activitiesLimit = 10,
      } = req.query;

      let userTeamIds = [];
      try {
        const authHeader = req.headers.authorization;
        if (authHeader) {
          const teamResponse = await serviceCommunicator.get({
            service: "auth-service",
            endpoint: `/users/${req.user.userId}/teams`,
            timeout: 5000,
            token: authHeader.substring(7),
          });

          if (teamResponse && teamResponse.success && teamResponse.data) {
            if (Array.isArray(teamResponse.data.teamIds)) {
              userTeamIds = teamResponse.data.teamIds;
            } else if (
              teamResponse.data.data &&
              Array.isArray(teamResponse.data.data.teamIds)
            ) {
              userTeamIds = teamResponse.data.data.teamIds;
            } else if (Array.isArray(teamResponse.data.teams)) {
              userTeamIds = teamResponse.data.teams.map(
                (team) => team._id || team.id
              );
            } else if (Array.isArray(teamResponse.data)) {
              userTeamIds = teamResponse.data.map(
                (team) => team._id || team.id
              );
            }
          }
        }
      } catch (teamError) {
        logger.warn(
          "Failed to fetch user teams, proceeding without team-based access:",
          teamError.message
        );
      }

      const baseQuery = this._buildBaseQuery(req.user, userTeamIds);
      const dateRangeQuery = this._buildDateRangeQuery(startDate, endDate);
      const fullQuery = { ...baseQuery, ...dateRangeQuery };

      const authHeader = req.headers.authorization;
      const token =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.substring(7)
          : null;

      const [summaryStats, recentActivities] = await Promise.all([
        this._getSummaryStatistics(fullQuery, startDate, endDate),
        includeActivities
          ? this._getRecentActivities(
            baseQuery,
            activitiesLimit,
            req.user,
            token
          )
          : null,
      ]);

      logger.info("Dashboard stats retrieved successfully", {
        userId: req.user.userId,
        organizationId: req.user.organizationId,
        statsFiltered: true,
        teamBasedAccess: userTeamIds.length > 0,
      });

      res.json({
        success: true,
        message: "Dashboard stats retrieved successfully",
        data: {
          summary: summaryStats,
          recentActivities: recentActivities || [],
          filters: {
            dateRange: { startDate, endDate },
            organizationId: req.user.organizationId,
          },
        },
      });
    } catch (error) {
      logger.error("Error retrieving dashboard stats:", error);
      next(error);
    }
  }

  async getDashboardProjects(req, res, next) {
    try {
      let userTeamIds = [];
      try {
        const authHeader = req.headers.authorization;
        if (authHeader) {
          const teamResponse = await serviceCommunicator.get({
            service: "auth-service",
            endpoint: `/users/${req.user.userId}/teams`,
            timeout: 5000,
            token: authHeader.substring(7),
          });

          if (teamResponse && teamResponse.success && teamResponse.data) {
            if (Array.isArray(teamResponse.data.teamIds)) {
              userTeamIds = teamResponse.data.teamIds;
            } else if (
              teamResponse.data.data &&
              Array.isArray(teamResponse.data.data.teamIds)
            ) {
              userTeamIds = teamResponse.data.data.teamIds;
            } else if (Array.isArray(teamResponse.data.teams)) {
              userTeamIds = teamResponse.data.teams.map(
                (team) => team._id || team.id
              );
            } else if (Array.isArray(teamResponse.data)) {
              userTeamIds = teamResponse.data.map(
                (team) => team._id || team.id
              );
            }
          }
        }
      } catch (teamError) {
        logger.warn(
          "Failed to fetch user teams, proceeding without team-based access:",
          teamError.message
        );
      }

      const baseQuery = this._buildBaseQuery(req.user, userTeamIds);

      const authHeader = req.headers.authorization;
      const token =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.substring(7)
          : null;

      const projectsData = await this._getProjectsWithTeamMembers(
        req.query,
        baseQuery,
        req.user,
        token
      );

      logger.info("Dashboard projects retrieved successfully", {
        userId: req.user.userId,
        organizationId: req.user.organizationId,
        projectsCount: projectsData.projects.length,
        organizationFiltered: true,
        teamBasedAccess: userTeamIds.length > 0,
      });

      res.json({
        success: true,
        message: "Dashboard projects retrieved successfully",
        data: {
          ...projectsData,
          organizationId: req.user.organizationId,
          dateRange: {
            startDate: req.query.startDate,
            endDate: req.query.endDate,
          },
        },
      });
    } catch (error) {
      logger.error("Error retrieving dashboard projects:", error);
      next(error);
    }
  }

  _buildBaseQuery(user, userTeamIds = []) {
    const query = {
      isDeleted: false,
      organizationId: user.organizationId,
    };

    if (user.role !== "admin" && user.role !== "super_admin") {
      if (user.role === "company_admin") {
      } else {
        const accessConditions = [
          { createdBy: user.userId },
          { "assignedUsers.userId": user.userId },
        ];

        if (userTeamIds.length > 0) {
          accessConditions.push({
            "assignedTeams.teamId": { $in: userTeamIds },
          });

          accessConditions.push({ assignedTeam: { $in: userTeamIds } });
        }

        query.$or = accessConditions;
      }
    } else {
      if (user.organizationId) {
        query.organizationId = user.organizationId;
      }
    }

    return query;
  }

  _buildDateRangeQuery(startDate, endDate) {
    const dateQuery = {};
    const range = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!isNaN(start.getTime())) {
        start.setUTCHours(0, 0, 0, 0);
        range.$gte = start;
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        end.setUTCHours(0, 0, 0, 0);
        const nextDay = new Date(end);
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        range.$lt = nextDay;
      }
    }
    if (Object.keys(range).length > 0) {
      dateQuery.createdAt = range;
    }
    return dateQuery;
  }

  async _getSummaryStatistics(currentQuery, startDate, endDate) {
    const currentStats = await this._calculatePeriodStats(currentQuery);

    let previousStats = null;
    let percentageChanges = null;

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const duration = end.getTime() - start.getTime();

      const prevEnd = new Date(start.getTime());
      const prevStart = new Date(start.getTime() - duration);

      const previousQuery = {
        ...currentQuery,
        createdAt: {
          $gte: prevStart,
          $lte: prevEnd,
        },
      };

      previousStats = await this._calculatePeriodStats(previousQuery);
      percentageChanges = this._calculatePercentageChanges(
        currentStats,
        previousStats
      );
    }

    return {
      current: currentStats,
      previous: previousStats,
      changes: percentageChanges,
    };
  }

  async _calculatePeriodStats(query) {
    const [totalStats, statusStats, stageStats] = await Promise.all([
      Project.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalProjects: { $sum: 1 },
            avgCompletion: { $avg: "$progress.completionPercentage" },
            avgScore: { $avg: "$progress.currentScore" },
          },
        },
      ]),
      Project.aggregate([
        { $match: query },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
      Project.aggregate([
        { $match: query },
        {
          $group: {
            _id: "$stage",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const statusCounts = statusStats.reduce(
      (acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      },
      {
        completed: 0,
        active: 0,
        on_hold: 0,
        draft: 0,
        cancelled: 0,
        archived: 0,
      }
    );

    const stageCounts = stageStats.reduce((acc, stat) => {
      acc[stat._id] = stat.count;
      return acc;
    }, {});

    const totals = totalStats[0] || {
      totalProjects: 0,
      avgCompletion: 0,
      avgScore: 0,
    };

    return {
      totalProjects: totals.totalProjects,
      completedProjects: statusCounts.completed,
      activeProjects: statusCounts.active,
      onHoldProjects: statusCounts.on_hold,
      draftProjects: statusCounts.draft,
      cancelledProjects: statusCounts.cancelled,
      archivedProjects: statusCounts.archived,
      avgCompletion: Math.round(totals.avgCompletion || 0),
      avgScore: Math.round(totals.avgScore || 0),
      stageBreakdown: stageCounts,
    };
  }

  _calculatePercentageChanges(current, previous) {
    const calculateChange = (curr, prev) => {
      if (prev === 0) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 100);
    };

    return {
      totalProjects: calculateChange(
        current.totalProjects,
        previous.totalProjects
      ),
      completedProjects: calculateChange(
        current.completedProjects,
        previous.completedProjects
      ),
      activeProjects: calculateChange(
        current.activeProjects,
        previous.activeProjects
      ),
      onHoldProjects: calculateChange(
        current.onHoldProjects,
        previous.onHoldProjects
      ),
    };
  }

  async _getRecentActivities(baseQuery, limit, user, token) {
    try {
      const auditActivities = await this._getAuditActivities(
        user,
        token,
        limit
      );

      if (auditActivities.length === 0) {
        return this._getFallbackActivities(baseQuery, limit);
      }

      return auditActivities;
    } catch (error) {
      logger.error("Error fetching recent activities:", error);

      return this._getFallbackActivities(baseQuery, limit);
    }
  }

  async _getAuditActivities(user, token, limit) {
    try {
      const auditResponse = await serviceCommunicator.get({
        service: "audit-service",
        endpoint: `/logs`,
        timeout: 5000,
        token: token,
        params: {
          service: "project-service",
          limit: limit * 2,
          sort: "-timestamp",
          success: true,
        },
      });

      if (
        auditResponse &&
        auditResponse.success &&
        auditResponse.data &&
        auditResponse.data.events
      ) {
        const meaningfulActivities = auditResponse.data.events
          .filter((log) => this._isProjectActivity(log))
          .slice(0, limit);

        return meaningfulActivities.map((log) => ({
          id: log.eventId || log._id,
          projectName: this._extractProjectNameFromAudit(log),
          projectId: this._extractProjectIdFromAudit(log),
          activity: this._formatAuditActivity(log),
          timestamp: log.timestamp,
          type: this._determineAuditActivityType(log),
          user: {
            userId: log.userId || "system",
            email: log.userEmail || "system@example.com",
            name: log.userEmail || "System Activity",
          },
        }));
      }

      return [];
    } catch (error) {
      logger.warn("Failed to fetch audit activities:", error.message);
      return [];
    }
  }

  _isProjectActivity(log) {
    const meaningfulApis = [
      "/projects",
      "/dashboard/projects",
      "/dashboard/stats",
    ];

    return (
      meaningfulApis.some((api) => log.api && log.api.includes(api)) ||
      (log.action &&
        ["CREATE", "UPDATE", "DELETE"].some((action) =>
          log.action.includes(action)
        ))
    );
  }

  async _getFallbackActivities(baseQuery, limit) {
    const recentProjects = await Project.find(baseQuery)
      .sort({ updatedAt: -1 })
      .limit(limit)
      .select(
        "projectId name updatedAt status stage progress createdBy assignedUsers"
      );

    return recentProjects.map((project) => ({
      id: project.projectId,
      projectName: project.name,
      projectId: project.projectId,
      activity: `Project "${project.name}" was updated`,
      timestamp: project.updatedAt,
      type: this._determineActivityType(project),
    }));
  }

  _extractProjectNameFromAudit(log) {
    if (log.api && log.api.includes("/projects/")) {
      return "Project Activity";
    }
    return "System Activity";
  }

  _extractProjectIdFromAudit(log) {
    if (log.api && log.api.includes("/projects/")) {
      const match = log.api.match(/\/projects\/([a-f\d-]+)/);
      return match ? match[1] : null;
    }
    return null;
  }

  _formatAuditActivity(log) {
    if (log.api) {
      if (log.api.includes("/dashboard/projects"))
        return "Viewed dashboard projects";
      if (log.api.includes("/dashboard/stats"))
        return "Viewed dashboard statistics";
      if (log.api.includes("/projects") && log.method === "POST")
        return "Created new project";
      if (log.api.includes("/projects") && log.method === "PUT")
        return "Updated project details";
      if (log.api.includes("/projects") && log.method === "DELETE")
        return "Deleted project";
      if (log.api.includes("/projects") && log.method === "GET")
        return "Viewed project details";
      if (log.api.includes("/documents")) return "Document activity";
      if (log.api.includes("/reports")) return "Generated report";
      if (log.api.includes("/teams")) return "Team management activity";
    }

    const actionMap = {
      CREATE_PROJECT: "Created new project",
      UPDATE_PROJECT: "Updated project details",
      DELETE_PROJECT: "Deleted project",
      UPLOAD_DOCUMENT: "Uploaded document",
      UPDATE_PROGRESS: "Updated project progress",
      ASSIGN_TEAM: "Assigned team to project",
      UPDATE_STATUS: "Changed project status",
      ADD_COMMENT: "Added comment",
      GENERATE_REPORT: "Generated report",
      READ: "Viewed content",
    };

    if (actionMap[log.action]) {
      return actionMap[log.action];
    }

    return `${log.action.replace(/_/g, " ").toLowerCase()}`;
  }

  _determineAuditActivityType(log) {
    if (log.action.includes("CREATE")) return "creation";
    if (log.action.includes("UPDATE") || log.action.includes("EDIT"))
      return "update";
    if (log.action.includes("DELETE") || log.action.includes("REMOVE"))
      return "deletion";
    if (log.action.includes("ASSIGN") || log.action.includes("TEAM"))
      return "assignment";
    if (log.action.includes("UPLOAD") || log.action.includes("DOCUMENT"))
      return "document";
    return "general";
  }

  _determineActivityType(project) {
    if (project.progress?.completionPercentage >= 100) return "completion";
    if (project.status === "active") return "update";
    if (project.assignedUsers?.length > 0) return "assignment";
    return "general";
  }

  async _getProjectsWithTeamMembers(queryParams, baseQuery, user, token) {
    const {
      page = 1,
      limit = parseInt(process.env.DEFAULT_PAGE_SIZE) || 10,
      search,
      status,
      stage,
      guideline,
      targetLevel,
      startDate,
      endDate,
      sortBy = "updatedAt",
      sortOrder = "desc",
    } = queryParams;

    const projectQuery = { ...baseQuery };

    if (search) {
      projectQuery.$or = [
        { name: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    if (status && status.length > 0) {
      projectQuery.status = { $in: status };
    }

    if (stage && stage.length > 0) {
      projectQuery.stage = { $in: stage };
    }

    if (guideline && guideline.length > 0) {
      projectQuery["leedConfigurations.selectedGuideline"] = { $in: guideline };
    }

    if (targetLevel && targetLevel.length > 0) {
      projectQuery.targetLevel = { $in: targetLevel };
    }

    const dateRangeQuery = this._buildDateRangeQuery(startDate, endDate);
    Object.assign(projectQuery, dateRangeQuery);

    const sortConfig = {};
    sortConfig[sortBy] = sortOrder === "desc" ? -1 : 1;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [projects, totalCount] = await Promise.all([
      Project.find(projectQuery)
        .sort(sortConfig)
        .skip(skip)
        .limit(parseInt(limit))
        .select(
          "projectId name stage status targetLevel progress updatedAt createdAt assignedUsers leedConfigurations assignedTeam assignedTeams"
        ),
      Project.countDocuments(projectQuery),
    ]);

    const projectsWithTeamMembers = await this._enrichProjectsWithTeamData(
      projects,
      user,
      token
    );

    const transformedProjects = projectsWithTeamMembers.map((project) => ({
      projectId: project.projectId,
      name: project.name,
      guideline: this._formatGuideline(
        project.leedConfigurations?.selectedGuideline || "BD+C"
      ),
      stage: this._formatStage(project.stage),
      lastUpdate: project.updatedAt,
      completion: project.progress?.completionPercentage || 0,
      status: project.status,
      targetLevel: project.targetLevel,
      teamMembers: project.teamMembers || [],
      assignedTeam: project.assignedTeam,
      assignedTeams: project.assignedTeams,
      teamInfo: project.assignedTeam
        ? {
          teamId: project.assignedTeam,
          name: project.teamName || "Team",
        }
        : null,
    }));

    const totalPages = Math.ceil(totalCount / parseInt(limit));

    return {
      projects: transformedProjects,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalCount,
        hasNextPage: parseInt(page) < totalPages,
        hasPrevPage: parseInt(page) > 1,
        limit: parseInt(limit),
        from: skip + 1,
        to: Math.min(skip + parseInt(limit), totalCount),
      },
      filters: {
        status,
        stage,
        guideline,
        targetLevel,
        search,
        startDate,
        endDate,
      },
      sorting: {
        sortBy,
        sortOrder,
      },
    };
  }

  async _enrichProjectsWithTeamData(projects, user, token) {
    try {
      const projectsWithTeams = projects.filter(
        (project) => project.assignedTeam
      );

      if (projectsWithTeams.length === 0) {
        return projects;
      }

      const teamIds = [
        ...new Set(projectsWithTeams.map((project) => project.assignedTeam)),
      ];
      logger.info(`Fetching team data for ${teamIds.length} unique teams`);

      const teamDataMap = new Map();

      const teamPromises = teamIds.map(async (teamId) => {
        try {
          const teamResponse = await serviceCommunicator.get({
            service: "auth-service",
            endpoint: `/teams/${teamId}/members`,
            timeout: 10000,
            token: token,
          });

          if (teamResponse && teamResponse.success && teamResponse.data) {
            let members = [];

            if (teamResponse.data.members) {
              members = teamResponse.data.members;
            } else if (Array.isArray(teamResponse.data)) {
              members = teamResponse.data;
            } else if (
              teamResponse.data.data &&
              teamResponse.data.data.members
            ) {
              members = teamResponse.data.data.members;
            }

            teamDataMap.set(teamId, members);
            logger.debug(
              `Fetched ${members.length} members for team ${teamId}`
            );
          } else {
            logger.warn(`Invalid or unsuccessful response for team ${teamId}`);
            teamDataMap.set(teamId, []);
          }
        } catch (error) {
          logger.error(`Failed to fetch team data for team ${teamId}:`, {
            message: error.message,
            status: error.response?.status,
            statusText: error.response?.statusText,
          });
          teamDataMap.set(teamId, []);
        }
      });

      await Promise.allSettled(teamPromises);

      let enrichedCount = 0;
      projects.forEach((project) => {
        if (project.assignedTeam && teamDataMap.has(project.assignedTeam)) {
          const teamMembers = teamDataMap.get(project.assignedTeam);
          project.teamMembers = teamMembers;
          if (teamMembers.length > 0) {
            enrichedCount++;
          }
        } else {
          project.teamMembers = [];
        }
      });

      logger.info(
        projects,
        `Successfully enriched ${enrichedCount} projects with team member data`
      );
      return projects;
    } catch (error) {
      logger.error("Error enriching projects with team data:", error);
      return projects;
    }
  }

  _formatStage(stage) {
    const stageMap = {
      pre_concept: "Pre-concept",
      concept: "Concept",
      detailed: "Detailed",
      schematic: "Schematic",
      construction: "Construction",
      post_construction: "Post-construction",
    };

    return stageMap[stage] || stage;
  }

  _formatGuideline(guideline) {
    const guidelineMap = {
      "BD+C": "LEED BD+C",
      "ID+C": "LEED ID+C",
      "O+M": "LEED O+M",
      ND: "LEED ND",
      Homes: "LEED Homes",
      Cities: "LEED Cities",
    };

    return guidelineMap[guideline] || `LEED ${guideline}`;
  }
}

module.exports = new DashboardController();

