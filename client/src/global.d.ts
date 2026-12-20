export {};

export interface UpdateStatusPayload {
  state:
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error'
    | 'disabled';
  version?: string;
  percent?: number;
  message?: string;
}

export interface YudeAppBridge {
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ state: string; version?: string; message?: string }>;
  installUpdate: () => Promise<{ ok: boolean; message?: string }>;
  onUpdateStatus: (callback: (payload: UpdateStatusPayload) => void) => () => void;
}

declare global {
  interface Window {
    yudeApp?: YudeAppBridge;
  }
}
