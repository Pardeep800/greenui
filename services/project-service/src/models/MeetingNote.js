const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const meetingNoteSchema = new mongoose.Schema(
    {
        projectId: {
            type: String,
            required: true,
            index: true,
        },
        meetingDate: {
            type: Date,
            required: true,
        },
        meetingTitle: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        attendees: {
            type: [String],
            default: [],
        },
        notes: {
            type: String,
            required: true,
            trim: true,
        },
        actionItems: {
            type: [
                {
                    description: { type: String, required: true, trim: true },
                    owner: { type: String, trim: true },
                    dueDate: { type: Date },
                    status: {
                        type: String,
                        enum: ["pending", "in_progress", "done"],
                        default: "pending",
                    },
                },
            ],
            default: [],
        },
        nextMeetingDate: {
            type: Date,
        },
        createdBy: {
            type: String,
            required: true,
            index: true,
        },
        organizationId: {
            type: String,
            required: true,
            index: true,
        },
        isDeleted: {
            type: Boolean,
            default: false,
            index: true,
        },
    },
    { timestamps: true }
);

meetingNoteSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("MeetingNote", meetingNoteSchema);

