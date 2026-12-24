// Tests only: the adapter with its fake connection and the names its own tests check.
export * from './index.js';
export { BURST_MS, RETRY_MS, TELL_MS } from './adapter.js';
export { fakeConnection, refusal, type FakeAnswer, type FakeConnection } from './fake.js';
