'use strict';

const { expect } = require('chai');
const { EventEmitter } = require('node:events');

const API_KEY = '0123456789ABCDEF';
const LOGIN = 'admin:secret';

describe('main.js', () => {
    const originalFetch = global.fetch;
    const mainPath = require.resolve('./main.js');
    const stubs = {
        // What main.js uses of the adapter, without a js-controller
        [require.resolve('@iobroker/adapter-core')]: {
            Adapter: class extends EventEmitter {
                config = { bridge: '192.0.2.1', port: 80 };
                namespace = 'deconz.0';
                logs = [];
                answers = [];
                log = Object.fromEntries(
                    ['debug', 'info', 'warn', 'error'].map(level => [level, text => this.logs.push(String(text))]),
                );
                sendTo(_to, _command, message) {
                    this.answers.push(message);
                }
                subscribeStates() {}
                extendObject() {}
                async getObjectAsync() {}
                async extendForeignObjectAsync() {}
            },
        },
        [require.resolve('./lib/ssdp.js')]: {
            Discovery: class extends EventEmitter {
                listen() {}
            },
        },
    };
    const originals = Object.fromEntries(Object.keys(stubs).map(path => [path, require.cache[path]]));
    let adapter;
    let requests;
    let gateway;

    beforeEach(async () => {
        requests = [];
        for (const [id, exports] of Object.entries(stubs)) {
            // @ts-expect-error a cached module needs no more than this
            require.cache[id] = { id, filename: id, loaded: true, exports };
        }
        // @ts-expect-error main.js uses only the status and the text
        global.fetch = async (url, /** @type {any} */ options) => {
            requests.push({ url, authorization: options.headers.Authorization });
            return { status: gateway.status, text: async () => JSON.stringify(gateway.body) };
        };
        delete require.cache[mainPath];
        adapter = require('./main.js')();
        await adapter.onReady();
    });

    afterEach(() => {
        global.fetch = originalFetch;
        delete require.cache[mainPath];
        for (const [path, original] of Object.entries(originals)) {
            delete require.cache[path];
            if (original) {
                require.cache[path] = original;
            }
        }
    });

    const createAPIkey = async message => {
        await adapter.onMessage({ command: 'createAPIkey', from: 'admin', callback: {}, message });
        await new Promise(resolve => setImmediate(resolve));
    };

    it('creates an API key without writing the login or the key to the log', async () => {
        gateway = { status: 200, body: [{ success: { username: API_KEY } }] };
        await createAPIkey({ host: '192.0.2.1', port: '8080', credentials: LOGIN });

        const authorization = `Basic ${Buffer.from(LOGIN).toString('base64')}`;
        expect(requests).to.deep.equal([{ url: 'http://192.0.2.1:8080/api', authorization }]);
        expect(adapter.answers).to.deep.equal([{ native: { user: API_KEY } }]);
        const log = adapter.logs.join('\n');
        expect(log).to.include('API key created');
        expect(log).not.to.include(API_KEY);
        expect(log).not.to.include(authorization);
    });

    it('sends the default login if there is none', async () => {
        gateway = { status: 200, body: [{ success: { username: API_KEY } }] };
        await createAPIkey({ host: '192.0.2.1', credentials: null });

        const authorization = `Basic ${Buffer.from('delight:delight').toString('base64')}`;
        expect(requests).to.deep.equal([{ url: 'http://192.0.2.1:80/api', authorization }]);
    });

    it('answers with an error if the gateway is locked', async () => {
        gateway = { status: 403, body: [{ error: { type: 101, description: 'link button not pressed' } }] };
        await createAPIkey({ host: '192.0.2.1', credentials: null });

        expect(adapter.answers).to.deep.equal([{ error: 101 }]);
    });

    it('does not write the API keys of the gateway configuration to the log', async () => {
        gateway = { status: 200, body: { name: 'Phoscon', swversion: '2.30.2', whitelist: { [API_KEY]: {} } } };
        adapter.config.user = API_KEY;
        await adapter.onMessage({ command: 'getConfig', from: 'admin' });

        const log = adapter.logs.join('\n');
        expect(log).to.include('Phoscon');
        expect(log).not.to.include(API_KEY);
    });
});
