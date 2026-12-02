import type { CommercialStatus, FontEntry } from "../types";
import { loadGoogleFont } from "./bunny";
import { loadFontshareFont } from "./fontshare";
import { loadFontsourceFont } from "./fontsource";
import { loadCodeFont } from "./codefonts";
import { loadCollletttivoFont, loadOpenFoundryFont } from "./foundries";

export function loadRemoteFont(font: FontEntry): Promise<void> {
  if (font.source === "google") return loadGoogleFont(font);
  if (font.source === "fontshare") return loadFontshareFont(font);
  if (font.source === "fontsource") return loadFontsourceFont(font);
  // Same chunk the catalog came from, so this import is already resolved.
  if (font.source === "programmingfonts") {
    return import("./programmingfonts").then((m) => m.loadProgrammingFont(font));
  }
  if (font.source === "codefonts") return loadCodeFont(font);
  if (font.source === "collletttivo") return loadCollletttivoFont(font);
  if (font.source === "openfoundry") return loadOpenFoundryFont(font);
  return Promise.resolve();
}

export function formatSourceLabel(font: FontEntry): string {
  switch (font.source) {
    case "google":
      return "Google Fonts";
    case "fontshare":
      return "Fontshare";
    case "fontsource":
      return "Fontsource";
    case "programmingfonts":
      return "Programming Fonts";
    case "codefonts":
      return "Code fonts";
    case "collletttivo":
      return "Collletttivo";
    case "openfoundry":
      return "Open Foundry";
    case "system":
      return "System";
    case "local":
      return font.localOrigin === "system" ? "System" : "Uploaded";
    default: {
      // Exhaustive over FontSource; the assignment fails to compile if a source is added.
      const unreachable: never = font.source;
      return unreachable;
    }
  }
}

export interface CommercialBadgeInfo {
  status: CommercialStatus;
  label: string;
  title: string;
}

export function getCommercialBadge(font: FontEntry): CommercialBadgeInfo {
  const status: CommercialStatus =
    font.commercialStatus ??
    (font.source === "local" ? "verify" : "commercial");

  if (status === "commercial") {
    let title = "Open-source licence — free for personal and commercial use";
    if (font.source === "fontshare") {
      title =
        font.license === "SIL OFL"
          ? "SIL Open Font License — free for personal and commercial use"
          : "ITF Free Font License — free for personal and commercial use (proprietary freeware)";
    } else if (font.license) {
      title = `${font.license} — free for personal and commercial use`;
    }
    return {
      status,
      label: "Commercial OK",
      title,
    };
  }
  if (status === "non-commercial") {
    return {
      status,
      label: "Non-commercial",
      title: font.license
        ? `${font.license} — restricted to non-commercial / personal use`
        : "Restricted to personal or non-commercial use — check the licence before commercial work",
    };
  }
  if (status === "system") {
    return {
      status,
      label: "System",
      title:
        "Installed with the operating system — it cannot be hosted, so a shared link may show a fallback for others",
    };
  }
  return {
    status,
    label: "Check licence",
    title:
      "Local or system font — verify commercial rights in the font's licence",
  };
}
