'use strict';

/**
 * Replaces the API keys in an answer of the gateway, so that the answer can be logged.
 * A new key is the `username` of the answer, and the configuration lists all keys in `whitelist`.
 *
 * @param {string} body answer of the gateway
 * @returns {string} the answer without API keys
 */
function hideApiKeys(body) {
    try {
        return JSON.stringify(JSON.parse(body), (key, value) =>
            key === 'username' || key === 'whitelist' ? '***' : value,
        );
    } catch {
        // Not JSON, for example an error page: it contains no keys
        return body;
    }
}

module.exports = { hideApiKeys };
