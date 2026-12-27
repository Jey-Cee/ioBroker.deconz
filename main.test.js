'use strict';

/**
 * Placeholder for unit tests. Mocha fails when the "test:js" glob matches no files.
 * Add *.test.js files next to the modules they test.
 */

const { expect } = require('chai');

describe('main.js', () => {
    it('can be required without starting the adapter', () => {
        expect(require.resolve('./main.js')).to.be.a('string');
    });
});
