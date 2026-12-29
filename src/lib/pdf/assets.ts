import templateAsset from "@/assets/ain-templates.pdf.asset.json";
import regularAsset from "@/assets/LiberationSans-Regular.ttf.asset.json";
import boldAsset from "@/assets/LiberationSans-Bold.ttf.asset.json";
import enterpriseRegularUrl from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";
import enterpriseBoldUrl from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff2?url";
import type { PdfAssets } from "./generate";

let cache: Promise<PdfAssets> | null = null;

async function bytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("The original letterhead or fonts are unavailable in this project. Re-upload the source PDF and fonts to restore previews and downloads.");
  return new Uint8Array(await res.arrayBuffer());
}

async function bundledBytes(localUrl: string, projectUrl: string): Promise<Uint8Array> {
  try {
    const res = await fetch(localUrl);
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  } catch {
    // Try the project asset URL below.
  }
  return bytes(projectUrl);
}

/** Loads the original letterhead template and fonts once per session. */
export function loadPdfAssets(): Promise<PdfAssets> {
  if (!cache) {
    cache = Promise.all([
      bundledBytes("/ain-templates.pdf", templateAsset.url),
      bundledBytes("/LiberationSans-Regular.ttf", regularAsset.url),
      bundledBytes("/LiberationSans-Bold.ttf", boldAsset.url),
      bytes(enterpriseRegularUrl),
      bytes(enterpriseBoldUrl),
    ])
      .then(([template, regular, bold, enterpriseRegular, enterpriseBold]) => ({
        template,
        regular,
        bold,
        enterpriseRegular,
        enterpriseBold,
      }))
      .catch((e) => {
        cache = null;
        throw e;
      });
  }
  return cache;
}
