const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const mongoosePaginate = require("mongoose-paginate-v2");

const teamSchema = new mongoose.Schema(
  {
    teamId: {
      type: String,
      default: uuidv4,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    organizationId: {
      type: String,
      ref: "Organization",
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ["active", "inactive", "archived"],
      default: "active",
    },

    teamSize: {
      type: Number,
      default: 0,
    },
    teamMembers: {
      type: Array,
      default: [],
    },

    createdBy: {
      type: String,
      ref: "User",
    },
    updatedBy: {
      type: String,
      ref: "User",
    },
    leaderId: {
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
teamSchema.plugin(mongoosePaginate);

// Indexes
teamSchema.index({ organizationId: 1, status: 1 });
teamSchema.index({ name: 1, organizationId: 1 }, { unique: true });
teamSchema.index({ status: 1 });
teamSchema.index({ teamType: 1 });
teamSchema.index({ createdBy: 1 });
teamSchema.index({ leaderId: 1 });
teamSchema.index({ isPublic: 1 });
teamSchema.index({ tags: 1 });

// Text search index
teamSchema.index({
  name: "text",
  description: "text",
  "metadata.skills": "text",
  "metadata.specializations": "text",
});

// Compound indexes
teamSchema.index({ createdBy: 1, status: 1 });

// Virtual for member count (computed from TeamUser collection)
teamSchema.virtual("memberCount", {
  ref: "TeamUser",
  localField: "_id",
  foreignField: "teamId",
  count: true,
  match: { status: "active" },
});

// Instance methods
teamSchema.methods.addMember = async function (
  userId,
  role = "member",
  addedBy
) {
  const TeamUser = mongoose.model("TeamUser");

  // Check if user is already a member
  const existingMember = await TeamUser.findOne({
    teamId: this._id,
    userId: userId,
    status: { $in: ["active", "invited"] },
  });

  if (existingMember) {
    throw new Error("User is already a member or has a pending invitation");
  }

  // Check team size limit
  if (this.maxMembers) {
    const currentCount = await TeamUser.countDocuments({
      teamId: this._id,
      status: "active",
    });

    if (currentCount >= this.maxMembers) {
      throw new Error("Team has reached maximum member limit");
    }
  }

  return await TeamUser.create({
    teamId: this._id,
    userId: userId,
    organizationId: this.organizationId,
    role: role,
    status: "invited",
    createdBy: addedBy || this.createdBy,
  });
};

teamSchema.methods.removeMember = async function (userId, removedBy) {
  const TeamUser = mongoose.model("TeamUser");

  return await TeamUser.findOneAndUpdate(
    { teamId: this._id, userId: userId },
    {
      status: "removed",
      updatedBy: removedBy,
      removedAt: new Date(),
    },
    { new: true }
  );
};

teamSchema.methods.updateMemberRole = async function (
  userId,
  newRole,
  updatedBy
) {
  const TeamUser = mongoose.model("TeamUser");

  return await TeamUser.findOneAndUpdate(
    { teamId: this._id, userId: userId, status: "active" },
    {
      role: newRole,
      updatedBy: updatedBy,
      updatedAt: new Date(),
    },
    { new: true }
  );
};

teamSchema.methods.getMembers = async function (options = {}) {
  const TeamUser = mongoose.model("TeamUser");

  const query = {
    teamId: this._id,
    status: options.status || "active",
  };

  return await TeamUser.find(query)
    .populate("userId", "fullName email jobTitle avatar")
    .populate("createdBy", "fullName email")
    .sort(options.sort || { created_at: -1 });
};

teamSchema.methods.getMemberCount = async function (status = "active") {
  const TeamUser = mongoose.model("TeamUser");
  return await TeamUser.countDocuments({
    teamId: this._id,
    status: status,
  });
};

teamSchema.methods.isUserMember = async function (userId) {
  const TeamUser = mongoose.model("TeamUser");
  const member = await TeamUser.findOne({
    teamId: this._id,
    userId: userId,
    status: "active",
  });
  return !!member;
};

teamSchema.methods.canUserJoin = function (user) {
  if (!this.isPublic && !this.settings.allowSelfJoin) {
    return false;
  }

  if (this.maxMembers && this.teamSize >= this.maxMembers) {
    return false;
  }

  return true;
};

teamSchema.methods.archive = function (archivedBy) {
  this.status = "archived";
  this.updatedBy = archivedBy;
  return this.save();
};

teamSchema.methods.activate = function (activatedBy) {
  this.status = "active";
  this.updatedBy = activatedBy;
  return this.save();
};

// Static methods
teamSchema.statics.findByOrganization = function (
  organizationId,
  options = {}
) {
  const filter = {
    $or: [{ organizationId: organizationId }],
    status: options.status || { $ne: "archived" },
  };

  return this.find(filter)
    .populate(options.populate || [])
    .sort(options.sort || { created_at: -1 });
};

teamSchema.statics.findByUser = async function (userId, options = {}) {
  const TeamUser = mongoose.model("TeamUser");

  const teamUsers = await TeamUser.find({
    userId: userId,
    status: options.memberStatus || "active",
  }).select("teamId");

  const teamIds = teamUsers.map((tu) => tu.teamId);

  return this.find({
    _id: { $in: teamIds },
    status: options.teamStatus || { $ne: "archived" },
  })
    .populate(options.populate || [])
    .sort(options.sort || { created_at: -1 });
};

teamSchema.statics.searchTeams = function (
  query,
  organizationId,
  options = {}
) {
  const searchFilter = {
    $text: { $search: query },
    $or: [{ organizationId: organizationId }],
    status: options.status || { $ne: "archived" },
    ...options.filter,
  };

  return this.find(searchFilter)
    .select(options.select || "name description teamType status memberCount")
    .populate(options.populate || [])
    .limit(options.limit || 10)
    .sort({ score: { $meta: "textScore" } });
};

module.exports = mongoose.model("Team", teamSchema);
