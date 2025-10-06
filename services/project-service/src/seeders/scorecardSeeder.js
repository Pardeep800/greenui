const Logger = require("@leed-ai/logger");
const { serviceCommunicator } = require("@leed-ai/event-bus");
const Scorecard = require("../models/Scorecard");

const logger = new Logger("scorecard-seeder");

class ScorecardSeeder {
    buildScorecard(categories) {
        const scorecard = {};
        for (const cat of categories || []) {
            const catCode = cat.categoryCode;
            scorecard[catCode] = {};
            for (const cr of cat.credits || []) {
                scorecard[catCode][cr.creditCode] = {
                    points_targeted: Number(cr.points) || 0,
                    points_achieved: 0,
                };
            }
        }
        return scorecard;
    }

    async fetchCategories(token) {
        const res = await serviceCommunicator.get({
            service: "config-service",
            endpoint: "/categories",
            token,
        });
        return (res?.data?.data || res?.data) || [];
    }

    async seedForProject(projectId, organizationId, token) {
        try {
            const categories = await this.fetchCategories(token);
            const scorecard = this.buildScorecard(categories);

            await Scorecard.updateOne(
                { projectId },
                { $setOnInsert: { projectId, organizationId, scorecard } },
                { upsert: true }
            );

            logger.info("Scorecard seeded", { projectId, organizationId, categories: categories.length });
            return scorecard;
        } catch (e) {
            logger.error("Failed to seed scorecard", e);
            throw e;
        }
    }
}

module.exports = new ScorecardSeeder();


