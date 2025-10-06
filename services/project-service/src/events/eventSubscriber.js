const {
  getEventBus,
  USER_EVENTS,
  DOCUMENT_EVENTS,
  AI_EVENTS,
  RBAC_EVENTS,
  PROJECT_EVENTS,
  OCR_EVENTS,
} = require("@leed-ai/event-bus");
const Scorecard = require("../models/Scorecard");
const LeedTracker = require("../models/LeedTracker");
const OcrJob = require("../models/OcrJob");
const Project = require("../models/Project");
const leedTrackerSeeder = require("../seeders/leedTrackerSeeder");
const scorecardSeeder = require("../seeders/scorecardSeeder");
const leedTrackerService = require("../services/leedTrackerService");

class ProjectEventSubscriber {
  constructor() {
    this.eventBus = null;
    this.serviceName = "project-service";
    this.subscriptions = new Map();
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();

      await this.subscribeToEvents();

      console.log("✅ Project Service Event Subscriber initialized");
    } catch (error) {
      console.error("❌ Failed to initialize Project Event Subscriber:", error);
      throw error;
    }
  }

  async subscribeToEvents() {
    try {
      const projectCreatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_CREATED,
        this.handleProjectCreated.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("projectCreated", projectCreatedSub);
      const userRegistrationSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_REGISTRATION_COMPLETED,
        this.handleUserRegistrationCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("userRegistrationCompleted", userRegistrationSub);

      const documentUploadSub = await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_UPLOAD_COMPLETED,
        this.handleDocumentUploadCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("documentUploadCompleted", documentUploadSub);

      const documentProcessingSub = await this.eventBus.subscribe(
        DOCUMENT_EVENTS.DOCUMENT_PROCESSING_COMPLETED,
        this.handleDocumentProcessingCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set(
        "documentProcessingCompleted",
        documentProcessingSub
      );

      const aiAnalysisCompletedSub = await this.eventBus.subscribe(
        AI_EVENTS.AI_ANALYSIS_COMPLETED,
        this.handleAiAnalysisCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_LONG) || 60000 }
      );
      this.subscriptions.set("aiAnalysisCompleted", aiAnalysisCompletedSub);

      const aiScoreCalculationSub = await this.eventBus.subscribe(
        AI_EVENTS.SCORE_CALCULATION_COMPLETED,
        this.handleAiScoreCalculationCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_LONG) || 60000 }
      );
      this.subscriptions.set(
        "aiScoreCalculationCompleted",
        aiScoreCalculationSub
      );

      const aiAnalysisFailedSub = await this.eventBus.subscribe(
        AI_EVENTS.AI_ANALYSIS_FAILED,
        this.handleAiAnalysisFailed.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("aiAnalysisFailed", aiAnalysisFailedSub);

      const roleAssignedSub = await this.eventBus.subscribe(
        RBAC_EVENTS.ROLE_ASSIGNED,
        this.handleRoleAssigned.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("roleAssigned", roleAssignedSub);

      const userDeactivatedSub = await this.eventBus.subscribe(
        USER_EVENTS.USER_DEACTIVATED,
        this.handleUserDeactivated.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("userDeactivated", userDeactivatedSub);

      const projectTeamMembersSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_TEAM_MEMBERS_IDENTIFIED,
        this.handleProjectTeamMembersIdentified.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set(
        "projectTeamMembersIdentified",
        projectTeamMembersSub
      );

      const projectScoreUpdatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.PROJECT_SCORE_UPDATED,
        this.handleProjectScoreUpdated.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("projectScoreUpdated", projectScoreUpdatedSub);

      // OCR Event Subscriptions
      const ocrJobStartedSub = await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_STARTED,
        this.handleOcrJobStarted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("ocrJobStarted", ocrJobStartedSub);

      const ocrJobCompletedSub = await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_COMPLETED,
        this.handleOcrJobCompleted.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_LONG) || 60000 }
      );
      this.subscriptions.set("ocrJobCompleted", ocrJobCompletedSub);

      const ocrJobFailedSub = await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_FAILED,
        this.handleOcrJobFailed.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("ocrJobFailed", ocrJobFailedSub);

      const ocrJobCancelledSub = await this.eventBus.subscribe(
        OCR_EVENTS.OCR_JOB_CANCELLED,
        this.handleOcrJobCancelled.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("ocrJobCancelled", ocrJobCancelledSub);

      const ocrProgressUpdateSub = await this.eventBus.subscribe(
        OCR_EVENTS.OCR_PROGRESS_UPDATE,
        this.handleOcrProgressUpdate.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("ocrProgressUpdate", ocrProgressUpdateSub);

      const rfiCreatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.RFI_CREATED,
        this.handleRFICreated.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("rfiCreated", rfiCreatedSub);

      const meetingNoteCreatedSub = await this.eventBus.subscribe(
        PROJECT_EVENTS.MEETING_NOTE_CREATED,
        this.handleMeetingNoteCreated.bind(this),
        { timeout: parseInt(process.env.EVENT_TIMEOUT_SHORT) || 30000 }
      );
      this.subscriptions.set("meetingNoteCreated", meetingNoteCreatedSub);

      await leedTrackerService.initialize();

      console.log(`✅ Subscribed to ${this.subscriptions.size} event types`);
    } catch (error) {
      console.error("❌ Failed to subscribe to events:", error);
      throw error;
    }
  }

  async handleUserRegistrationCompleted(event) {
    try {
      console.log(`📥 Handling user registration completed event: ${event.id}`);

      const { userId, organizationId, role } = event.data;

      if (role === "admin" && organizationId) {
        await this.createDefaultProjectTemplates(organizationId, userId);
        console.log(
          `✅ Created default project templates for company ${organizationId}`
        );
      }

      await this.initializeUserProjectDashboard(userId);
      console.log(`✅ Initialized project dashboard for user ${userId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user registration completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleDocumentUploadCompleted(event) {
    try {
      console.log(`📥 Handling document upload completed event: ${event.id}`);

      const { projectId, fileId, fileName, uploadedBy, organizationId } =
        event.data;

      console.log(
        `✅ Document uploaded successfully: ${fileName} for project: ${projectId}`
      );

      // Log the document upload for audit purposes
      console.log("Document upload details:", {
        projectId,
        fileId,
        fileName,
        uploadedBy,
        organizationId,
        uploadedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Error handling document upload completed event:", error);
    }
  }

  async handleDocumentProcessingCompleted(event) {
    try {
      console.log(
        `📥 Handling document processing completed event: ${event.id}`
      );

      const { projectId, fileId, fileName, processingResult } =
        event.data || event;

      console.log(
        `✅ Document processing completed: ${fileName} for project: ${projectId}`
      );

      // Log the processing completion for audit purposes
      console.log("Document processing details:", {
        projectId,
        fileId,
        fileName,
        processingResult: processingResult ? "success" : "failed",
        processedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error(
        "Error handling document processing completed event:",
        error
      );
    }
  }

  async handleAiAnalysisCompleted(event) {
    try {
      console.log(`📥 Handling AI analysis completed event: ${event.id}`);

      const { analysisId, projectId, results, confidence } = event.data;

      await this.updateProjectAnalysisResults(
        projectId,
        analysisId,
        results,
        confidence
      );

      await this.updateProjectStatus(projectId, "analysis_completed");

      await this.updateProjectCompletion(projectId);

      console.log(`✅ Updated project ${projectId} with analysis results`);
    } catch (error) {
      console.error(
        `❌ Failed to handle AI analysis completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleAiScoreCalculationCompleted(event) {
    try {
      console.log(
        `📥 Handling AI score calculation completed event: ${event.id}`
      );

      const { analysisId, projectId, score, confidence, recommendations } =
        event.data;

      await this.updateProjectScore(projectId, score, confidence);

      if (recommendations && recommendations.length > 0) {
        await this.storeProjectRecommendations(projectId, recommendations);
      }

      const targetAchieved = await this.checkTargetCertificationAchieved(
        projectId,
        score
      );

      if (targetAchieved) {
        await this.celebrateTargetAchievement(projectId);
      }

      console.log(`✅ Updated project ${projectId} score to ${score.total}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle AI score calculation completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleAiAnalysisFailed(event) {
    try {
      console.log(`📥 Handling AI analysis failed event: ${event.id}`);

      const { analysisId, projectId, reason, errorCode } = event.data;

      await this.updateProjectStatus(projectId, "analysis_failed");

      await this.storeAnalysisError(projectId, analysisId, reason, errorCode);

      const canRetry = await this.canRetryAnalysis(projectId, errorCode);

      if (canRetry) {
        await this.scheduleAnalysisRetry(projectId, analysisId);
        console.log(`✅ Scheduled retry for failed analysis ${analysisId}`);
      }
    } catch (error) {
      console.error(
        `❌ Failed to handle AI analysis failed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleRoleAssigned(event) {
    try {
      console.log(`📥 Handling role assigned event: ${event.id}`);

      const { userId, roleId, scope, projectId } = event.data;

      if (scope === "project" && projectId) {
        await this.updateProjectTeamMember(projectId, userId, roleId);
        console.log(`✅ Updated project team member for project ${projectId}`);
      }

      if (scope === "company") {
        await this.updateUserProjectAccess(userId, roleId);
        console.log(`✅ Updated project access for user ${userId}`);
      }
    } catch (error) {
      console.error(
        `❌ Failed to handle role assigned event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleUserDeactivated(event) {
    try {
      console.log(`📥 Handling user deactivated event: ${event.id}`);

      const { userId, reason } = event.data;

      await this.removeUserFromAllProjects(userId);

      await this.reassignProjectOwnerships(userId);

      console.log(`✅ Handled user deactivation for user ${userId}`);
    } catch (error) {
      console.error(
        `❌ Failed to handle user deactivated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectTeamMembersIdentified(event) {
    try {
      console.log(
        `📥 Handling project team members identified event: ${event.id}`
      );

      const eventData = event.data || event;
      const {
        projectId,
        projectName,
        teamId,
        teamName,
        teamMembers,
        correlationId,
      } = eventData;

      console.log("🔍 PROJECT SERVICE: Received team members to add:", {
        projectId,
        teamName,
        teamMemberCount: teamMembers?.length || 0,
        correlationId,
      });

      if (!teamMembers || teamMembers.length === 0) {
        console.log("No team members to add to project", {
          projectId,
          teamName,
        });
        return;
      }

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        console.warn("Project not found for team member assignment", {
          projectId,
        });
        return;
      }

      let addedCount = 0;
      for (const member of teamMembers) {
        try {
          await project.addUserToProject(
            member.userId,
            member.role || "contributor",
            member.permissions || ["read", "write"],
            "system"
          );
          addedCount++;

          console.log("✅ Added team member to project:", {
            projectId,
            userId: member.userId,
            role: member.role,
            teamRole: member.teamRole,
          });
        } catch (userError) {
          console.warn("Failed to add team member to project:", {
            projectId,
            userId: member.userId,
            error: userError.message,
          });
        }
      }

      await project.save();

      console.log(
        `✅ Added ${addedCount}/${teamMembers.length} team members to project ${projectId}`,
        {
          projectId,
          teamName,
          addedCount,
          totalMembers: teamMembers.length,
          correlationId,
        }
      );
    } catch (error) {
      console.error(
        `❌ Failed to handle project team members identified event ${event.id}:`,
        error
      );
    }
  }

  async handleProjectScoreUpdated(event) {
    try {
      console.log(`📥 Handling project score updated event: ${event.id}`);

      const eventData = event.data || event;
      const { projectId, scorecard, lastAnalyzedAt, metadata } = eventData;

      if (!projectId || !scorecard) {
        console.warn("Invalid project score update event data", {
          projectId,
          hasScorecard: !!scorecard,
        });
        return;
      }

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        console.warn("Project not found for score update", { projectId });
        return;
      }

      // Update or merge scorecard data to prevent duplication
      const updatedScorecard = await this.updateScorecardWithDeduplication(
        projectId,
        scorecard,
        metadata
      );

      // Update project scorecard reference
      project.scorecard = updatedScorecard;
      project.lastAnalyzedAt = lastAnalyzedAt || new Date().toISOString();
      project.analysis_status = "completed";

      // Update metadata if provided
      if (metadata) {
        project.last_analysis_metadata = {
          source: metadata.source,
          jobId: metadata.jobId,
          documentsGenerated: metadata.documentsGenerated,
          creditsAnalyzed: metadata.creditsAnalyzed,
          processedAt: new Date().toISOString(),
        };
      }

      await project.save();

      // Update LeedTracker with scorecard data
      await this.updateLeedTrackerWithScorecard(projectId, project.organizationId, updatedScorecard);

      // Calculate and log summary stats
      const summary = this.calculateScorecardSummary(updatedScorecard);


      // Publish analysis completion event if this came from OCR service
      if (metadata?.source === "ocr-service") {
        const { publishEvent } = require("../integrations/eventBusIntegration");
        await publishEvent(PROJECT_EVENTS.PROJECT_ANALYSIS_COMPLETED, {
          projectId,
          status: "completed",
          completedAt: new Date().toISOString(),
          summary: {
            documentsGenerated: metadata.documentsGenerated || 0,
            creditsAnalyzed: metadata.creditsAnalyzed || 0,
            categoriesUpdated: Object.keys(updatedScorecard).length,
            totalAchievedPoints: summary.totalAchieved,
            totalTargetedPoints: summary.totalTargeted,
            prerequisitesPassed: summary.prerequisitesPassed,
          },
          metadata: {
            source: "project-service",
            triggeredBy: metadata.source,
            jobId: metadata.jobId,
          },
        });
      }
    } catch (error) {
      console.error(
        `❌ Failed to handle project score updated event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleProjectCreated(event) {
    try {
      const data = event.data || event;
      const { projectId, organizationId } = data;
      if (!projectId) return;

      const existing = await LeedTracker.findOne({ projectId });
      if (existing) return;

      await leedTrackerSeeder.seedForProject(projectId, organizationId);
      await scorecardSeeder.seedForProject(projectId, organizationId);

      console.log(
        `✅ LEED tracker and scorecard seeded for project ${projectId}`
      );
    } catch (err) {
      console.error(
        `❌ Failed to seed LEED tracker and scorecard for project ${projectId}:`,
        err
      );
    }
  }

  async createDefaultProjectTemplates(organizationId, userId) {
    console.log(
      `Creating default project templates for company ${organizationId}`
    );
  }

  async initializeUserProjectDashboard(userId) {
    console.log(`Initializing project dashboard for user ${userId}`);
  }

  async updateProjectDocumentCount(projectId) {
    console.log(`Updating document count for project ${projectId}`);
  }

  async shouldTriggerAutomaticAnalysis(projectId, fileType) {
    console.log(
      `Checking if ${fileType} should trigger analysis for project ${projectId}`
    );

    return false;
  }

  async triggerProjectAnalysis(projectId, documentIds, initiatedBy) {
    console.log(
      `Triggering analysis for project ${projectId} with documents ${documentIds.join(
        ", "
      )}`
    );
  }

  async updateProjectLastActivity(projectId, activityType, userId) {
    console.log(
      `Updating last activity for project ${projectId}: ${activityType} by ${userId}`
    );
  }

  async updateProjectProcessingStatus(projectId, status) {
    console.log(
      `Updating processing status for project ${projectId} to ${status}`
    );
  }

  async checkAllDocumentsProcessed(projectId) {
    console.log(
      `Checking if all documents are processed for project ${projectId}`
    );

    return false;
  }

  async updateProjectStatus(projectId, status) {
    console.log(`Updating project ${projectId} status to ${status}`);
  }

  async updateProjectAnalysisResults(
    projectId,
    analysisId,
    results,
    confidence
  ) {
    console.log(`Updating analysis results for project ${projectId}`);
  }

  async updateProjectCompletion(projectId) {
    console.log(`Updating completion percentage for project ${projectId}`);
  }

  async updateProjectScore(projectId, score, confidence) {
    console.log(`Updating score for project ${projectId} to ${score.total}`);
  }

  async storeProjectRecommendations(projectId, recommendations) {
    console.log(
      `Storing ${recommendations.length} recommendations for project ${projectId}`
    );
  }

  async checkTargetCertificationAchieved(projectId, score) {
    console.log(
      `Checking if target certification is achieved for project ${projectId}`
    );

    return false;
  }

  async celebrateTargetAchievement(projectId) {
    console.log(`Celebrating target achievement for project ${projectId}`);
  }

  async storeAnalysisError(projectId, analysisId, reason, errorCode) {
    console.log(`Storing analysis error for project ${projectId}: ${reason}`);
  }

  async canRetryAnalysis(projectId, errorCode) {
    console.log(`Checking if analysis can be retried for project ${projectId}`);

    return false;
  }

  async scheduleAnalysisRetry(projectId, analysisId) {
    console.log(`Scheduling analysis retry for project ${projectId}`);
  }

  async updateProjectTeamMember(projectId, userId, roleId) {
    console.log(`Updating team member ${userId} role in project ${projectId}`);
  }

  async updateUserProjectAccess(userId, roleId) {
    console.log(
      `Updating project access for user ${userId} with role ${roleId}`
    );
  }

  async removeUserFromAllProjects(userId) {
    console.log(`Removing user ${userId} from all projects`);
  }

  async reassignProjectOwnerships(userId) {
    console.log(`Reassigning project ownerships from user ${userId}`);
  }

  async unsubscribeAll() {
    try {
      for (const [eventType, handlerId] of this.subscriptions) {
        await this.eventBus.unsubscribe(eventType, handlerId);
      }
      this.subscriptions.clear();
      console.log("✅ Unsubscribed from all events");
    } catch (error) {
      console.error("❌ Failed to unsubscribe from events:", error);
    }
  }

  async disconnect() {
    await this.unsubscribeAll();
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
  }

  async updateScorecardWithDeduplication(projectId, newScorecard, metadata) {
    try {
      // Get project to retrieve organizationId

      const project = await Project.findOne({
        projectId,
        isDeleted: false,
      });

      if (!project) {
        throw new Error(`Project not found: ${projectId}`);
      }

      console.log(`🔍 Project found for scorecard update:`, {
        projectId: project.projectId,
        organizationId: project.organizationId,
        organizationIdType: typeof project.organizationId,
      });

      // Use organizationId as string directly - no conversion to ObjectId needed
      // Since Scorecard model defines organizationId as String type
      const updatedDoc = await Scorecard.updateWithDeduplication(
        projectId,
        newScorecard,
        {
          source: metadata?.source,
          organizationId: project.organizationId,
        }
      );

      return this.convertScorecardMapToObject(updatedDoc.scorecard);
    } catch (error) {
      console.error("Error updating scorecard with deduplication:", error);
      // Fallback to new scorecard if there's an error
      return newScorecard;
    }
  }

  convertScorecardMapToObject(scorecardMap) {
    const result = {};

    for (const [categoryCode, categoryMap] of scorecardMap.entries()) {
      result[categoryCode] = {};
      for (const [creditCode, creditData] of categoryMap.entries()) {
        result[categoryCode][creditCode] = {
          points_targeted: creditData.points_targeted,
          points_achieved: creditData.points_achieved,
        };
      }
    }

    return result;
  }

  calculateScorecardSummary(scorecard) {
    let totalCredits = 0;
    let totalTargeted = 0;
    let totalAchieved = 0;
    let prerequisitesPassed = 0;

    Object.entries(scorecard).forEach(([categoryCode, categoryData]) => {
      Object.entries(categoryData).forEach(([creditCode, creditData]) => {
        totalCredits++;
        // Handle both field name formats for compatibility
        const targeted = creditData.points_targeted || creditData.targeted || 0;
        const achieved = creditData.points_achieved || creditData.achieved || 0;

        totalTargeted += targeted;
        totalAchieved += achieved;

        // Check if it's a prerequisite (typically ends with 'prereq' or 'PR')
        if (
          creditCode.toLowerCase().includes("prereq") ||
          creditCode.toLowerCase().includes("pr")
        ) {
          const achievedPoints =
            creditData.points_achieved || creditData.achieved || 0;
          if (achievedPoints > 0) {
            prerequisitesPassed++;
          }
        }
      });
    });

    return {
      totalCredits,
      totalTargeted,
      totalAchieved,
      prerequisitesPassed,
      completionPercentage:
        totalTargeted > 0
          ? Math.round((totalAchieved / totalTargeted) * 100)
          : 0,
    };
  }

  // OCR Event Handlers
  async handleOcrJobStarted(event) {
    try {
      console.log(`📥 Handling OCR job started event: ${event.id}`);

      const {
        jobId,
        projectId,
        userId,
        organizationId,
        status,
        progress,
        files,
        categories,
        credits,
        options,
        ...otherData
      } = event.data;

      // Update or create the OCR job record in project service
      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          $set: {
            jobId,
            projectId,
            userId,
            organizationId,
            status: status || "in_progress",
            progress: progress || {},
            files,
            categories,
            credits,
            options,
            ...otherData,
            updatedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      console.log(
        `✅ Updated OCR job ${jobId} status to ${status || "in_progress"}`
      );
    } catch (error) {
      console.error(
        `❌ Failed to handle OCR job started event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleOcrJobCompleted(event) {
    try {
      console.log(`📥 Handling OCR job completed event: ${event.id}`);

      const {
        jobId,
        projectId,
        status,
        progress,
        result,
        documents,
        documents_generation_status,
        completedAt,
        ...otherData
      } = event.data;

      // Update the OCR job record with completion data
      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: status || "completed",
            progress: progress || { percentage: 100 },
            result,
            documents,
            documents_generation_status,
            completedAt: completedAt || new Date(),
            ...otherData,
            updatedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      console.log(
        `✅ OCR job ${jobId} completed and synced to project service`
      );
    } catch (error) {
      console.error(
        `❌ Failed to handle OCR job completed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleOcrJobFailed(event) {
    try {
      console.log(`📥 Handling OCR job failed event: ${event.id}`);

      const {
        jobId,
        projectId,
        status,
        progress,
        error: jobError,
        completedAt,
        ...otherData
      } = event.data;

      // Update the OCR job record with failure data
      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: status || "failed",
            progress,
            error: jobError,
            completedAt: completedAt || new Date(),
            ...otherData,
            updatedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      console.log(`✅ OCR job ${jobId} failure synced to project service`);
    } catch (error) {
      console.error(
        `❌ Failed to handle OCR job failed event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleOcrJobCancelled(event) {
    try {
      console.log(`📥 Handling OCR job cancelled event: ${event.id}`);

      const { jobId, projectId, status, progress, completedAt, ...otherData } =
        event.data;

      // Update the OCR job record with cancellation data
      await OcrJob.findOneAndUpdate(
        { jobId },
        {
          $set: {
            status: status || "cancelled",
            progress,
            completedAt: completedAt || new Date(),
            ...otherData,
            updatedAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      console.log(`✅ OCR job ${jobId} cancellation synced to project service`);
    } catch (error) {
      console.error(
        `❌ Failed to handle OCR job cancelled event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleOcrProgressUpdate(event) {
    try {
      console.log(`📥 Handling OCR progress update event: ${event.id}`);

      const {
        jobId,
        projectId,
        status,
        progress,
        documents_generation_status,
        documents,
        ...otherData
      } = event.data;

      // Only update relevant fields for progress updates
      const updateFields = {
        progress,
        updatedAt: new Date(),
      };

      // Include status if it's provided
      if (status) {
        updateFields.status = status;
      }

      // Include documents generation status if provided
      if (documents_generation_status) {
        updateFields.documents_generation_status = documents_generation_status;
      }

      // Include documents if provided
      if (documents) {
        updateFields.documents = documents;
      }

      // Include other data
      Object.assign(updateFields, otherData);

      // Update the OCR job record with progress data
      await OcrJob.findOneAndUpdate(
        { jobId },
        { $set: updateFields },
        { upsert: true, new: true }
      );

      const progressPercent = progress?.percentage || 0;
      console.log(`✅ OCR job ${jobId} progress updated: ${progressPercent}%`);
    } catch (error) {
      console.error(
        `❌ Failed to handle OCR progress update event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleRFICreated(event) {
    try {
      console.log(`📥 Handling RFI created event: ${event.id}`);
      await leedTrackerService.handleRFICreated(event);
      console.log(`✅ RFI created event processed successfully`);
    } catch (error) {
      console.error(
        `❌ Failed to handle RFI created event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async handleMeetingNoteCreated(event) {
    try {
      console.log(`📥 Handling meeting note created event: ${event.id}`);
      await leedTrackerService.handleMeetingNoteCreated(event);
      console.log(`✅ Meeting note created event processed successfully`);
    } catch (error) {
      console.error(
        `❌ Failed to handle meeting note created event ${event.id}:`,
        error
      );
      throw error;
    }
  }

  async updateLeedTrackerWithScorecard(projectId, organizationId, scorecard) {
    try {
      console.log(`🔄 Updating LeedTracker with scorecard for project: ${projectId}`);

      const leedTracker = await LeedTracker.findOne({
        projectId: projectId,
        organizationId: organizationId
      });

      if (!leedTracker) {
        console.warn(`LeedTracker not found for project ${projectId} in organization ${organizationId}`);
        return;
      }

      let updatedCredits = 0;

      // Process each category in the scorecard
      Object.entries(scorecard).forEach(([categoryCode, categoryData]) => {
        if (typeof categoryData === 'object' && categoryData !== null) {
          // Find the category in LeedTracker
          const category = leedTracker.categories.find(
            cat => cat.categoryCode === categoryCode.toUpperCase()
          );

          if (category) {
            console.log(`📊 Updating category ${categoryCode} with ${Object.keys(categoryData).length} credits`);

            // Process each credit in the category
            Object.entries(categoryData).forEach(([creditCode, creditData]) => {
              if (typeof creditData === 'object' && creditData !== null) {
                // Find the credit in the category
                const credit = category.credits.find(
                  cr => cr.creditCode === creditCode.toUpperCase()
                );

                if (credit) {
                  // Update credit with scorecard data
                  if (creditData.points_targeted !== undefined) {
                    credit.points = creditData.points_targeted;
                  }
                  if (creditData.points_achieved !== undefined) {
                    credit.points_achieved = creditData.points_achieved;
                  }
                  if (creditData.compliance_status) {
                    credit.comments = creditData.compliance_status;
                  }

                  // Update credit name if provided in scorecard
                  if (creditData.credit_name) {
                    credit.creditName = creditData.credit_name;
                  }

                  // Update category name if provided in scorecard
                  if (creditData.category_name) {
                    category.categoryName = creditData.category_name;
                  }

                  // Update requirement details if provided
                  if (creditData.requirement) {
                    credit.requirement = creditData.requirement;
                  }

                  // Update assigned to if provided
                  if (creditData.assigned_to) {
                    credit.assignedTo = creditData.assigned_to;
                  }

                  updatedCredits++;
                  console.log(`✅ Updated credit ${creditCode} (${credit.creditName}): ${creditData.points_achieved}/${creditData.points_targeted} points`);
                } else {
                  console.warn(`Credit ${creditCode} not found in category ${categoryCode}`);
                }
              }
            });
          } else {
            console.warn(`Category ${categoryCode} not found in LeedTracker`);
          }
        }
      });

      if (updatedCredits > 0) {
        await leedTracker.save();
        console.log(`✅ LeedTracker updated with ${updatedCredits} credits for project ${projectId}`);
      } else {
        console.warn(`No credits were updated in LeedTracker for project ${projectId}`);
      }
    } catch (error) {
      console.error(`❌ Failed to update LeedTracker with scorecard for project ${projectId}:`, error);
      // Don't throw error to prevent failing the entire score update process
    }
  }

  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }

    const busHealth = await this.eventBus.healthCheck();
    return {
      ...busHealth,
      subscriptions: this.subscriptions.size,
      subscribedEvents: Array.from(this.subscriptions.keys()),
    };
  }
}

let projectEventSubscriber = null;

const getProjectEventSubscriber = () => {
  if (!projectEventSubscriber) {
    projectEventSubscriber = new ProjectEventSubscriber();
  }
  return projectEventSubscriber;
};

module.exports = {
  ProjectEventSubscriber,
  getProjectEventSubscriber,
};
