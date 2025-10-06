const customErrors = require('./customErrors');
const errorHandler = require('./errorHandler');

module.exports = {
    ...customErrors,
    errorHandler
};