const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");

const roleSchema = new mongoose.Schema(
  {
    roleId: {
      type: String,
      unique: true,
      default: uuidv4,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Role name is required"],
      unique: true,
      trim: true,
      maxlength: [50, "Role name cannot exceed 50 characters"],
    },
    description: {
      type: String,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
    type: {
      type: String,
      enum: ["system", "custom"],
      default: "custom",
    },
    level: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    permissions: [
      {
        type: String,
      },
    ],
    inheritFrom: [
      {
        type: String,
        ref: "Role",
      },
    ],
    scopes: [
      {
        resource: {
          type: String,
          required: true,
        },
        actions: [
          {
            type: String,
            required: true,
          },
        ],
        conditions: {
          type: mongoose.Schema.Types.Mixed,
          default: {},
        },
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    organizationId: {
      type: String,
      ref: "Organization",
      default: uuidv4,
      required: [true, "Organization ID is required"],
    },
    createdBy: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          return uuidRegex.test(value);
        },
        message: "Invalid UUID format for createdBy",
      },
    },
    updatedBy: {
      type: String,
      validate: {
        validator: function (value) {
          if (!value) return true;
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          return uuidRegex.test(value);
        },
        message: "Invalid UUID format for updatedBy",
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      versionKey: false,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
  }
);

roleSchema.index({ name: 1 });
roleSchema.index({ type: 1 });
roleSchema.index({ isActive: 1 });
roleSchema.index({ level: 1 });
roleSchema.index({ organizationId: 1 });

roleSchema.virtual("allPermissions").get(function () {
  return this.permissions || [];
});

roleSchema.methods.hasPermission = function (permissionId) {
  return this.permissions.some((p) => p.toString() === permissionId.toString());
};

roleSchema.methods.addPermission = async function (permissionId) {
  if (!this.hasPermission(permissionId)) {
    this.permissions.push(permissionId);
    return this.save();
  }
  return this;
};

roleSchema.methods.removePermission = async function (permissionId) {
  this.permissions = this.permissions.filter(
    (p) => p.toString() !== permissionId.toString()
  );
  return this.save();
};

roleSchema.methods.canPerform = function (resource, action) {
  return this.scopes.some(
    (scope) => scope.resource === resource && scope.actions.includes(action)
  );
};

roleSchema.statics.findByLevel = function (minLevel, maxLevel = 100) {
  return this.find({
    level: { $gte: minLevel, $lte: maxLevel },
    isActive: true,
  });
};

roleSchema.statics.findSystemRoles = function () {
  return this.find({ isSystem: true, isActive: true });
};

roleSchema.statics.findCustomRoles = function () {
  return this.find({ isSystem: false, isActive: true });
};

roleSchema.pre("save", function (next) {
  if (this.isModified("name")) {
    this.name = this.name.toLowerCase().replace(/\s+/g, "_");
  }
  next();
});

roleSchema.pre("remove", async function (next) {
  if (this.isSystem) {
    const error = new Error("Cannot delete system roles");
    error.name = "ValidationError";
    return next(error);
  }

  const UserRole = mongoose.model("UserRole");
  const assignedUsers = await UserRole.countDocuments({ roleId: this._id });

  if (assignedUsers > 0) {
    const error = new Error("Cannot delete role that is assigned to users");
    error.name = "ValidationError";
    return next(error);
  }

  next();
});

roleSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("Role", roleSchema);
