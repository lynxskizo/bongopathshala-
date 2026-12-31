export interface InstalledAppInfo {
  label: string;
  packageName: string;
}

export interface NativeShieldStatus {
  available: boolean;
  vpnActive: boolean;
  callBlocking: boolean;
  callRoleHeld: boolean;
  endsAtMs: number;
}

interface FocusShieldNativePlugin {
  getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }>;
  startVpn(options: { packages: string[]; endsAtMs: number }): Promise<{ active: boolean; status: string }>;
  stopVpn(): Promise<{ active: boolean }>;
  requestCallRole(): Promise<{ granted: boolean }>;
  setCallBlocking(options: { enabled: boolean; endsAtMs: number }): Promise<{ enabled: boolean }>;
  scheduleExactAlarm(options: { id: number; title: string; triggerAtMs: number }): Promise<{ scheduled: boolean; exact?: boolean }>;
  cancelAlarm(options: { id: number }): Promise<{ cancelled: boolean }>;
  getStatus(): Promise<{ vpnActive: boolean; callBlocking: boolean; callRoleHeld: boolean; endsAtMs: number }>;
}

export interface NativeUpdateProgressEvent {
  kind: 'ota' | 'apk';
  stage: 'downloading' | 'verifying' | 'extracting' | 'applying' | 'ready' | 'error';
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
}

export interface NativeUpdateCheckResult {
  available: boolean;
  offline?: boolean;
  updateType?: 'ota' | 'apk' | 'none';
  version?: string;
  versionCode?: number;
  installedVersionName?: string;
  installedVersionCode?: number;
  activeWebVersion?: string;
  otaUrl?: string;
  otaSha256?: string;
  apkUrl?: string;
  apkSha256?: string;
  titleBn?: string;
  titleEn?: string;
  highlightsBn?: string[];
  highlightsEn?: string[];
  canRequestInstalls?: boolean;
}

interface CapacitorPluginListenerHandle {
  remove: () => Promise<void>;
}

interface AppUpdaterNativePlugin {
  getAppInfo(): Promise<{
    versionName: string;
    versionCode: number;
    activeWebVersion: string;
    usingOta: boolean;
    canRequestInstalls: boolean;
    hasPendingApk: boolean;
    pendingApkVersion: string;
  }>;
  checkForUpdate(options?: {
    versionApiUrl?: string;
    releaseMetaUrl?: string;
  }): Promise<NativeUpdateCheckResult>;
  downloadAndApplyOta(options: {
    otaUrl: string;
    version: string;
    sha256?: string;
  }): Promise<{ applied: boolean; version: string }>;
  downloadAndInstallApk(options: {
    apkUrl: string;
    version: string;
    sha256?: string;
  }): Promise<{ status: 'installer_launched' | 'permission_required'; apkReady: boolean }>;
  installPendingApk(): Promise<{ status: 'installer_launched' | 'permission_required' | 'missing' }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: NativeUpdateProgressEvent) => void
  ): Promise<CapacitorPluginListenerHandle>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      FocusShield?: FocusShieldNativePlugin;
      AppUpdater?: AppUpdaterNativePlugin;
    };
  };
}

const DEFAULT_NATIVE_API_BASE = 'https://ais-pre-tuwgtk2fqdezut5jivdx6s-1029246619399.asia-northeast1.run.app';

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return false;
  try {
    if (typeof cap.isNativePlatform === 'function') {
      return cap.isNativePlatform();
    }
    if (typeof cap.getPlatform === 'function') {
      const platform = cap.getPlatform();
      return platform === 'android' || platform === 'ios';
    }
  } catch {
    return false;
  }
  return false;
}

export function getApiBaseUrl(): string {
  if (!isNativeAndroidApp()) return '';
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  const base = configured || DEFAULT_NATIVE_API_BASE;
  return base.replace(/\/+$/, '');
}

export function resolveApiUrl(path: string): string {
  if (!path.startsWith('/api')) return path;
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

function getFocusShieldPlugin(): FocusShieldNativePlugin | null {
  if (!isNativeAndroidApp()) return null;
  const cap = (window as CapacitorWindow).Capacitor;
  return cap?.Plugins?.FocusShield || null;
}

export const nativeFocusShield = {
  isAvailable(): boolean {
    return Boolean(getFocusShieldPlugin());
  },

  async getInstalledApps(): Promise<InstalledAppInfo[]> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return [];
    try {
      const res = await plugin.getInstalledApps();
      return Array.isArray(res?.apps) ? res.apps : [];
    } catch {
      return [];
    }
  },

  async startVpn(packages: string[], endsAtMs: number): Promise<{ active: boolean; status: string }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { active: false, status: 'web_unsupported' };
    return plugin.startVpn({ packages, endsAtMs });
  },

  async stopVpn(): Promise<{ active: boolean }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { active: false };
    return plugin.stopVpn();
  },

  async requestCallRole(): Promise<{ granted: boolean }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { granted: false };
    return plugin.requestCallRole();
  },

  async setCallBlocking(enabled: boolean, endsAtMs: number): Promise<{ enabled: boolean }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { enabled: false };
    return plugin.setCallBlocking({ enabled, endsAtMs });
  },

  async scheduleExactAlarm(id: number, title: string, triggerAtMs: number): Promise<{ scheduled: boolean; exact?: boolean }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { scheduled: false };
    return plugin.scheduleExactAlarm({ id, title, triggerAtMs });
  },

  async cancelAlarm(id: number): Promise<{ cancelled: boolean }> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) return { cancelled: false };
    return plugin.cancelAlarm({ id });
  },

  async getStatus(): Promise<NativeShieldStatus> {
    const plugin = getFocusShieldPlugin();
    if (!plugin) {
      return { available: false, vpnActive: false, callBlocking: false, callRoleHeld: false, endsAtMs: 0 };
    }
    try {
      const s = await plugin.getStatus();
      return {
        available: true,
        vpnActive: Boolean(s?.vpnActive),
        callBlocking: Boolean(s?.callBlocking),
        callRoleHeld: Boolean(s?.callRoleHeld),
        endsAtMs: typeof s?.endsAtMs === 'number' ? s.endsAtMs : 0,
      };
    } catch {
      return { available: true, vpnActive: false, callBlocking: false, callRoleHeld: false, endsAtMs: 0 };
    }
  },
};

function getAppUpdaterPlugin(): AppUpdaterNativePlugin | null {
  if (!isNativeAndroidApp()) return null;
  const cap = (window as CapacitorWindow).Capacitor;
  return cap?.Plugins?.AppUpdater || null;
}

export const nativeAppUpdater = {
  isAvailable(): boolean {
    return Boolean(getAppUpdaterPlugin());
  },

  async checkForUpdate(options?: {
    versionApiUrl?: string;
    releaseMetaUrl?: string;
  }): Promise<NativeUpdateCheckResult | null> {
    const plugin = getAppUpdaterPlugin();
    if (!plugin) return null;
    return plugin.checkForUpdate({
      versionApiUrl: options?.versionApiUrl || `${getApiBaseUrl()}/api/version`,
      releaseMetaUrl: options?.releaseMetaUrl,
    });
  },

  async downloadAndApplyOta(options: {
    otaUrl: string;
    version: string;
    sha256?: string;
  }): Promise<{ applied: boolean; version: string }> {
    const plugin = getAppUpdaterPlugin();
    if (!plugin) {
      throw new Error('Native AppUpdater plugin unavailable');
    }
    return plugin.downloadAndApplyOta(options);
  },

  async downloadAndInstallApk(options: {
    apkUrl: string;
    version: string;
    sha256?: string;
  }): Promise<{ status: 'installer_launched' | 'permission_required'; apkReady: boolean }> {
    const plugin = getAppUpdaterPlugin();
    if (!plugin) {
      throw new Error('Native AppUpdater plugin unavailable');
    }
    return plugin.downloadAndInstallApk(options);
  },

  async installPendingApk(): Promise<{ status: 'installer_launched' | 'permission_required' | 'missing' }> {
    const plugin = getAppUpdaterPlugin();
    if (!plugin) {
      return { status: 'missing' };
    }
    return plugin.installPendingApk();
  },

  async onProgress(
    handler: (event: NativeUpdateProgressEvent) => void
  ): Promise<(() => void) | null> {
    const plugin = getAppUpdaterPlugin();
    if (!plugin || typeof plugin.addListener !== 'function') return null;
    try {
      const handle = await plugin.addListener('downloadProgress', handler);
      return () => {
        void handle.remove();
      };
    } catch {
      return null;
    }
  },
};
