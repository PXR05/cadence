export { backendConfig } from "./config";
export {
  backendCapabilities,
  refreshBackendCapabilities,
} from "./capabilities.svelte";
export {
  backendCompatibility,
  checkBackendCompatibility,
  dismissBackendCompatibilityNotice,
  EXPECTED_API_VERSION,
  EXPECTED_CONTRACT_VERSION,
  type BackendCompatibilityStatus,
} from "./compatibility.svelte";
export {
  hasBackendCapability,
  requireBackendCapability,
  BackendFeatureDisabledError,
  type BackendCapabilityPath,
} from "./capabilities";
export {
  backendRuntime,
  getBackendUrl,
  buildBackendUrl,
  normalizeBackendUrl,
} from "./runtime.svelte";
export {
  backendRequest,
  backendJson,
  createBackendHeaders,
  setBackendSessionProvider,
} from "./client";
export type {
  BackendCapabilities,
  BackendConfig,
  BackendRoutes,
  RemoteBackendProvider,
} from "./types";
export {
  applyBackendUrlChange,
  type ApplyBackendUrlChangeOptions,
  type ApplyBackendUrlChangeResult,
} from "./switchBackend";
