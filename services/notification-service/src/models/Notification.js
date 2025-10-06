const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");

const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["email", "sms", "push", "in_app"],
      default: "email",
    },
    template: {
      type: String,
      required: true,
    },
    recipient: {
      email: String,
      phone: String,
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    },
    sender: {
      email: String,
      name: String,
      service: String,
      provider: String,
      usedFallback: { type: Boolean, default: false },
      primaryError: String,
    },
    subject: {
      type: String,
      required: true,
    },
    content: {
      html: String,
      text: String,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["pending", "sent", "delivered", "failed", "bounced"],
      default: "pending",
    },
    priority: {
      type: String,
      default: "normal",
    },
    scheduledAt: Date,
    sentAt: Date,
    deliveredAt: Date,
    errorMessage: String,
    externalId: String,
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    tags: [String],
    category: String,
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ status: 1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ "recipient.email": 1 });
notificationSchema.index({ "recipient.userId": 1 });
notificationSchema.index({ template: 1 });
notificationSchema.index({ scheduledAt: 1 });
notificationSchema.index({ createdAt: -1 });

notificationSchema.methods.markAsSent = function (externalId) {
  this.status = "sent";
  this.sentAt = new Date();
  if (externalId) this.externalId = externalId;
  return this.save();
};

notificationSchema.methods.markAsDelivered = function () {
  this.status = "delivered";
  this.deliveredAt = new Date();
  return this.save();
};

notificationSchema.methods.markAsFailed = function (errorMessage) {
  this.status = "failed";
  this.errorMessage = errorMessage;
  this.retryCount += 1;
  return this.save();
};

notificationSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("Notification", notificationSchema);
