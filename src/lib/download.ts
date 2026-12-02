import type { FontEntry } from "../types";
import { faceFilesFor, type FontFaceFile } from "./faceFiles";
import { buildZip } from "./zip";

/**
 * Getting the font out of the app.
 *
 * Three shapes, because the sources differ:
 * - Fontsource (which also mirrors every Google Fonts family) serves a ready-made zip
 *   from a CORS-open bucket, so the app can fetch it, name it and save it.
 * - Fontshare builds the zip per request and answers only its own origin, so the browser
 *   downloads it directly; its `Content-Disposition` keeps the page where it is.
 * - Programming Fonts, Code fonts, Collletttivo and Open Foundry are loose files on CORS-open CDNs, so the faces the
 *   app already knows are packed in the browser.
 * Device and uploaded fonts have no file to hand out, and say so.
 */

export type FontDownload =
  | { kind: "fetch"; url: string; filename: string; note: string }
  | { kind: "open"; url: string; filename: string; note: string }
  | { kind: "pack"; files: FontFaceFile[]; filename: string; note: string }
  | { kind: "none"; reason: string };

const FONTSOURCE_ZIP = (slug: string): string =>
  `https://r2.fontsource.org/fonts/${encodeURIComponent(slug)}@latest/download.zip`;

/* A stalled CDN must not leave the button spinning forever: the browser aborts the
   request, which lands in the same error path as a failed one. The drawer's spinner
   uses the same budget, so it never clears before the failure toast is due. */
export const NETWORK_TIMEOUT_MS = 60_000;

function timedFetch(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(NETWORK_TIMEOUT_MS) });
}

const PACK_ORIGIN: Partial<Record<FontEntry["source"], string>> = {
  programmingfonts: "the Programming Fonts collection",
  codefonts: "the Code fonts CDN",
  collletttivo: "Collletttivo's repositories",
  openfoundry: "Open Foundry's webfont host",
};

export function fontDownload(font: FontEntry): FontDownload {
  switch (font.source) {
    case "google":
      return {
        kind: "fetch",
        url: FONTSOURCE_ZIP(font.slug),
        filename: `${font.slug}.zip`,
        note: "The zip (TTF, WOFF2 and the licence file) comes from the Fontsource registry, which mirrors the same family.",
      };
    case "fontsource":
      return {
        kind: "fetch",
        url: FONTSOURCE_ZIP(font.slug),
        filename: `${font.slug}.zip`,
        note: "The zip (TTF, WOFF2 and the licence file) comes from the Fontsource registry.",
      };
    case "fontshare":
      return {
        kind: "open",
        url: `https://api.fontshare.com/v2/fonts/download/${encodeURIComponent(font.slug)}`,
        filename: `${font.slug}.zip`,
        note: "Fontshare builds this zip on its own server, so the browser downloads it directly.",
      };
    case "programmingfonts":
    case "codefonts":
    case "collletttivo":
    case "openfoundry": {
      const files = faceFilesFor(font);
      if (files.length === 0) {
        return {
          kind: "none",
          reason:
            "This collection's face files have not loaded yet. Reload the page and try again.",
        };
      }
      return {
        kind: "pack",
        files,
        filename: `${font.slug}.zip`,
        note: `${files.length} ${files.length === 1 ? "file" : "files"}, packed in this browser from ${PACK_ORIGIN[font.source]}.`,
      };
    }
    case "system":
      return {
        kind: "none",
        reason:
          "Installed with this device’s operating system, so there is no file for typediff to hand out. Export or install it through the system’s own font tools.",
      };
    case "local":
      return {
        kind: "none",
        reason:
          "This font was read from files you opened, and the originals are already on your machine.",
      };
    default: {
      const unreachable: never = font.source;
      return unreachable;
    }
  }
}

export interface DownloadResult {
  ok: boolean;
  message: string;
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // The browser reads the blob when the download starts; revoking in the same tick can
  // race it, so the object URL is released well after.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i.exec(header);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Lets the browser download a URL whose response is an attachment. */
function openDownload(url: string): void {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export async function saveDownload(
  download: FontDownload,
  familyName: string,
): Promise<DownloadResult> {
  if (download.kind === "none") return { ok: false, message: download.reason };

  if (download.kind === "open") {
    openDownload(download.url);
    return { ok: true, message: `Downloading ${familyName} from Fontshare…` };
  }

  try {
    if (download.kind === "fetch") {
      const response = await timedFetch(download.url);
      if (!response.ok) {
        return {
          ok: false,
          message:
            response.status === 404
              ? `${familyName} is not in the Fontsource download library. Use the source page link instead.`
              : `Fontsource answered ${response.status} for ${familyName}. Try again in a moment.`,
        };
      }
      const filename =
        filenameFromDisposition(response.headers.get("content-disposition")) ??
        download.filename;
      saveBlob(await response.blob(), filename);
      return { ok: true, message: `Saved ${filename}.` };
    }

    const entries = await Promise.all(
      download.files.map(async (file) => {
        const response = await timedFetch(file.url);
        if (!response.ok) throw new Error(`${file.name} (${response.status})`);
        return { name: file.name, data: new Uint8Array(await response.arrayBuffer()) };
      }),
    );
    saveBlob(buildZip(entries), download.filename);
    return {
      ok: true,
      message: `Saved ${download.filename} (${entries.length} ${entries.length === 1 ? "file" : "files"}).`,
    };
  } catch (error) {
    const reason =
      error instanceof DOMException && error.name === "TimeoutError"
        ? "the server took too long to answer"
        : error instanceof Error
          ? error.message
          : "network error";
    return {
      ok: false,
      message: `Couldn’t download ${familyName}: ${reason}. The source page link still works.`,
    };
  }
}
