const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const mongoosePaginate = require("mongoose-paginate-v2");

const teamUserSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      default: uuidv4,
      unique: true,
    },
    teamId: {
      type: String,
      ref: "Team",
      required: true,
    },
    userId: {
      type: String,
      ref: "User",
      required: true,
    },
    organizationId: {
      type: String,
      ref: "Organization",
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "invited", "removed", "declined", "suspended"],
      default: "invited",
    },
    role: {
      type: String,
      enum: ["member", "lead", "admin", "observer", "contributor"],
      default: "member",
    },
    joinedAt: {
      type: Date,
      default: null,
    },
    invitedAt: {
      type: Date,
      default: Date.now,
    },
    removedAt: {
      type: Date,
      default: null,
    },
    invitationToken: {
      type: String,
      default: uuidv4,
    },
    invitationExpires: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
    permissions: [
      {
        type: String,
        enum: [
          "team_read",
          "team_update",
          "team_manage_members",
          "team_manage_projects",
          "team_delete",
          "team_invite_members",
        ],
      },
    ],
    metadata: {
      invitationMethod: {
        type: String,
        enum: ["direct", "bulk", "self_join", "auto_assign"],
        default: "direct",
      },
      joinReason: String,
      notes: String,
      lastActivity: Date,
      contributionScore: { type: Number, default: 0 },
    },
    settings: {
      notifications: {
        teamUpdates: { type: Boolean, default: true },
        memberChanges: { type: Boolean, default: true },
        projectAssignments: { type: Boolean, default: true },
      },
      visibility: {
        showProfile: { type: Boolean, default: true },
        showActivity: { type: Boolean, default: true },
      },
    },
    createdBy: {
      type: String,
      ref: "User",
    },
    updatedBy: {
      type: String,
      ref: "User",
    },
    invitedBy: {
      type: String,
      ref: "User",
    },
    removedBy: {
      type: String,
      ref: "User",
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    toJSON: {
      transform: function (doc, ret) {
        delete ret.__v;
        delete ret.invitationToken;
        delete ret._id;
        return ret;
      },
    },
    toObject: {
      transform: function (doc, ret) {
        delete ret.__v;
        delete ret._id;
        return ret;
      },
    },
  }
);

// Add pagination plugin
teamUserSchema.plugin(mongoosePaginate);

// Indexes
teamUserSchema.index({ teamId: 1, userId: 1 }, { unique: true });
teamUserSchema.index({ teamId: 1, status: 1 });
teamUserSchema.index({ userId: 1, status: 1 });
teamUserSchema.index({ organizationId: 1, status: 1 });
teamUserSchema.index({ status: 1 });
teamUserSchema.index({ role: 1 });
teamUserSchema.index({ invitationToken: 1 });
teamUserSchema.index({ invitationExpires: 1 });
teamUserSchema.index({ createdBy: 1 });
teamUserSchema.index({ invitedBy: 1 });

// Compound indexes
teamUserSchema.index({ teamId: 1, role: 1, status: 1 });
teamUserSchema.index({ userId: 1, role: 1, status: 1 });
teamUserSchema.index({ organizationId: 1, teamId: 1, status: 1 });

// Pre-save middleware
teamUserSchema.pre("save", function (next) {
  // Set joinedAt when status changes to active
  if (this.isModified("status") && this.status === "active" && !this.joinedAt) {
    this.joinedAt = new Date();
  }

  // Set removedAt when status changes to removed
  if (
    this.isModified("status") &&
    this.status === "removed" &&
    !this.removedAt
  ) {
    this.removedAt = new Date();
  }

  next();
});

// Instance methods
teamUserSchema.methods.accept = function (acceptedBy) {
  this.status = "active";
  this.joinedAt = new Date();
  this.updatedBy = acceptedBy || this.userId;
  return this.save();
};

teamUserSchema.methods.decline = function (declinedBy) {
  this.status = "declined";
  this.updatedBy = declinedBy || this.userId;
  return this.save();
};

teamUserSchema.methods.remove = function (removedBy, reason) {
  this.status = "removed";
  this.removedAt = new Date();
  this.removedBy = removedBy;
  this.updatedBy = removedBy;
  if (reason) {
    this.metadata.notes = reason;
  }
  return this.save();
};

teamUserSchema.methods.suspend = function (suspendedBy, reason) {
  this.status = "suspended";
  this.updatedBy = suspendedBy;
  if (reason) {
    this.metadata.notes = reason;
  }
  return this.save();
};

teamUserSchema.methods.reactivate = function (reactivatedBy) {
  this.status = "active";
  this.updatedBy = reactivatedBy;
  return this.save();
};

teamUserSchema.methods.changeRole = function (newRole, changedBy) {
  this.role = newRole;
  this.updatedBy = changedBy;
  return this.save();
};

teamUserSchema.methods.updatePermissions = function (permissions, updatedBy) {
  this.permissions = permissions;
  this.updatedBy = updatedBy;
  return this.save();
};

teamUserSchema.methods.hasPermission = function (permission) {
  return this.permissions.includes(permission);
};

teamUserSchema.methods.canManageTeam = function () {
  return (
    this.role === "admin" ||
    this.role === "lead" ||
    this.hasPermission("team_manage_members")
  );
};

teamUserSchema.methods.canInviteMembers = function () {
  return (
    this.role === "admin" ||
    this.role === "lead" ||
    this.hasPermission("team_invite_members")
  );
};

teamUserSchema.methods.isExpired = function () {
  return (
    this.status === "invited" &&
    this.invitationExpires &&
    this.invitationExpires < new Date()
  );
};

teamUserSchema.methods.extendInvitation = function (days = 7, extendedBy) {
  if (this.status === "invited") {
    this.invitationExpires = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    this.updatedBy = extendedBy;
    return this.save();
  }
  throw new Error("Can only extend invitations for invited users");
};

teamUserSchema.methods.resendInvitation = function (resentBy) {
  if (this.status === "invited") {
    this.invitationToken = uuidv4();
    this.invitationExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    this.updatedBy = resentBy;
    return this.save();
  }
  throw new Error("Can only resend invitations for invited users");
};

// Static methods
teamUserSchema.statics.findByTeam = function (teamId, options = {}) {
  const filter = {
    teamId: teamId,
    status: options.status || { $ne: "removed" },
  };

  return this.find(filter)
    .populate(options.populate || ["userId", "createdBy", "invitedBy"])
    .sort(options.sort || { created_at: -1 });
};

teamUserSchema.statics.findByUser = function (userId, options = {}) {
  const filter = {
    userId: userId,
    status: options.status || "active",
  };

  return this.find(filter)
    .populate(options.populate || ["teamId"])
    .sort(options.sort || { created_at: -1 });
};

teamUserSchema.statics.findByOrganization = function (
  organizationId,
  options = {}
) {
  const filter = {
    $or: [{ organizationId: organizationId }],
    status: options.status || { $ne: "removed" },
  };

  return this.find(filter)
    .populate(options.populate || ["userId", "teamId"])
    .sort(options.sort || { created_at: -1 });
};

teamUserSchema.statics.findActiveMembers = function (teamId) {
  return this.find({ teamId: teamId, status: "active" }).populate(
    "userId",
    "fullName email jobTitle avatar"
  );
};

teamUserSchema.statics.findTeamLeads = function (teamId) {
  return this.find({
    teamId: teamId,
    status: "active",
    role: { $in: ["lead", "admin"] },
  }).populate("userId", "fullName email jobTitle avatar");
};

teamUserSchema.statics.findPendingInvitations = function (teamId) {
  return this.find({
    teamId: teamId,
    status: "invited",
    invitationExpires: { $gt: new Date() },
  }).populate("userId", "fullName email");
};

teamUserSchema.statics.findExpiredInvitations = function (teamId) {
  return this.find({
    teamId: teamId,
    status: "invited",
    invitationExpires: { $lt: new Date() },
  });
};

teamUserSchema.statics.findByInvitationToken = function (token) {
  return this.findOne({
    invitationToken: token,
    status: "invited",
    invitationExpires: { $gt: new Date() },
  }).populate(["teamId", "userId", "invitedBy"]);
};

teamUserSchema.statics.getTeamStats = async function (teamId) {
  const stats = await this.aggregate([
    { $match: { teamId: mongoose.Types.ObjectId(teamId) } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  const result = {
    total: 0,
    active: 0,
    invited: 0,
    removed: 0,
    declined: 0,
    suspended: 0,
  };

  stats.forEach((stat) => {
    result[stat._id] = stat.count;
    result.total += stat.count;
  });

  return result;
};

teamUserSchema.statics.getUserTeamRoles = async function (userId) {
  return this.find({
    userId: userId,
    status: "active",
  })
    .select("teamId role permissions")
    .populate("teamId", "name description");
};

module.exports = mongoose.model("TeamUser", teamUserSchema);
