/**
 * jsdom (the fake browser Jest uses) has no fetch API. React Router's data router
 * creates a Request object for every navigation, so we give jsdom Node's own versions.
 * AbortController/AbortSignal must come from Node too: Node's Request rejects jsdom's signal.
 * BroadcastChannel (how browser tabs of the app talk to each other) is missing from jsdom too.
 */
const { TestEnvironment } = require('jest-environment-jsdom');

const FROM_NODE = [
  'fetch',
  'Request',
  'Response',
  'Headers',
  'AbortController',
  'AbortSignal',
  'ReadableStream',
  'TextEncoder',
  'TextDecoder',
  'BroadcastChannel',
];

class JsdomWithFetchEnvironment extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    for (const name of FROM_NODE) {
      this.global[name] = globalThis[name];
    }
  }
}

module.exports = JsdomWithFetchEnvironment;
