/**
 * Sistema de actualizaciones de Yude Facturas (cliente).
 *
 * Solo consulta GitHub Releases y devuelve la URL del ZIP de la última versión.
 * La descarga real del archivo se delega al proceso principal de Electron
 * (que tiene acceso a Node.js) a través de IPC: ver electron/preload.cjs y
 * electron/main.cjs (canal "download-update").
 *
 * El repositorio es privado: https://github.com/kleiverTovar/facturas_yude
 * Para que la app pueda consultar releases sin token, el repo debe ser PÚBLICO.
 * Si se mantiene privado, hay que inyectar GITHUB_TOKEN en el proceso principal
 * (ver electron/main.cjs) o hacer el repo público.
 */

const GITHUB_OWNER = 'kleiverTovar';
const GITHUB_REPO = 'facturas_yude';
const CURRENT_VERSION = '0.1.0';

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  latestUrl: string | null;
  releasedAt: string | null;
  notes: string | null;
  downloadSizeBytes?: number;
}

function buildHeaders(): HeadersInit {
  const headers: HeadersInit = { Accept: 'application/vnd.github+json' };
  // El token solo existe en el proceso main, no en el cliente. El cliente llama
  // a la API pública; si el repo es privado devolverá 404 y no se mostrará
  // ninguna actualización (el main puede inyectar el token si se configura).
  return headers;
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  const result: UpdateInfo = {
    available: false,
    currentVersion: CURRENT_VERSION,
    latestVersion: CURRENT_VERSION,
    latestUrl: null,
    releasedAt: null,
    notes: null,
  };

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
      { headers: buildHeaders(), signal: AbortSignal.timeout(15000) },
    );

    if (res.status === 404) {
      // Repo privado sin token o release no existe: no hay actualización visible.
      return result;
    }
    if (!res.ok) {
      throw new Error(`GitHub API respondió ${res.status}`);
    }

    const release = (await res.json()) as {
      tag_name?: string;
      published_at?: string;
      body?: string;
      assets?: Array<{ name: string; browser_download_url: string; size: number }>;
    };

    const latestTag = release.tag_name?.replace(/^v/i, '') || CURRENT_VERSION;
    const latestUrl =
      release.assets?.find((a) => a.name.endsWith('.zip'))?.browser_download_url ?? null;

    result.latestVersion = latestTag;
    result.latestUrl = latestUrl;
    result.releasedAt = release.published_at ?? null;
    result.notes = release.body ?? null;
    if (release.assets?.[0]) result.downloadSizeBytes = release.assets[0].size;

    result.available = latestTag !== CURRENT_VERSION && Boolean(latestUrl);
    return result;
  } catch (err) {
    // Sin red o sin acceso: no fallamos fuerte; simplemente no hay actualización.
    console.warn('[updater] no se pudo consultar GitHub:', err);
    return result;
  }
}

/**
 * Pide al proceso principal de Electron que descargue el ZIP de la actualización.
 * Se comunica a través de IPC (canal "download-update") expuesto en el preload.
 * Devuelve true si el main inició la descarga correctamente.
 */
export async function requestDownloadUpdate(downloadUrl: string): Promise<boolean> {
  const electronApi = (window as unknown as { electronAPI?: { downloadUpdate: (url: string) => Promise<boolean> } })
    .electronAPI;
  if (!electronApi?.downloadUpdate) {
    console.warn('[updater] IPC no disponible (no se está ejecutando dentro de Electron)');
    return false;
  }
  try {
    return await electronApi.downloadUpdate(downloadUrl);
  } catch (err) {
    console.error('[updater] error en IPC downloadUpdate:', err);
    return false;
  }
}
