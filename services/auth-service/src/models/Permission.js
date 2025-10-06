const mongoose = require("mongoose");
const mongoosePaginate = require("mongoose-paginate-v2");
const { v4: uuidv4 } = require("uuid");

const permissionSchema = new mongoose.Schema(
  {
    permissionId: {
      type: String,
      unique: true,
      default: uuidv4,
      required: [true, "Permission ID is required"],
      index: true,
    },
    userId: {
      type: String,
      validate: {
        validator: function (value) {
          if (this.isSystem) {
            return true;
          }

          if (!value) {
            return false;
          }
          const uuidRegex =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
          return uuidRegex.test(value);
        },
        message:
          "User ID is required for non-system permissions and must be a valid UUID",
      },
    },
    name: {
      type: String,
      required: [true, "Permission name is required"],
      unique: true,
      trim: true,
      maxlength: [100, "Permission name cannot exceed 100 characters"],
    },
    description: {
      type: String,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
    resource: {
      type: String,
      required: [true, "Resource is required"],
      trim: true,
      maxlength: [50, "Resource cannot exceed 50 characters"],
    },
    action: {
      type: String,
      required: [true, "Action is required"],
      trim: true,
      maxlength: [50, "Action cannot exceed 50 characters"],
    },
    category: {
      type: String,
      trim: true,
      maxlength: [50, "Category cannot exceed 50 characters"],
    },
    conditions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isSystem: {
      type: Boolean,
      default: false,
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

permissionSchema.index({ name: 1 });
permissionSchema.index({ resource: 1, action: 1 });
permissionSchema.index({ category: 1 });
permissionSchema.index({ isActive: 1 });
permissionSchema.index({ isSystem: 1 });

permissionSchema.virtual("fullName").get(function () {
  return `${this.resource}:${this.action}`;
});

permissionSchema.methods.matches = function (resource, action) {
  return this.resource === resource && this.action === action;
};

permissionSchema.methods.isGrantedFor = function (context = {}) {
  if (!this.conditions || Object.keys(this.conditions).length === 0) {
    return true;
  }

  for (const [key, value] of Object.entries(this.conditions)) {
    if (context[key] !== value) {
      return false;
    }
  }

  return true;
};

permissionSchema.statics.findByResource = function (resource) {
  return this.find({ resource, isActive: true });
};

permissionSchema.statics.findByCategory = function (category) {
  return this.find({ category, isActive: true });
};

permissionSchema.statics.findByAction = function (action) {
  return this.find({ action, isActive: true });
};

permissionSchema.statics.searchPermissions = function (query) {
  const searchRegex = new RegExp(query, "i");
  return this.find({
    $or: [
      { name: searchRegex },
      { description: searchRegex },
      { resource: searchRegex },
      { action: searchRegex },
    ],
    isActive: true,
  });
};

permissionSchema.pre("save", function (next) {
  if (!this.isSystem && !this.userId) {
    const error = new Error("User ID is required for non-system permissions");
    error.name = "ValidationError";
    return next(error);
  }

  if (this.isModified("name")) {
    this.name = this.name.toLowerCase().replace(/\s+/g, "_");
  }

  if (this.isModified("resource")) {
    this.resource = this.resource.toLowerCase();
  }

  if (this.isModified("action")) {
    this.action = this.action.toLowerCase();
  }

  next();
});

permissionSchema.statics.findByPermissionId = function (permissionId) {
  return this.findOne({ permissionId });
};

permissionSchema.pre("remove", async function (next) {
  if (this.isSystem) {
    const error = new Error("Cannot delete system permissions");
    error.name = "ValidationError";
    return next(error);
  }

  const Role = mongoose.model("Role");

  const assignedRoles = await Role.countDocuments({
    permissions: this.permissionId,
  });

  if (assignedRoles > 0) {
    const error = new Error(
      "Cannot delete permission that is assigned to roles"
    );
    error.name = "ValidationError";
    return next(error);
  }

  next();
});

permissionSchema.plugin(mongoosePaginate);

module.exports = mongoose.model("Permission", permissionSchema);
