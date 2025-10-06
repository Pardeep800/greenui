const Project = require("../models/Project");
const Logger = require("@leed-ai/logger");
const { CustomError, ErrorCodes } = require("@leed-ai/errors");
const {
  getEventBus,
  DOCUMENT_EVENTS,
  PROJECT_EVENTS,
  serviceCommunicator,
} = require("@leed-ai/event-bus");
const { v4: uuidv4 } = require("uuid");

const logger = new Logger("project-controller");

class ProjectController {
  constructor() {
    this.createProject = this.createProject.bind(this);
    this.getProjects = this.getProjects.bind(this);
    this.getAllProjectsMinimal = this.getAllProjectsMinimal.bind(this);
    this.getProject = this.getProject.bind(this);
    this.updateProject = this.updateProject.bind(this);
    this.deleteProject = this.deleteProject.bind(this);
    this.updateProjectStatus = this.updateProjectStatus.bind(this);
    this.assignUserToProject = this.assignUserToProject.bind(this);
    this._checkProjectAccess = this._checkProjectAccess.bind(this);
    this.removeUserFromProject = this.removeUserFromProject.bind(this);
    this.getProjectUsers = this.getProjectUsers.bind(this);
    this.addProjectAnalysis = this.addProjectAnalysis.bind(this);
    this.getProjectAnalysis = this.getProjectAnalysis.bind(this);
    this.getProjectProgress = this.getProjectProgress.bind(this);
    this.calculateProjectProgress = this.calculateProjectProgress.bind(this);
    this.searchProjects = this.searchProjects.bind(this);
    this.getProjectStats = this.getProjectStats.bind(this);
    this.bulkProjectOperation = this.bulkProjectOperation.bind(this);
    this.archiveProject = this.archiveProject.bind(this);
    this.restoreProject = this.restoreProject.bind(this);
    this.duplicateProject = this.duplicateProject.bind(this);
    this.exportProject = this.exportProject.bind(this);
  }

  async createProject(req, res, next) {
    try {
      const projectData = req.body;

      projectData.createdBy = req.user.userId;
      projectData.organizationId = req.user.organizationId;

      if (!projectData.projectId) {
        projectData.projectId = uuidv4();
      }

      const existingProject = await Project.findOne({
        name: projectData.name,
        organizationId: projectData.organizationId,
        isDeleted: false,
      });
      if (existingProject) {
        return next(
          new CustomError(
            "Project with this name already exists in the same organization",
            ErrorCodes.CONFLICT_ERROR,
            400
          )
        );
      }

      if (projectData.maxStorage) {
        if (!projectData.storage) {
          projectData.storage = {};
        }
        projectData.storage.maxStorage = projectData.maxStorage;
        delete projectData.maxStorage;
      }

      const project = new Project(projectData);

      if (projectData.assignedTeam) {
        project.assignedTeams.push({
          teamId: projectData.assignedTeam,
          assignedAt: new Date(),
        });
      }

      await project.save();

      try {
        const eventBus = getEventBus();

        if (projectData.assignedTeam) {
          const eventData = {
            projectId: project.projectId,
            projectName: project.name,
            projectType: project.typology,
            projectDescription: project.description,
            organizationId: project.organizationId,
            assignedTeamId: projectData.assignedTeam,
            invitedBy: req.user.fullName,
            invitedByEmail: req.user.email,
            projectOwner: projectData.projectOwner,
            requestedAt: new Date().toISOString(),
            correlationId: uuidv4(),
          };

          const eventId = await eventBus.publish(
            PROJECT_EVENTS.PROJECT_INVITATION_REQUESTED,
            eventData
          );

          logger.info(
            `Project invitation event published for project: ${project.projectId}`,
            {
              eventId,
              assignedTeamId: projectData.assignedTeam,
              correlationId: eventData.correlationId,
            }
          );
        } else {
          logger.info(
            `No team assigned to project ${project.projectId}, skipping invitation event`
          );
        }
      } catch (eventError) {
        logger.warn(
          "Failed to publish project invitation event:",
          eventError.message
        );
        console.error("Event publication error:", eventError);
      }

      try {
        const eventBus = getEventBus();

        const organizationName =
          req.user?.organizationName ||
          req.user?.organizationName ||
          project.organizationId ||
          "default-company";

        await eventBus.publish(
          DOCUMENT_EVENTS.FOLDER_STRUCTURE_CREATION_REQUESTED,
          {
            projectId: project.projectId,
            projectName: project.name,
            organizationId: project.organizationId,
            organizationName,
            userId: project.createdBy,
            requestedBy: project.createdBy,
            structureType: "LEED_PROJECT_STRUCTURE",
            requestedAt: new Date().toISOString(),
            correlationId: uuidv4(),
          }
        );

        logger.info(
          `Folder structure creation event published for project: ${project.projectId}`
        );
      } catch (eventError) {
        logger.warn(
          "Failed to publish folder structure creation event:",
          eventError.message
        );
      }

      try {
        const eventBus = getEventBus();
        await eventBus.publish(
          PROJECT_EVENTS.PROJECT_CREATED,
          {
            projectId: project.projectId,
            projectName: project.name,
            organizationId: project.organizationId,
            createdBy: project.createdBy,
            createdAt: new Date().toISOString(),
            correlationId: uuidv4(),
          }
        );

        logger.info(
          `Project created event published for project: ${project.projectId}`
        );
      } catch (eventError) {
        logger.warn(
          "Failed to publish project created event:",
          eventError.message
        );
      }

      logger.info(`Project created successfully: ${project.projectId}`, {
        projectId: project.projectId,
        name: project.name,
        organizationId: project.organizationId,
        createdBy: project.createdBy,
      });

      res.status(201).json({
        success: true,
        message: "Project created successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error creating project:", error);

      if (error.code === 11000) {
        return next(
          new CustomError(
            "Project with this name already exists",
            400,
            ErrorCodes.CONFLICT_ERROR
          )
        );
      }

      next(error);
    }
  }

  async getProjects(req, res, next) {
    try {
      const {
        page = 1,
        limit = parseInt(process.env.DEFAULT_PAGE_SIZE) || 10,
        status,
        stage,
        targetLevel,
        createdBy,
        search,
        sortBy = "createdAt",
        sortOrder = "desc",
      } = req.query;

      const query = {
        isDeleted: false,
        organizationId: req.user.organizationId,
      };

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

          logger.info(
            `Team response for user ${req.user.userId}:`,
            teamResponse
          );
          console.log(
            "DETAILED TEAM RESPONSE:",
            JSON.stringify(teamResponse, null, 2)
          );
          console.log("TEAM RESPONSE CHECK:", {
            hasTeamResponse: !!teamResponse,
            hasSuccess: teamResponse && teamResponse.success,
            hasData: teamResponse && teamResponse.data,
            responseKeys: teamResponse
              ? Object.keys(teamResponse)
              : "no response",
          });

          if (teamResponse && teamResponse.success && teamResponse.data) {
            console.log("TEAM RESPONSE DATA STRUCTURE:", {
              hasTeamIds: Array.isArray(teamResponse.data.teamIds),
              hasTeams: Array.isArray(teamResponse.data.teams),
              isDataArray: Array.isArray(teamResponse.data),
              dataKeys: Object.keys(teamResponse.data || {}),
              teamIdsLength: teamResponse.data.teamIds
                ? teamResponse.data.teamIds.length
                : "N/A",
              firstFewTeamIds: teamResponse.data.teamIds
                ? teamResponse.data.teamIds.slice(0, 3)
                : "N/A",

              hasDataData: teamResponse.data.data ? true : false,
              hasDataDataTeamIds:
                teamResponse.data.data &&
                Array.isArray(teamResponse.data.data.teamIds),
            });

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

          logger.info(`User ${req.user.userId} team IDs:`, userTeamIds);
        }
      } catch (teamError) {
        logger.warn(
          "Failed to fetch user teams, proceeding without team-based access:",
          teamError.message
        );
      }

      if (req.user.role !== "admin" && req.user.role !== "super_admin") {
        if (req.user.role === "company_admin") {
        } else {
          const accessConditions = [
            { createdBy: req.user.userId },
            { "assignedUsers.userId": req.user.userId },
          ];

          if (userTeamIds.length > 0) {
            accessConditions.push({
              "assignedTeams.teamId": { $in: userTeamIds },
            });

            accessConditions.push({ assignedTeam: { $in: userTeamIds } });
          }

          query.$or = accessConditions;
        }
      }

      if (status) query.status = status;
      if (stage) query.stage = stage;
      if (targetLevel) query.targetLevel = targetLevel;
      if (createdBy) query.createdBy = createdBy;

      if (search) {
        const searchConditions = [
          { name: { $regex: search, $options: "i" } },
          { description: { $regex: search, $options: "i" } },
          { "projectOwner.name": { $regex: search, $options: "i" } },
        ];

        if (query.$or) {
          query.$and = [{ $or: query.$or }, { $or: searchConditions }];
          delete query.$or;
        } else {
          query.$or = searchConditions;
        }
      }

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sort: { [sortBy]: sortOrder === "desc" ? -1 : 1 },
      };

      const result = await Project.paginate(query, options);

      logger.info(
        `Query result for user ${req.user.userId}: Found ${result.totalDocs} projects`
      );

      res.json({
        success: true,
        message: "Projects retrieved successfully",
        data: {
          projects: result.docs,
          pagination: {
            current: result.page,
            pages: result.totalPages,
            total: result.totalDocs,
            limit: result.limit,
            hasNext: result.hasNextPage,
            hasPrev: result.hasPrevPage,
          },
        },
      });
    } catch (error) {
      logger.error("Error retrieving projects:", error);
      next(error);
    }
  }

  async getAllProjectsMinimal(req, res, next) {
    console.log("porject sdkfds");

    try {
      const projects = await Project.find({
        isDeleted: false,
        organizationId: req.user.organizationId,

      }).select("projectId name");

      res.json({
        success: true,
        message: "All projects retrieved successfully (minimal)",
        data: {
          projects,
        },
      });
    } catch (error) {
      logger.error("Error retrieving all projects (minimal):", error);
      next(error);
    }
  }

  async getProject(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      res.json({
        success: true,
        message: "Project retrieved successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error retrieving project:", error);
      next(error);
    }
  }

  async updateProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const updateData = req.body;

      updateData.updatedBy = req.user.userId;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to update this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      if (updateData.maxStorage) {
        if (!updateData.storage) {
          updateData.storage = {};
        }
        updateData.storage.maxStorage = updateData.maxStorage;
        delete updateData.maxStorage;
      }

      Object.assign(project, updateData);
      await project.save();

      logger.info(`Project updated successfully: ${project.projectId}`, {
        projectId: project.projectId,
        updatedBy: req.user.userId,
        updatedFields: Object.keys(updateData),
      });

      res.json({
        success: true,
        message: "Project updated successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error updating project:", error);
      next(error);
    }
  }

  async deleteProject(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "delete");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to delete this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      project.isDeleted = true;
      project.updatedBy = req.user.userId;
      await project.save();

      logger.info(`Project deleted successfully: ${project.projectId}`, {
        projectId: project.projectId,
        deletedBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "Project deleted successfully",
        data: {
          projectId: project.projectId,
        },
      });
    } catch (error) {
      logger.error("Error deleting project:", error);
      next(error);
    }
  }

  async updateProjectStatus(req, res, next) {
    try {
      const { projectId } = req.params;
      const { status, reason } = req.body;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to update project status",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      await project.updateStatus(status, req.user.userId, reason);
      await project.save();

      logger.info(`Project status updated: ${project.projectId}`, {
        projectId: project.projectId,
        newStatus: status,
        updatedBy: req.user.userId,
        reason,
      });

      res.json({
        success: true,
        message: "Project status updated successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error updating project status:", error);
      next(error);
    }
  }

  async assignUserToProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { userId, role, permissions } = req.body;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(
        project,
        req.user,
        "manage_users"
      );
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to manage project users",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      await project.addUserToProject(
        userId,
        role,
        permissions,
        req.user.userId
      );

      try {
        const eventBus = getEventBus();
        await eventBus.publish("project.user.assigned", {
          projectId: project.projectId,
          userId,
          role,
          permissions,
          assignedBy: req.user.userId,
          assignedAt: new Date(),
          correlationId: uuidv4(),
        });
      } catch (eventError) {
        logger.warn(
          "Failed to emit user assignment event:",
          eventError.message
        );
      }

      logger.info(`User assigned to project: ${project.projectId}`, {
        projectId: project.projectId,
        userId,
        role,
        assignedBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "User assigned to project successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error assigning user to project:", error);
      next(error);
    }
  }

  async removeUserFromProject(req, res, next) {
    try {
      const { projectId, userId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(
        project,
        req.user,
        "manage_users"
      );
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to manage project users",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      if (userId === req.user.userId) {
        return next(
          new CustomError(
            "You cannot remove yourself from the project",
            ErrorCodes.VALIDATION_ERROR,
            400
          )
        );
      }

      await project.removeUserFromProject(userId, req.user.userId);

      logger.info(`User removed from project: ${project.projectId}`, {
        projectId: project.projectId,
        userId,
        removedBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "User removed from project successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error removing user from project:", error);
      next(error);
    }
  }

  async getProjectUsers(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to view project users",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      res.json({
        success: true,
        message: "Project users retrieved successfully",
        data: {
          users: project.assignedUsers,
        },
      });
    } catch (error) {
      logger.error("Error retrieving project users:", error);
      next(error);
    }
  }

  async addProjectAnalysis(req, res, next) {
    try {
      const { projectId } = req.params;
      const analysisData = req.body;

      analysisData.createdBy = req.user.userId;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to add project analysis",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      await project.addAnalysis(analysisData);

      logger.info(`Analysis added to project: ${project.projectId}`, {
        projectId: project.projectId,
        score: analysisData.score,
        addedBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "Project analysis added successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error adding project analysis:", error);
      next(error);
    }
  }

  async getProjectAnalysis(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to view project analysis",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      res.json({
        success: true,
        message: "Project analysis retrieved successfully",
        data: {
          analysis: project.analysisHistory || [],
        },
      });
    } catch (error) {
      logger.error("Error retrieving project analysis:", error);
      next(error);
    }
  }

  async getProjectProgress(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to view project progress",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      res.json({
        success: true,
        message: "Project progress retrieved successfully",
        data: {
          progress: project.progress,
        },
      });
    } catch (error) {
      logger.error("Error retrieving project progress:", error);
      next(error);
    }
  }

  async calculateProjectProgress(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to calculate project progress",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      const completionPercentage = project.calculateProgress();
      await project.save();

      logger.info(`Project progress calculated: ${project.projectId}`, {
        projectId: project.projectId,
        completionPercentage,
        calculatedBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "Project progress calculated successfully",
        data: {
          progress: project.progress,
        },
      });
    } catch (error) {
      logger.error("Error calculating project progress:", error);
      next(error);
    }
  }

  async searchProjects(req, res, next) {
    try {
      const {
        q,
        type,
        limit = parseInt(process.env.SEARCH_DEFAULT_LIMIT) || 10,
      } = req.query;

      if (!q || q.length < 2) {
        return next(
          new CustomError(
            "Search query must be at least 2 characters",
            400,
            ErrorCodes.VALIDATION_ERROR
          )
        );
      }

      const query = {
        isDeleted: false,
        $or: [
          { name: { $regex: q, $options: "i" } },
          { description: { $regex: q, $options: "i" } },
          { "projectOwner.name": { $regex: q, $options: "i" } },
        ],
      };

      if (type) {
        query.typology = type;
      }

      if (req.user.role !== "admin" && req.user.role !== "super_admin") {
        if (req.user.role === "company_admin") {
          query.organizationId = req.user.organizationId;
        } else {
          query.$and = [
            query,
            {
              $or: [
                { createdBy: req.user.userId },
                { "assignedUsers.userId": req.user.userId },
              ],
            },
          ];
        }
      }

      const projects = await Project.find(query)
        .limit(parseInt(limit))
        .select("projectId name description targetLevel stage status createdAt")
        .sort({ createdAt: -1 });

      res.json({
        success: true,
        message: "Projects search completed",
        data: {
          projects,
          count: projects.length,
        },
      });
    } catch (error) {
      logger.error("Error searching projects:", error);
      next(error);
    }
  }

  async getProjectStats(req, res, next) {
    try {
      const { groupBy = "status" } = req.query;

      const matchQuery = { isDeleted: false };

      if (req.user.role !== "admin" && req.user.role !== "super_admin") {
        if (req.user.role === "company_admin") {
          matchQuery.organizationId = req.user.organizationId;
        } else {
          matchQuery.$or = [
            { createdBy: req.user.userId },
            { "assignedUsers.userId": req.user.userId },
          ];
        }
      }

      const stats = await Project.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: `$${groupBy}`,
            count: { $sum: 1 },
            avgScore: { $avg: "$progress.currentScore" },
            avgCompletion: { $avg: "$progress.completionPercentage" },
          },
        },
        { $sort: { _id: 1 } },
      ]);

      const totalStats = await Project.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            totalProjects: { $sum: 1 },
            avgScore: { $avg: "$progress.currentScore" },
            avgCompletion: { $avg: "$progress.completionPercentage" },
            completedProjects: {
              $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
            },
          },
        },
      ]);

      res.json({
        success: true,
        message: "Project statistics retrieved successfully",
        data: {
          stats,
          totals: totalStats[0] || {},
          groupedBy: groupBy,
        },
      });
    } catch (error) {
      logger.error("Error retrieving project statistics:", error);
      next(error);
    }
  }

  async bulkProjectOperation(req, res, next) {
    try {
      const { operation, projectIds, data } = req.body;

      const projects = await Project.find({
        projectId: { $in: projectIds },
        isDeleted: false,
      });

      if (projects.length !== projectIds.length) {
        return next(
          new CustomError(
            "Some projects not found",
            404,
            ErrorCodes.NOT_FOUND_ERROR
          )
        );
      }

      const results = [];

      for (const project of projects) {
        const hasAccess = this._checkProjectAccess(project, req.user, "write");
        if (!hasAccess) {
          results.push({
            projectId: project.projectId,
            success: false,
            error: "Access denied",
          });
          continue;
        }

        try {
          switch (operation) {
            case "updateStatus":
              await project.updateStatus(
                data.status,
                req.user.userId,
                data.reason
              );
              break;
            case "delete":
              project.isDeleted = true;
              project.updatedBy = req.user.userId;
              break;
            case "archive":
              project.status = "archived";
              project.updatedBy = req.user.userId;
              break;
            default:
              throw new Error(`Unknown operation: ${operation}`);
          }

          await project.save();
          results.push({
            projectId: project.projectId,
            success: true,
          });
        } catch (error) {
          results.push({
            projectId: project.projectId,
            success: false,
            error: error.message,
          });
        }
      }

      res.json({
        success: true,
        message: "Bulk operation completed",
        data: {
          results,
        },
      });
    } catch (error) {
      logger.error("Error in bulk project operation:", error);
      next(error);
    }
  }

  async archiveProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { reason } = req.body;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to archive this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      if (project.status === "archived") {
        return next(
          new CustomError(
            "Project is already archived",
            400,
            ErrorCodes.VALIDATION_ERROR
          )
        );
      }

      await project.updateStatus("archived", req.user.userId, reason);
      await project.save();

      logger.info(`Project archived: ${project.projectId}`, {
        projectId: project.projectId,
        archivedBy: req.user.userId,
        reason,
      });

      res.json({
        success: true,
        message: "Project archived successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error archiving project:", error);
      next(error);
    }
  }

  async restoreProject(req, res, next) {
    try {
      const { projectId } = req.params;

      const project = await Project.findOne({
        projectId,
        isDeleted: true,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user, "write");
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to restore this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      project.isDeleted = false;
      project.updatedBy = req.user.userId;
      await project.save();

      logger.info(`Project restored: ${project.projectId}`, {
        projectId: project.projectId,
        restoredBy: req.user.userId,
      });

      res.json({
        success: true,
        message: "Project restored successfully",
        data: {
          project,
        },
      });
    } catch (error) {
      logger.error("Error restoring project:", error);
      next(error);
    }
  }

  async duplicateProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { name, description } = req.body;

      const originalProject = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!originalProject) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(originalProject, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to duplicate this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      const duplicatedProject = new Project({
        ...originalProject.toObject(),
        _id: undefined,
        projectId: uuidv4(),
        name: name || `${originalProject.name} (Copy)`,
        description: description || originalProject.description,
        createdBy: req.user.userId,
        status: "draft",
        progress: {
          completionPercentage: 0,
          currentScore: 0,
          targetScore: originalProject.progress.targetScore,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await duplicatedProject.save();

      logger.info(`Project duplicated: ${duplicatedProject.projectId}`, {
        originalProjectId: originalProject.projectId,
        duplicatedProjectId: duplicatedProject.projectId,
        duplicatedBy: req.user.userId,
      });

      res.status(201).json({
        success: true,
        message: "Project duplicated successfully",
        data: {
          project: duplicatedProject,
        },
      });
    } catch (error) {
      logger.error("Error duplicating project:", error);
      next(error);
    }
  }

  async exportProject(req, res, next) {
    try {
      const { projectId } = req.params;
      const { format = "json" } = req.query;

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        return next(
          new CustomError("Project not found", 404, ErrorCodes.NOT_FOUND_ERROR)
        );
      }

      const hasAccess = this._checkProjectAccess(project, req.user);
      if (!hasAccess) {
        return next(
          new CustomError(
            "Access denied to export this project",
            403,
            ErrorCodes.AUTHORIZATION_ERROR
          )
        );
      }

      const exportData = {
        project: project.toObject(),
        exportedAt: new Date(),
        exportedBy: req.user.userId,
      };

      if (format === "json") {
        res.setHeader("Content-Type", "application/json");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${project.name}_export.json"`
        );
        res.json(exportData);
      } else {
        return next(
          new CustomError(
            "Unsupported export format",
            400,
            ErrorCodes.VALIDATION_ERROR
          )
        );
      }

      logger.info(`Project exported: ${project.projectId}`, {
        projectId: project.projectId,
        format,
        exportedBy: req.user.userId,
      });
    } catch (error) {
      logger.error("Error exporting project:", error);
      next(error);
    }
  }

  async _getUserTeamIds(userId, authToken) {
    try {
      const teamResponse = await serviceCommunicator.get({
        service: "auth-service",
        endpoint: `/users/${userId}/teams`,
        timeout: 5000,
        token: authToken,
      });

      if (teamResponse && teamResponse.success && teamResponse.data) {
        if (Array.isArray(teamResponse.data.teamIds)) {
          return teamResponse.data.teamIds;
        } else if (Array.isArray(teamResponse.data.teams)) {
          return teamResponse.data.teams.map((team) => team._id || team.id);
        } else if (Array.isArray(teamResponse.data)) {
          return teamResponse.data.map((team) => team._id || team.id);
        }
      }
      return [];
    } catch (error) {
      logger.warn("Failed to fetch user teams:", error.message);
      return [];
    }
  }

  async _checkProjectAccess(
    project,
    user,
    permission = "read",
    authToken = null
  ) {
    if (user.role === "admin" || user.role === "super_admin") return true;

    if (
      user.role === "company_admin" &&
      project.organizationId === user.organizationId
    ) {
      return true;
    }

    if (project.createdBy === user.userId) return true;

    const assignedUser = project.assignedUsers?.find(
      (assignedUser) => assignedUser.userId === user.userId
    );

    if (assignedUser) {
      switch (permission) {
        case "read":
          return assignedUser.permissions.includes("read");
        case "write":
          return assignedUser.permissions.includes("write");
        case "delete":
          return assignedUser.permissions.includes("delete");
        case "manage_users":
          return assignedUser.permissions.includes("manage_users");
        default:
          return assignedUser.permissions.includes("read");
      }
    }

    if (authToken && (project.assignedTeams || project.assignedTeam)) {
      const userTeamIds = await this._getUserTeamIds(user.userId, authToken);
      if (userTeamIds.length > 0) {
        let hasTeamAccess = false;

        if (project.assignedTeams) {
          hasTeamAccess = project.assignedTeams.some((team) =>
            userTeamIds.includes(team.teamId)
          );
        }

        if (!hasTeamAccess && project.assignedTeam) {
          hasTeamAccess = userTeamIds.includes(project.assignedTeam);
        }

        if (hasTeamAccess) {
          switch (permission) {
            case "read":
              return true;
            case "write":
              return true;
            case "delete":
            case "manage_users":
              return false;
            default:
              return true;
          }
        }
      }
    }

    return false;
  }
}

module.exports = new ProjectController();
