import { backendRequest } from "./client";
import { backendConfig } from "./config";
import type { components } from "./contract.generated";
import { demoMode } from "./demo-mode";

export const EXPECTED_API_VERSION = "v1" as const;
export const EXPECTED_CONTRACT_VERSION = "1.0.0" as const;

export type BackendCompatibilityStatus =
  | "unknown"
  | "compatible"
  | "server-outdated"
  | "client-outdated"
  | "contract-outdated";

export interface BackendCompatibilityState {
  status: BackendCompatibilityStatus;
  serverApiVersion: string | null;
  serverContractVersion: string | null;
  supportedVersions: string[];
  message: string | null;
  dismissed: boolean;
}

type HealthResponse = components["schemas"]["HealthResponse"];

export const backendCompatibility = $state<BackendCompatibilityState>({
  status: "unknown",
  serverApiVersion: null,
  serverContractVersion: null,
  supportedVersions: [],
  message: null,
  dismissed: false,
});

function parseMajorMinor(version: string | null): [number, number] | null {
  if (!version) return null;
  const match = version.trim().match(/^(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
}

function setCompatibility(
  next: Omit<BackendCompatibilityState, "dismissed">,
): BackendCompatibilityState {
  const messageChanged = backendCompatibility.message !== next.message;
  backendCompatibility.status = next.status;
  backendCompatibility.serverApiVersion = next.serverApiVersion;
  backendCompatibility.serverContractVersion = next.serverContractVersion;
  backendCompatibility.supportedVersions = next.supportedVersions;
  backendCompatibility.message = next.message;
  if (messageChanged) {
    backendCompatibility.dismissed = false;
  }
  return backendCompatibility;
}

export function dismissBackendCompatibilityNotice(): void {
  backendCompatibility.dismissed = true;
}

export async function checkBackendCompatibility(): Promise<BackendCompatibilityState> {
  if (demoMode) {
    return setCompatibility({
      status: "compatible",
      serverApiVersion: EXPECTED_API_VERSION,
      serverContractVersion: EXPECTED_CONTRACT_VERSION,
      supportedVersions: [EXPECTED_API_VERSION],
      message: null,
    });
  }

  try {
    const res = await backendRequest(backendConfig.routes.health, {
      authenticated: false,
    });
    if (!res.ok) {
      return setCompatibility({
        status: "unknown",
        serverApiVersion: null,
        serverContractVersion: null,
        supportedVersions: [],
        message: null,
      });
    }

    const body = (await res.json()) as Partial<HealthResponse> & {
      status?: string;
    };
    const supportedVersions = Array.isArray(body.supportedVersions)
      ? body.supportedVersions.filter(
          (v): v is string => typeof v === "string" && v.length > 0,
        )
      : [];
    const serverApiVersion =
      (typeof body.apiVersion === "string" ? body.apiVersion : null) ??
      res.headers.get("x-api-version");
    const serverContractVersion =
      (typeof body.contractVersion === "string"
        ? body.contractVersion
        : null) ?? res.headers.get("x-audiostream-contract-version");

    if (
      supportedVersions.includes(EXPECTED_API_VERSION) ||
      serverApiVersion === EXPECTED_API_VERSION
    ) {
      const serverMM = parseMajorMinor(serverContractVersion);
      const expectedMM = parseMajorMinor(EXPECTED_CONTRACT_VERSION);
      if (
        serverMM &&
        expectedMM &&
        serverMM[0] === expectedMM[0] &&
        serverMM[1] < expectedMM[1]
      ) {
        return setCompatibility({
          status: "contract-outdated",
          serverApiVersion,
          serverContractVersion,
          supportedVersions,
          message: `This AudioStream server (${serverContractVersion}) is slightly behind Cadence (${EXPECTED_CONTRACT_VERSION}). Some newer features may be unavailable.`,
        });
      }

      return setCompatibility({
        status: "compatible",
        serverApiVersion,
        serverContractVersion,
        supportedVersions,
        message: null,
      });
    }

    if (
      supportedVersions.length > 0 &&
      !supportedVersions.includes(EXPECTED_API_VERSION)
    ) {
      return setCompatibility({
        status: "client-outdated",
        serverApiVersion,
        serverContractVersion,
        supportedVersions,
        message: `This version of Cadence (API ${EXPECTED_API_VERSION}) is incompatible with the server (supports ${supportedVersions.join(", ")}). Please update Cadence.`,
      });
    }

    if (body.status === "ok") {
      return setCompatibility({
        status: "server-outdated",
        serverApiVersion: null,
        serverContractVersion: null,
        supportedVersions: [],
        message:
          "This AudioStream server is outdated and does not support API v1. Please update your AudioStream server.",
      });
    }
  } catch {
  }

  return setCompatibility({
    status: "unknown",
    serverApiVersion: null,
    serverContractVersion: null,
    supportedVersions: [],
    message: null,
  });
}
