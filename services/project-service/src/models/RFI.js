const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const rfiSchema = new mongoose.Schema(
    {
        // Support both old single values and new arrays for backward compatibility
        category: {
            type: [String]
        },
        categories: {
            type: [String]
        },
        credit: {
            type: [String]
        },
        credits: {
            type: [String]
        },
        query: {
            type: String,
            required: true,
            trim: true,
        },
        status: {
            type: String,
            enum: ["pending", "in_progress", "resolved", "closed"],
            default: "pending",
            index: true,
        },
        priority: {
            type: String,
            enum: ["low", "medium", "high", "urgent"],
            default: "medium",
        },
        assignTo: {
            type: [String],
            validate: {
                validator: function (v) {
                    return !v || v.length > 0;
                },
                message: 'If assignTo is provided, it must contain at least one email'
            }
        },
        dueDate: {
            type: Date,
        },
        response: {
            type: String,
            trim: true,
        },
        responseDate: {
            type: Date,
        },
        createdBy: {
            type: String,
            required: true,
            index: true,
        },
        projectId: {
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

// Pre-save middleware to ensure at least one category and credit are provided
rfiSchema.pre('save', function (next) {
    const hasCategory = (this.category && this.category.length > 0) || (this.categories && this.categories.length > 0);
    const hasCredit = (this.credit && this.credit.length > 0) || (this.credits && this.credits.length > 0);

    if (!hasCategory) {
        return next(new Error('At least one category must be provided (use category or categories field)'));
    }

    if (!hasCredit) {
        return next(new Error('At least one credit must be provided (use credit or credits field)'));
    }

    next();
});

rfiSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("RFI", rfiSchema);
