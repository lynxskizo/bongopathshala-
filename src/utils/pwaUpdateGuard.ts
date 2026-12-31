export const UPDATE_GUARD_STORAGE_KEY = 'bp_pwa_update_guard_v1';
export const LEGACY_DISMISSED_VERSION_KEY = 'bp_dismissed_update_version_v1';

// Cooldown after user clicks "Update Now" so lingering SW lifecycle callbacks don't re-open the modal after reload
export const UPDATE_APPLIED_COOLDOWN_MS = 5 * 60 * 1000;
// Cooldown after user clicks "Later" / Close on a Service Worker update prompt
export const SW_DISMISS_COOLDOWN_MS = 6 * 60 * 60 * 1000;
// Cooldown for hiding server version prompt right after an update tap even if a stale HTML cache briefly lingers
export const SERVER_APPLIED_GRACE_MS = 15 * 60 * 1000;

export interface PwaUpdateGuardState {
  appliedAt?: number;
  appliedVersion?: string;
  appliedSwUrl?: string;
  dismissedSwAt?: number;
  dismissedSwUrl?: string;
  dismissedVersion?: string;
}

const memoryFallback = new Map<string, string>();

function readRawStorage(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return memoryFallback.get(key) ?? null;
}

function writeRawStorage(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

export function readUpdateGuardState(): PwaUpdateGuardState {
  const raw = readRawStorage(UPDATE_GUARD_STORAGE_KEY);
  const legacyDismissed = readRawStorage(LEGACY_DISMISSED_VERSION_KEY);
  let parsed: PwaUpdateGuardState = {};
  if (raw) {
    try {
      const candidate = JSON.parse(raw) as unknown;
      if (candidate && typeof candidate === 'object') {
        parsed = candidate as PwaUpdateGuardState;
      }
    } catch {
      parsed = {};
    }
  }
  if (!parsed.dismissedVersion && legacyDismissed) {
    parsed.dismissedVersion = legacyDismissed;
  }
  return parsed;
}

export function writeUpdateGuardState(state: PwaUpdateGuardState): PwaUpdateGuardState {
  writeRawStorage(UPDATE_GUARD_STORAGE_KEY, JSON.stringify(state));
  if (state.dismissedVersion) {
    writeRawStorage(LEGACY_DISMISSED_VERSION_KEY, state.dismissedVersion);
  }
  return state;
}

export function shouldNotifySwUpdate(
  state: PwaUpdateGuardState,
  waitingSwUrl?: string | null,
  now = Date.now()
): boolean {
  if (typeof state.appliedAt === 'number' && state.appliedAt <= now) {
    const elapsed = now - state.appliedAt;
    if (elapsed < UPDATE_APPLIED_COOLDOWN_MS) {
      return false;
    }
    if (
      waitingSwUrl &&
      state.appliedSwUrl &&
      waitingSwUrl === state.appliedSwUrl &&
      elapsed < SW_DISMISS_COOLDOWN_MS
    ) {
      return false;
    }
  }

  if (typeof state.dismissedSwAt === 'number' && state.dismissedSwAt <= now) {
    const elapsed = now - state.dismissedSwAt;
    if (elapsed < SW_DISMISS_COOLDOWN_MS) {
      if (!waitingSwUrl || !state.dismissedSwUrl || waitingSwUrl === state.dismissedSwUrl) {
        return false;
      }
    }
  }

  return true;
}

export function shouldShowServerUpdate(
  state: PwaUpdateGuardState,
  serverVersion: string | undefined | null,
  bundledVersion: string,
  now = Date.now()
): boolean {
  if (!serverVersion || serverVersion === bundledVersion) {
    return false;
  }
  if (state.dismissedVersion === serverVersion) {
    return false;
  }
  if (
    state.appliedVersion === serverVersion &&
    typeof state.appliedAt === 'number' &&
    now - state.appliedAt < SERVER_APPLIED_GRACE_MS
  ) {
    return false;
  }
  return true;
}

export function recordUpdateApplied(
  state: PwaUpdateGuardState,
  opts: { version?: string | null; swUrl?: string | null },
  now = Date.now()
): PwaUpdateGuardState {
  const next: PwaUpdateGuardState = {
    ...state,
    appliedAt: now,
    appliedVersion: opts.version || state.appliedVersion,
    appliedSwUrl: opts.swUrl || state.appliedSwUrl,
    dismissedVersion: opts.version || state.dismissedVersion,
  };
  return next;
}

export function recordUpdateDismissed(
  state: PwaUpdateGuardState,
  opts: { version?: string | null; swUrl?: string | null; forSw?: boolean },
  now = Date.now()
): PwaUpdateGuardState {
  const next: PwaUpdateGuardState = {
    ...state,
    dismissedVersion: opts.version || state.dismissedVersion,
  };
  if (opts.forSw || opts.swUrl) {
    next.dismissedSwAt = now;
    if (opts.swUrl) {
      next.dismissedSwUrl = opts.swUrl;
    }
  }
  return next;
}

export function clearSwSuppression(state: PwaUpdateGuardState): PwaUpdateGuardState {
  const next = { ...state };
  delete next.dismissedSwAt;
  delete next.dismissedSwUrl;
  delete next.appliedAt;
  delete next.appliedSwUrl;
  return next;
}
