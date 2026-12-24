/** The adapter's public names (docs/hm-ui-adapter.md). The fake connection of the tests is not one of them. */
export {
  createAdapter,
  PARTS,
  WORLD_KEYS,
  type AdapterOptions,
  type HmAdapter,
  type Part,
  type PartProblem,
} from './adapter.js';
export type { HomeSummary, RegistryEntry } from './answers.js';
export { AdapterError, errorOf, type FollowMessage, type HaConnection, type ReadMessage } from './connection.js';
export {
  dryRun,
  pressMessage,
  type DryRun,
  type PressAnswer,
  type PressMessage,
  type PressTransport,
} from './press.js';
