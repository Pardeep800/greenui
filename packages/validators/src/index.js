const middleware = require("./middleware");

const authSchemas = require("./schemas/auth");
const commonSchemas = require("./schemas/common");
const documentSchemas = require("./schemas/document");
const projectSchemas = require("./schemas/project");
const userSchemas = require("./schemas/user");
const bravoSchemas = require("./schemas/bravo");
const categorySchemas = require("./schemas/category");

const schemas = {
  ...authSchemas,
  ...commonSchemas,
  ...documentSchemas,
  ...projectSchemas,
  ...userSchemas,
  ...bravoSchemas,
  ...categorySchemas,
};

module.exports = {
  middleware,
  schemas,

  auth: authSchemas,
  common: commonSchemas,
  document: documentSchemas,
  project: projectSchemas,
  user: userSchemas,
  bravo: bravoSchemas,
};
