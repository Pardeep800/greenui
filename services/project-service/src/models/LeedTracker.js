const mongoose = require("mongoose");

const rfiSchema = new mongoose.Schema(
    {
        rfiId: { type: String, required: true },
        query: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const creditSchema = new mongoose.Schema(
    {
        creditCode: { type: String, required: true, trim: true, uppercase: true },
        creditName: { type: String, required: true, trim: true },
        points: { type: Number, default: 0 },
        assignedTo: { type: String, default: "" },
        comments: { type: String, default: "" },
        requirement: { type: String, default: "" },
        points_achieved: { type: Number, default: 0, min: 0 },
        rfis: { type: [rfiSchema], default: [] },
    },
    { _id: false }
);

const categorySchema = new mongoose.Schema(
    {
        categoryCode: { type: String, required: true, trim: true, uppercase: true },
        categoryName: { type: String, required: true, trim: true },
        points: { type: Number, default: 0 },
        credits: { type: [creditSchema], default: [] },
    },
    { _id: false }
);

const meetingNoteSchema = new mongoose.Schema(
    {
        noteId: { type: String, required: true },
        content: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const leedTrackerSchema = new mongoose.Schema(
    {
        projectId: { type: String, required: true, index: true, unique: true },
        organizationId: { type: String, index: true },
        categories: { type: [categorySchema], default: [] },
        meetingNotes: { type: [meetingNoteSchema], default: [] },
    },
    { timestamps: true, collection: "leed_trackers" }
);

leedTrackerSchema.index({ projectId: 1 }, { unique: true });

module.exports = mongoose.model("LeedTracker", leedTrackerSchema);


