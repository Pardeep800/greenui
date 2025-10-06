
const Logger = require("@leed-ai/logger");
const { serviceCommunicator } = require("@leed-ai/event-bus");
const LeedTracker = require("../models/LeedTracker");
const leedTrackerSeeder = require("../seeders/leedTrackerSeeder");
const scorecardSeeder = require("../seeders/scorecardSeeder");
const leedTrackerService = require("../services/leedTrackerService");
const RFI = require("../models/RFI");
const Scorecard = require("../models/Scorecard");

const logger = new Logger("leed-tracker-controller");

class LeedTrackerController {
    constructor() {
        this.getByProject = this.getByProject.bind(this);
        this.updateCredit = this.updateCredit.bind(this);
        this.seedForProject = this.seedForProject.bind(this);
        this.getProjectRFIs = this.getProjectRFIs.bind(this);
        this.getProjectMeetingNotes = this.getProjectMeetingNotes.bind(this);
        this.updateMeetingNotes = this.updateMeetingNotes.bind(this);
    }

    async getByProject(req, res, next) {
        try {
            const projectId = req.params.projectId;
            const organizationId = req.user.organizationId;

            const doc = await LeedTracker.findOne({
                projectId,
                organizationId
            });

            const scorecards = await Scorecard.getSummaryByProject(projectId);

            const additionalRFI = await RFI.find({
                projectId,
                organizationId,
                isDeleted:false
            }).sort({ createdAt: -1 });

            const updatedDoc = await this.mapAdditionalDetails(doc, additionalRFI,scorecards)
           
            if (!doc) {
                return res.status(404).json({
                    success: false,
                    message: "LeedTracker not found for this project"
                });
            }

            res.json({
                success: true,
                data: updatedDoc
            });
        } catch (err) {
            next(err);
        }
    }

    async updateCredit(req, res, next) {
        try {
            const { projectId } = req.params;
            const { categoryCode, creditCode, assignedTo, comments, requirement, points_achieved, rfis,meetingNotes } = req.body;
            const doc = await LeedTracker.findOne({ projectId });
            if (!doc) return res.status(404).json({ success: false, message: "Tracker not found" });

            if(meetingNotes && !categoryCode && !creditCode && !assignedTo && !comments && !requirement && !points_achieved && !rfis) {
                doc.meetingNotes = meetingNotes;
            } else {
                const cat = doc.categories.find((c) => c.categoryCode === String(categoryCode).toUpperCase());
                if (!cat) return res.status(404).json({ success: false, message: "Category not found" });

                const credit = cat.credits.find((cr) => cr.creditCode === String(creditCode).toUpperCase());
                if (!credit) return res.status(404).json({ success: false, message: "Credit not found" });

                if (assignedTo !== undefined) credit.assignedTo = assignedTo;
                if (comments !== undefined) credit.comments = comments;
                if (requirement !== undefined) credit.requirement = requirement;
                if (points_achieved !== undefined) credit.points_achieved = Number(points_achieved) || 0;
                if (rfis !== undefined) credit.rfis = rfis;
                    
            }
            await doc.save();
            res.json({ success: true, data: doc });
        } catch (err) {
            next(err);
        }
    }

    async seedForProject(req, res, next) {
        try {
            const projectId = req.params.projectId;
            const authHeader = req.headers.authorization;
            const token = authHeader ? authHeader.substring(7) : undefined;

            const tracker = await leedTrackerSeeder.seedForProject(projectId, req.user?.organizationId, token);
            await scorecardSeeder.seedForProject(projectId, token);

            res.status(201).json({ success: true, data: tracker });
        } catch (err) {
            next(err);
        }
    }

    async getProjectRFIs(req, res, next) {
        try {
            const projectId = req.params.projectId;
            const organizationId = req.user.organizationId;

            const rfis = await leedTrackerService.getProjectRFIs(projectId, organizationId);

            res.json({
                success: true,
                data: rfis,
                count: rfis.length,
                projectId: projectId
            });
        } catch (err) {
            next(err);
        }
    }

    async getProjectMeetingNotes(req, res, next) {
        try {
            const projectId = req.params.projectId;
            const organizationId = req.user.organizationId;

            const meetingNotes = await leedTrackerService.getProjectMeetingNotes(projectId, organizationId);

            res.json({
                success: true,
                data: meetingNotes,
                count: meetingNotes.length,
                projectId: projectId
            });
        } catch (err) {
            next(err);
        }
    }

    async updateMeetingNotes(req, res, next) {
        try {
            const { projectId } = req.params;
            const { meetingNotes } = req.body;

            const doc = await LeedTracker.findOne({
                projectId,
                organizationId: req.user.organizationId
            });
            if (!doc) return res.status(404).json({ success: false, message: "Tracker not found" });

            if (meetingNotes !== undefined) {
                doc.meetingNotes = meetingNotes;
            }

            await doc.save();
            res.json({ success: true, data: doc });
        } catch (err) {
            next(err);
        }
    }

    async mapAdditionalDetails(doc, additionalRFIs, scorecards) {
        const categoryMap = new Map();
        doc.categories.reverse().forEach(category => {
          const creditMap = new Map();
          category.credits.forEach(credit => {
            creditMap.set(credit.creditCode, credit);
          });
          categoryMap.set(category.categoryCode, { ...category, creditMap });
        });
      
        // Process additional RFIs
        additionalRFIs.forEach(rfi => {
          rfi.category.forEach(catCode => {
            const category = categoryMap.get(catCode);
            if (!category) return;
      
            rfi.credit.forEach(creditCode => {
              const credit = category.creditMap.get(creditCode);
              if (!credit) return;
      
              // Collect new RFIs
              const newRfi = {
                rfiId: rfi._id,
                query: rfi.query,
                createdAt: rfi.createdAt,
                status: rfi.status,
                priority: rfi.priority,
                assignTo: rfi.assignTo,
                createdBy: rfi.createdBy
              };
      
              const exists = credit.rfis.some(existing => existing.query === newRfi.query);
              if (!exists) {
                credit.rfis.push(newRfi);
              }
            });
          });
        });
      
        // Process credits from scorecards (map points_achieved by creditCode)
        if (scorecards?.scorecard) {
          Object.entries(scorecards.scorecard).forEach(([catCode, catData]) => {
            const category = categoryMap.get(catCode);
            if (!category) return;
      
            Object.entries(catData.credits || {}).forEach(([creditCode, creditData]) => {
              const credit = category.creditMap.get(creditCode);
              if (credit) {
                credit.points_achieved = creditData.achieved || 0;
              }
            });
          });
        }
      
        if (scorecards?.overall?.achieved !== undefined) {
          doc.overallAchieved = scorecards.overall.achieved;
        }
      
        return doc;
      }
      
      
      
}

module.exports = new LeedTrackerController();


