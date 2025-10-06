const {
  getEventBus,
  createProjectCreationEvent,
  createAuditEvent,
  PROJECT_EVENTS,
  AUDIT_EVENTS,
} = require("@leed-ai/event-bus");

class ProjectEventPublisher {
  constructor() {
    this.eventBus = null;
    this.serviceName = "project-service";
  }

  async initialize() {
    try {
      this.eventBus = getEventBus();
      await this.eventBus.connect();
      console.log("✅ Project Service Event Publisher initialized");
    } catch (error) {
      console.error("❌ Failed to initialize Project Event Publisher:", error);
      throw error;
    }
  }

  async publishProjectCreated(projectData) {
    try {
      const event = createProjectCreationEvent(projectData, {
        source: this.serviceName,
        correlationId: projectData.correlationId,
      });

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_CREATED,
        event.data,
        {
          source: this.serviceName,
          correlationId: event.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "project-created",
          },
        }
      );

      console.log(`📤 Published project created event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish project created event:", error);
      throw error;
    }
  }

  async publishProjectUpdated(projectData) {
    try {
      const eventData = {
        projectId: projectData.projectId,
        updatedBy: projectData.updatedBy,
        updatedFields: projectData.updatedFields,
        previousValues: projectData.previousValues,
        newValues: projectData.newValues,
        reason: projectData.reason,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_UPDATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: projectData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published project updated event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish project updated event:", error);
      throw error;
    }
  }

  async publishProjectStatusChanged(statusData) {
    try {
      const eventData = {
        projectId: statusData.projectId,
        previousStatus: statusData.previousStatus,
        newStatus: statusData.newStatus,
        changedBy: statusData.changedBy,
        reason: statusData.reason,
        timestamp: new Date().toISOString(),
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_STATUS_CHANGED,
        eventData,
        {
          source: this.serviceName,
          correlationId: statusData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification:
              statusData.newStatus === "completed" ||
              statusData.newStatus === "cancelled",
          },
        }
      );

      console.log(`📤 Published project status changed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project status changed event:",
        error
      );
      throw error;
    }
  }

  async publishProjectMemberAdded(memberData) {
    try {
      const eventData = {
        projectId: memberData.projectId,
        userId: memberData.userId,
        addedBy: memberData.addedBy,
        role: memberData.role,
        permissions: memberData.permissions,
        accessLevel: memberData.accessLevel,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_MEMBER_ADDED,
        eventData,
        {
          source: this.serviceName,
          correlationId: memberData.correlationId,
          priority: "medium",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "project-member-added",
          },
        }
      );

      console.log(`📤 Published project member added event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish project member added event:", error);
      throw error;
    }
  }

  async publishProjectMemberRemoved(memberData) {
    try {
      const eventData = {
        projectId: memberData.projectId,
        userId: memberData.userId,
        removedBy: memberData.removedBy,
        reason: memberData.reason,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_MEMBER_REMOVED,
        eventData,
        {
          source: this.serviceName,
          correlationId: memberData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published project member removed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project member removed event:",
        error
      );
      throw error;
    }
  }

  async publishProjectAnalysisStarted(analysisData) {
    try {
      const eventData = {
        projectId: analysisData.projectId,
        analysisId: analysisData.analysisId,
        initiatedBy: analysisData.initiatedBy,
        analysisType: analysisData.analysisType,
        documentIds: analysisData.documentIds,
        expectedDuration: analysisData.expectedDuration,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_ANALYSIS_STARTED,
        eventData,
        {
          source: this.serviceName,
          correlationId: analysisData.correlationId,
          priority: "high",
        }
      );

      console.log(`📤 Published project analysis started event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project analysis started event:",
        error
      );
      throw error;
    }
  }

  async publishProjectAnalysisCompleted(analysisData) {
    try {
      const eventData = {
        projectId: analysisData.projectId,
        analysisId: analysisData.analysisId,
        results: analysisData.results,
        score: analysisData.score,
        completedBy: analysisData.completedBy || "ai-service",
        duration: analysisData.duration,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_ANALYSIS_COMPLETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: analysisData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "analysis-completed",
          },
        }
      );

      console.log(`📤 Published project analysis completed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project analysis completed event:",
        error
      );
      throw error;
    }
  }

  async publishProjectAnalysisFailed(analysisData, error) {
    try {
      const eventData = {
        projectId: analysisData.projectId,
        analysisId: analysisData.analysisId,
        reason: error.message,
        errorCode: error.code || "ANALYSIS_FAILED",
        duration: analysisData.duration,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_ANALYSIS_FAILED,
        eventData,
        {
          source: this.serviceName,
          correlationId: analysisData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "analysis-failed",
          },
        }
      );

      console.log(`📤 Published project analysis failed event: ${eventId}`);
      return eventId;
    } catch (publishError) {
      console.error(
        "❌ Failed to publish project analysis failed event:",
        publishError
      );
      throw publishError;
    }
  }

  async publishProjectScoreUpdated(scoreData) {
    try {
      const eventData = {
        projectId: scoreData.projectId,
        analysisId: scoreData.analysisId,
        previousScore: scoreData.previousScore,
        newScore: scoreData.newScore,
        calculatedBy: scoreData.calculatedBy,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_SCORE_UPDATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: scoreData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "score-updated",
          },
        }
      );

      console.log(`📤 Published project score updated event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish project score updated event:", error);
      throw error;
    }
  }

  async publishProjectMilestoneCreated(milestoneData) {
    try {
      const eventData = {
        projectId: milestoneData.projectId,
        milestoneId: milestoneData.milestoneId,
        name: milestoneData.name,
        description: milestoneData.description,
        dueDate: milestoneData.dueDate,
        createdBy: milestoneData.createdBy,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_MILESTONE_CREATED,
        eventData,
        {
          source: this.serviceName,
          correlationId: milestoneData.correlationId,
          priority: "medium",
        }
      );

      console.log(`📤 Published project milestone created event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project milestone created event:",
        error
      );
      throw error;
    }
  }

  async publishProjectMilestoneCompleted(milestoneData) {
    try {
      const eventData = {
        projectId: milestoneData.projectId,
        milestoneId: milestoneData.milestoneId,
        completedBy: milestoneData.completedBy,
        completedAt: milestoneData.completedAt || new Date().toISOString(),
        notes: milestoneData.notes,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_MILESTONE_COMPLETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: milestoneData.correlationId,
          priority: "medium",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "milestone-completed",
          },
        }
      );

      console.log(`📤 Published project milestone completed event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project milestone completed event:",
        error
      );
      throw error;
    }
  }

  async publishProjectDeadlineApproaching(deadlineData) {
    try {
      const eventData = {
        projectId: deadlineData.projectId,
        deadlineType: deadlineData.deadlineType, // 'project', 'milestone', 'task'
        deadlineId: deadlineData.deadlineId,
        dueDate: deadlineData.dueDate,
        daysRemaining: deadlineData.daysRemaining,
        assignTo: deadlineData.assignTo,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_DEADLINE_APPROACHING,
        eventData,
        {
          source: this.serviceName,
          correlationId: deadlineData.correlationId,
          priority: "high",
          metadata: {
            triggerNotification: true,
            notificationTemplate: "deadline-approaching",
          },
        }
      );

      console.log(
        `📤 Published project deadline approaching event: ${eventId}`
      );
      return eventId;
    } catch (error) {
      console.error(
        "❌ Failed to publish project deadline approaching event:",
        error
      );
      throw error;
    }
  }

  async publishProjectDeleted(projectData) {
    try {
      const eventData = {
        projectId: projectData.projectId,
        projectName: projectData.projectName,
        deletedBy: projectData.deletedBy,
        reason: projectData.reason,
        organizationId: projectData.organizationId,
      };

      const eventId = await this.eventBus.publish(
        PROJECT_EVENTS.PROJECT_DELETED,
        eventData,
        {
          source: this.serviceName,
          correlationId: projectData.correlationId,
          priority: "high",
        }
      );

      // Also publish audit event for data deletion
      await this.publishDataDeleted(projectData);

      console.log(`📤 Published project deleted event: ${eventId}`);
      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish project deleted event:", error);
      throw error;
    }
  }

  // Audit Events
  async publishDataCreated(projectData) {
    try {
      const auditEvent = createAuditEvent(
        "data.created",
        {
          resourceType: "project",
          resourceId: projectData.projectId,
          createdBy: projectData.createdBy,
          data: projectData,
          ipAddress: projectData.ipAddress,
          userAgent: projectData.userAgent,
        },
        {
          source: this.serviceName,
          correlationId: projectData.correlationId,
        }
      );

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.DATA_CREATED,
        auditEvent.data,
        {
          source: this.serviceName,
          correlationId: auditEvent.correlationId,
          metadata: auditEvent.metadata,
        }
      );

      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish data created audit event:", error);
    }
  }

  async publishDataUpdated(updateData) {
    try {
      const auditEvent = createAuditEvent(
        "data.updated",
        {
          resourceType: "project",
          resourceId: updateData.projectId,
          updatedBy: updateData.updatedBy,
          previousData: updateData.previousData,
          newData: updateData.newData,
          changedFields: updateData.changedFields,
          ipAddress: updateData.ipAddress,
          userAgent: updateData.userAgent,
        },
        {
          source: this.serviceName,
          correlationId: updateData.correlationId,
        }
      );

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.DATA_UPDATED,
        auditEvent.data,
        {
          source: this.serviceName,
          correlationId: auditEvent.correlationId,
          metadata: auditEvent.metadata,
        }
      );

      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish data updated audit event:", error);
    }
  }

  async publishDataDeleted(deleteData) {
    try {
      const auditEvent = createAuditEvent(
        "data.deleted",
        {
          resourceType: "project",
          resourceId: deleteData.projectId,
          deletedBy: deleteData.deletedBy,
          data: deleteData,
          ipAddress: deleteData.ipAddress,
          userAgent: deleteData.userAgent,
        },
        {
          source: this.serviceName,
          correlationId: deleteData.correlationId,
        }
      );

      const eventId = await this.eventBus.publish(
        AUDIT_EVENTS.DATA_DELETED,
        auditEvent.data,
        {
          source: this.serviceName,
          correlationId: auditEvent.correlationId,
          metadata: auditEvent.metadata,
        }
      );

      return eventId;
    } catch (error) {
      console.error("❌ Failed to publish data deleted audit event:", error);
    }
  }

  async disconnect() {
    if (this.eventBus) {
      await this.eventBus.disconnect();
    }
  }

  // Health check
  async healthCheck() {
    if (!this.eventBus) {
      return { status: "not_initialized" };
    }
    return await this.eventBus.healthCheck();
  }
}

// Singleton instance
let projectEventPublisher = null;

const getProjectEventPublisher = () => {
  if (!projectEventPublisher) {
    projectEventPublisher = new ProjectEventPublisher();
  }
  return projectEventPublisher;
};

module.exports = {
  ProjectEventPublisher,
  getProjectEventPublisher,
};
