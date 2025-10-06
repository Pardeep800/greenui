const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema({
    projectId: {
        type: String,
        required: true,
        index: true,
    },
    jobId: {
        type: String,
        required: true,
        index: true,
    }
}, {
    timestamps: true,
    versionKey: false,
});

submissionSchema.index({ projectId: 1, createdAt: -1 });
submissionSchema.index({ jobId: 1, createdAt: -1 });

submissionSchema.statics.findByProject = function (projectId) {
    return this.find({ projectId }).sort({ createdAt: -1 });
};

submissionSchema.statics.findByJob = function (jobId) {
    return this.findOne({ jobId });
};

const Submission = mongoose.model("Submission", submissionSchema);

module.exports = Submission;