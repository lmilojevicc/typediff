import { describe, expect, test } from "bun:test";
import { BackupError, buildBackup, parseBackup, planImport, type ImportMode } from "./backup";

const storage = (values: Record<string, string>): Pick<Storage, "getItem"> => ({
  getItem: (key) => values[key] ?? null,
});

const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;

function sample(includeFiles: boolean) {
  return buildBackup({
    favorites: [
      { id: "openfoundry:inter", family: "Inter" },
      { id: "local:file:brand-abc", family: "Brand Sans" },
      { id: "local:sys:arial-1", family: "Arial" },
    ],
    uploads: [{ id: "local:file:brand-abc", family: "Brand Sans" }],
    installed: [{ fontId: "local:sys:arial-1", familyName: "Arial", postscriptNames: ["ArialMT"] }],
    files: [
      { key: "k", fontId: "local:file:brand-abc", fileName: "Brand-Regular.otf", data: bytes(1, 2, 3), addedAt: 1 },
    ],
    includeFiles,
    storage: storage({ "typediff:theme": "dark", "typediff:compare-v1": "[]" }),
    now: new Date("2026-12-02T00:00:00Z"),
  });
}

/* Family keys as the catalogs would give them: Inter is one family on two sources. */
const context = (favorites: string[]) => ({
  favorites,
  familyKeyOf: (id: string) =>
    ({ "google:inter": "inter", "openfoundry:inter": "inter", "google:lora": "lora" })[id],
  keyOfName: (name: string) => name.toLowerCase(),
  localIds: new Set<string>(),
  now: 100,
});

const roundTrip = (includeFiles: boolean) =>
  parseBackup(JSON.stringify(sample(includeFiles)));

describe("backup", () => {
  test("round-trips favourites, local fonts and only the allowlisted settings", () => {
    const backup = roundTrip(false);
    expect(backup.favorites.map((f) => f.id)).toEqual([
      "openfoundry:inter",
      "local:file:brand-abc",
      "local:sys:arial-1",
    ]);
    expect(backup.settings).toEqual({ "typediff:theme": "dark" });
    const upload = backup.localFonts.find((f) => f.origin === "file");
    expect(upload?.origin === "file" && upload.files).toEqual([{ fileName: "Brand-Regular.otf" }]);
  });

  test("rejects files that are not a backup, or from a newer version", () => {
    expect(() => parseBackup("not json")).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ app: "other" }))).toThrow(BackupError);
    expect(() =>
      parseBackup(JSON.stringify({ app: "typediff", kind: "backup", version: 99 })),
    ).toThrow(/newer/);
  });

  test("drops malformed ids, path-like file names and unknown settings", () => {
    const backup = parseBackup(
      JSON.stringify({
        app: "typediff",
        kind: "backup",
        version: 1,
        favorites: [{ id: "javascript:alert(1)" }, { id: "google:lora", family: "Lora" }, 5],
        localFonts: [
          { id: "local:file:x", family: "X", origin: "file", files: [{ fileName: "../../evil.otf", data: "AQID" }, { fileName: "a.exe" }] },
          { id: "local:sys:../x", family: "Y", origin: "system" },
        ],
        settings: { "typediff:theme": "light", "typediff:favorites-v1": "[]", "typediff:code-v1": 7 },
      }),
    );
    expect(backup.favorites).toEqual([{ id: "google:lora", family: "Lora" }]);
    expect(backup.localFonts).toEqual([
      { id: "local:file:x", family: "X", origin: "file", files: [{ fileName: "evil.otf", data: "AQID" }] },
    ]);
    expect(backup.settings).toEqual({ "typediff:theme": "light" });
  });

  test("merge keeps a family already starred on another source, one star per family", () => {
    const plan = planImport(roundTrip(false), "merge", false, context(["google:inter", "google:lora"]));
    expect(plan.favorites).toEqual([
      "google:inter",
      "google:lora",
      "local:file:brand-abc",
      "local:sys:arial-1",
    ]);
    expect(plan.keptFavorites).toBe(1);
    expect(plan.addedFavorites).toBe(2);
    expect(plan.settings).toBeNull();
  });

  test("replace takes the backup's favourites and settings", () => {
    const mode: ImportMode = "replace";
    const plan = planImport(roundTrip(false), mode, true, context(["google:lora"]));
    expect(plan.favorites).toEqual(["openfoundry:inter", "local:file:brand-abc", "local:sys:arial-1"]);
    expect(plan.settings).toEqual({ "typediff:theme": "dark" });
    expect(plan.favoriteNames["openfoundry:inter"]).toBe("Inter");
  });

  test("installed fonts come back by name; uploads need their files or a re-upload", () => {
    const namesOnly = planImport(roundTrip(false), "merge", false, context([]));
    expect(namesOnly.installed).toEqual([
      { fontId: "local:sys:arial-1", familyName: "Arial", postscriptNames: ["ArialMT"] },
    ]);
    expect(namesOnly.needsUpload).toEqual(["Brand Sans"]);
    expect(namesOnly.files).toEqual([]);

    const withFiles = planImport(roundTrip(true), "merge", false, context([]));
    expect(withFiles.needsUpload).toEqual([]);
    expect(withFiles.files.length).toBe(1);
    expect(Array.from(new Uint8Array(withFiles.files[0].data))).toEqual([1, 2, 3]);
    expect(withFiles.files[0].key).toBe("local:file:brand-abc|Brand-Regular.otf|3");
  });

  test("a local font already in this browser is left alone", () => {
    const plan = planImport(roundTrip(true), "merge", false, {
      ...context([]),
      localIds: new Set(["local:file:brand-abc", "local:sys:arial-1"]),
    });
    expect(plan.installed).toEqual([]);
    expect(plan.files).toEqual([]);
    expect(plan.needsUpload).toEqual([]);
  });
});
