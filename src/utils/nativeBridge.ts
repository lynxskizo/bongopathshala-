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

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      FocusShield?: FocusShieldNativePlugin;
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
