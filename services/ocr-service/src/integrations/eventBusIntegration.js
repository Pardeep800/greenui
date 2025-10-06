const { getEventBus } = require("@leed-ai/event-bus");
const Logger = require("@leed-ai/logger");

const logger = new Logger("event-bus-integration");

let eventBusInstance = null;

const getEventBusIntegration = async () => {
  if (!eventBusInstance) {
    try {
      eventBusInstance = getEventBus();
      await eventBusInstance.connect();

      logger.info("Event bus integration initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize event bus integration:", error);
      throw error;
    }
  }

  return eventBusInstance;
};

const publishEvent = async (eventType, data) => {
  try {
    if (!eventBusInstance) {
      await getEventBusIntegration();
    }

    await eventBusInstance.publish(eventType, data);
    logger.debug(`Event published: ${eventType}`, {
      eventType,
      dataKeys: Object.keys(data),
    });
  } catch (error) {
    logger.error(`Failed to publish event: ${eventType}`, error);
    throw error;
  }
};

const subscribeToEvent = async (eventType, handler, options = {}) => {
  try {
    if (!eventBusInstance) {
      await getEventBusIntegration();
    }

    await eventBusInstance.subscribe(eventType, handler, options);
    logger.info(`Subscribed to event: ${eventType}`);
  } catch (error) {
    logger.error(`Failed to subscribe to event: ${eventType}`, error);
    throw error;
  }
};

module.exports = {
  getEventBusIntegration,
  publishEvent,
  subscribeToEvent,
};
