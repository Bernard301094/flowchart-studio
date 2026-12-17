/**
 * Descarga de archivos generados.
 * - En un navegador normal: enlace temporal con `download`.
 * - Publicada como artifact de Claude (marco aislado sin descargas directas): se usa la capacidad
 *   `downloads` de la plataforma, que pide confirmación al usuario.
 */

interface HostDownloads {
  save(request: { filename: string; data: Blob | string }): Promise<{ status: 'saved' | 'delivered' }>;
}

interface ClaudeHost {
  use(name: 'downloads'): Promise<HostDownloads | null>;
}

declare global {
  interface Window {
    claude?: ClaudeHost;
  }
}

/** Extensiones que acepta la plataforma; el resto se guarda con `.txt` añadido (p. ej. `.mmd.txt`). */
const HOST_EXTENSIONS = /\.(png|svg|json|txt|md|pdf)$/i;

let hostDownloads: Promise<HostDownloads | null> | null = null;

function getHostDownloads(): Promise<HostDownloads | null> | null {
  if (typeof window === 'undefined' || typeof window.claude?.use !== 'function') return null;
  hostDownloads ??= window.claude.use('downloads').catch(() => null);
  return hostDownloads;
}

// Se solicita al cargar para que esté resuelta cuando el usuario pulse "Exportar".
getHostDownloads();

const HOST_ERRORS: Record<string, string> = {
  rate_limited: 'Ya hay una descarga pendiente de confirmar. Inténtalo de nuevo en unos segundos.',
  too_large: 'El archivo es demasiado grande para esta vista.',
  host_unavailable: 'Esta app no puede guardar archivos: abre el diagrama en un navegador o en el ordenador.',
};

export class DownloadDeclinedError extends Error {
  constructor() {
    super('Descarga cancelada.');
    this.name = 'DownloadDeclinedError';
  }
}

/** Guarda un Blob con el nombre indicado. Lanza DownloadDeclinedError si el usuario cancela la confirmación. */
export async function downloadBlob(blob: Blob, filename: string): Promise<void> {
  const host = getHostDownloads();
  if (host) {
    const downloads = await host;
    if (!downloads) {
      throw new Error('Las descargas no están disponibles en esta vista. Puedes copiar el código desde el panel Mermaid.');
    }
    const name = HOST_EXTENSIONS.test(filename) ? filename : `${filename}.txt`;
    try {
      await downloads.save({ filename: name, data: blob });
      return;
    } catch (error) {
      const code = (error as { code?: string } | null)?.code ?? 'unavailable';
      if (code === 'declined') throw new DownloadDeclinedError();
      throw new Error(HOST_ERRORS[code] ?? 'Las descargas no están disponibles en esta vista.');
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, filename: string, mime: string): Promise<void> {
  return downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), filename);
}

/** Convierte un data URL en Blob (más fiable que descargar el data URL directamente en Safari). */
export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  const header = dataUrl.slice(0, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const mime = /data:([^;,]+)/.exec(header)?.[1] ?? 'application/octet-stream';
  if (header.includes(';base64')) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: mime });
  }
  return new Blob([decodeURIComponent(payload)], { type: mime });
}

/** Nombre de archivo con fecha: diagrama-2026-12-17.png */
export function datedFilename(extension: string): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `diagrama-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.${extension}`;
}
