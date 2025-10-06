require('dotenv').config();
const { app, initializeConnections } = require('./app');
const Logger = require('@leed-ai/logger');

const logger = new Logger('audit-service');
const PORT = process.env.PORT || 3007;

async function startServer() {
    try {
        // Initialize database connections
        await initializeConnections();

        // Start the server
        const server = app.listen(PORT, () => {
            logger.info(`🚀 Audit Service server running on port ${PORT}`);
            logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
        });

        // Handle server errors
        server.on('error', (error) => {
            logger.error('Server error:', error);
            process.exit(1);
        });

        return server;
    } catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}

// Start the server
startServer();