const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const mongoosePaginate = require("mongoose-paginate-v2");
const {
  getCategoryTypologyPoints,
  getCreditTypologyPoints,
} = require("../utils/typologyConfigs");

const aiEngineSchema = new mongoose.Schema(
  {
    workflow: {
      type: [String],
      default: [],
    },
    samples: [
      {
        name: { type: String, required: true },
        url: { type: String, default: null },
        text: { type: String, default: null },
      },
    ],
  },
  {
    _id: false,
  }
);

const typologyConfigSchema = new mongoose.Schema(
  {
    typology: {
      type: String,
      required: true,
      enum: [
        "office",
        "retail",
        "residential",
        "schools",
        "data_centres",
        "warehouse_and_distribution_centre",
        "core_and_shell",
        "healthcare",
        "education",
        "hospitality",
        "industrial",
        "mixed_use",
        "existing_buildings",
      ],
    },
    points: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    maxPoints: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    isApplicable: {
      type: Boolean,
      default: true,
    },
    guidelines: {
      type: String,
      required: false,
    },
    specialRequirements: {
      type: String,
      required: false,
    },
  },
  {
    _id: false,
  }
);

const creditSchema = new mongoose.Schema(
  {
    creditId: {
      type: String,
      default: uuidv4,
      unique: true,
      required: true,
    },
    creditCode: {
      type: String,
      trim: true,
      uppercase: true,
      required: true,
    },
    creditName: {
      type: String,
      required: true,
      trim: true,
    },
    leedVersion: {
      type: String,
      default: "v4",
      required: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    type: {
      type: String,
      enum: ["Credit", "Prerequisite"],
      required: true,
    },
    maxPoints: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    isRequired: {
      type: Boolean,
      default: false,
      required: true,
    },
    points: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },

    defaultPoints: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    typologyConfigs: [typologyConfigSchema],
    priority: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    stage: {
      type: String,
      enum: ["concept", "schematic", "detailed", "construction", "design"],
      required: true,
    },
    applicableFor: {
      type: String,
    },
    categoryId: {
      type: String,
      required: false,
    },
    enabled: {
      type: Boolean,
      required: false,
      default: true,
    },
    url: {
      type: String,
      required: false,
      default: null,
    },
    aiEngine: {
      type: aiEngineSchema,
      default: null,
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

const categorySchema = new mongoose.Schema(
  {
    categoryId: {
      type: String,
      default: uuidv4,
      unique: true,
      required: true,
    },
    categoryName: {
      type: String,
      required: true,
      trim: true,
    },
    categoryCode: {
      type: String,
      trim: true,
    },
    leedVersion: {
      type: String,
      default: "v4",
      required: true,
    },
    stage: {
      type: String,
      enum: ["concept", "schematic", "detailed", "construction", "design"],

      required: true,
    },
    points: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },

    defaultPoints: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },

    typologyConfigs: [typologyConfigSchema],
    priority: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      required: true,
    },
    enabled: {
      type: Boolean,
      required: false,
      default: true,
    },
    credits: [creditSchema],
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

categorySchema.statics.findByTypology = function (
  typology,
  leedVersion,
  stage,
  guidelines
) {
  const filter = {};

  if (leedVersion) filter.leedVersion = leedVersion;

  return this.find(filter).then((categories) => {
    if (!typology) {
      if (stage) {
        return categories.map((category) => {
          const categoryObj = category.toObject();
          categoryObj.credits = categoryObj.credits.filter(
            (credit) => credit.stage === stage
          );
          return categoryObj;
        });
      }
      return categories;
    }

    return categories
      .map((category) => {
        const categoryObj = category.toObject();

        const categoryTypologyConfig = getCategoryTypologyPoints(
          categoryObj.categoryCode,
          typology
        );

        if (categoryTypologyConfig) {
          categoryObj.points = categoryTypologyConfig.points;
          categoryObj.maxPoints = categoryTypologyConfig.maxPoints;
          categoryObj.isApplicable = categoryTypologyConfig.isApplicable;

          categoryObj.typologyConfigs = [categoryTypologyConfig];
        } else {
          categoryObj.points = 0;
          categoryObj.maxPoints = 0;
          categoryObj.isApplicable = true;
          categoryObj.typologyConfigs = [];
        }

        if (categoryObj.credits) {
          categoryObj.credits = categoryObj.credits
            .map((credit) => {
              const creditTypologyConfig = getCreditTypologyPoints(
                credit.creditCode,
                typology
              );

              if (creditTypologyConfig) {
                return {
                  ...credit,
                  points: creditTypologyConfig.points,
                  maxPoints: creditTypologyConfig.maxPoints,
                  isApplicable: creditTypologyConfig.isApplicable,
                  guidelines:
                    creditTypologyConfig.guidelines || credit.guidelines,
                  specialRequirements: creditTypologyConfig.specialRequirements,

                  typologyConfigs: [creditTypologyConfig],
                };
              }

              return {
                ...credit,
                isApplicable: true,
                typologyConfigs: [],
              };
            })
            .filter((credit) => {
              const creditTypologyConfig = getCreditTypologyPoints(
                credit.creditCode,
                typology
              );
              const isApplicable =
                !creditTypologyConfig ||
                creditTypologyConfig.isApplicable !== false;

              const stageMatch = !stage || credit.stage === stage;

              return isApplicable && stageMatch;
            });
        }

        return categoryObj;
      })
      .filter((category) => {
        const categoryTypologyConfig = getCategoryTypologyPoints(
          category.categoryCode,
          typology
        );
        return (
          !categoryTypologyConfig ||
          categoryTypologyConfig.isApplicable !== false
        );
      });
  });
};

categorySchema.methods.getPointsForTypology = function (typology) {
  if (!typology) return this.points || this.defaultPoints || 0;

  const typologyConfig = getCategoryTypologyPoints(this.categoryCode, typology);

  return typologyConfig
    ? typologyConfig.points
    : this.points || this.defaultPoints || 0;
};

categorySchema.methods.isApplicableForTypology = function (typology) {
  if (!typology) return true;

  const typologyConfig = getCategoryTypologyPoints(this.categoryCode, typology);

  return typologyConfig ? typologyConfig.isApplicable : true;
};

categorySchema.plugin(mongoosePaginate);
const Category = mongoose.model("Category", categorySchema);
module.exports = Category;
