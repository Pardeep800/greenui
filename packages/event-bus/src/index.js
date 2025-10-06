const { EventBus, getEventBus } = require("./eventBus");
const eventTypes = require("./eventTypes");
const eventSchemas = require("./eventSchemas");
const eventUtils = require("./eventUtils");
const {
  UniversalAuditMiddleware,
  createUniversalAuditMiddleware,
  createConfigurableAuditMiddleware,
} = require("./auditMiddleware");
const {
  ServiceCommunicator,
  serviceCommunicator,
} = require("./serviceCommunicator");

module.exports = {
  EventBus,
  getEventBus,

  ...eventTypes,

  ...eventSchemas,

  ...eventUtils,

  createEventBus: getEventBus,

  UniversalAuditMiddleware,
  createUniversalAuditMiddleware,
  createConfigurableAuditMiddleware,

  createQuickAuditSetup: (serviceName, options = {}) => {
    const eventBus = getEventBus();
    return createUniversalAuditMiddleware(eventBus, {
      serviceName,
      ...options,
    });
  },

  EventTypes: eventTypes,
  EventSchemas: eventSchemas,
  EventUtils: eventUtils,

  // Service Communication
  ServiceCommunicator,
  serviceCommunicator,
};
