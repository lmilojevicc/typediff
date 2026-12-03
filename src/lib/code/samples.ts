/* Every snippet carries the characters that tell coding fonts apart: the confusables
   0O o 1lI| , all bracket pairs, the three quotes, and the usual ligature sequences
   (=> !== -> <= >= :: ||). Where a language lacks an operator it sits in a comment.
   The legibility lines below are added to each one, so they cannot drift apart. */

/** The three test lines programmingfonts.org puts in its samples, so a font can be
    judged against the same characters here and there. */
const LEGIBILITY_LINES = [
  "NUMERALS=1234567890",
  'SIMILAR="oO08 iIlL1 g9qCGQ 8%& <([{}])> .,;: ~-_="',
  'DIACRITICS_ETC="â é ù ï ø ç Ã Ē Æ œ"',
];

/* How each language writes a one-line comment: what goes before and after the text. */
const COMMENTS: Array<[ids: string, open: string, close?: string]> = [
  ["typescript javascript rust go c cpp java swift php pascal kotlin", "// "],
  ["python bash ruby yaml perl r", "# "],
  ["sql haskell lua", "-- "],
  ["clojure common-lisp", ";; "],
  ["html xml markdown", "<!-- ", " -->"],
  ["css", "/* ", " */"],
  ["text ascii", ""],
];

function legibilityFor(language: string): string[] {
  // JSON has no comments: the same three lines as properties.
  if (language === "json") {
    return LEGIBILITY_LINES.map((line) => {
      const at = line.indexOf("=");
      const value = line.slice(at + 1).replaceAll('"', "");
      return `  "${line.slice(0, at)}": "${value}",`;
    });
  }
  const [, open = "", close = ""] =
    COMMENTS.find(([ids]) => ids.split(" ").includes(language)) ?? [];
  return LEGIBILITY_LINES.map((line) => `${open}${line}${close}`);
}

/* After the first line, which may have to stay first (a shebang, <?php, <?xml, "{"). */
function withLegibility(language: string, code: string): string {
  const [first, ...rest] = code.split("\n");
  return [first, ...legibilityFor(language), ...rest].join("\n");
}

const SNIPPETS: Record<string, string> = {
  typescript: `// confusables: 0O o 1lI| {}[]() \`'"
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const parse = (raw: string): Result<number> => {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n) || n !== n) return { ok: false, error: \`bad "\${raw}"\` };
  return n >= 0 && n <= 0xff ? { ok: true, value: n } : { ok: false, error: 'range' };
};

const items = [1, 0, 10, 101].filter((x) => x !== 0 || x >= 1);
let IlI1 = items.length === 0O0 ? null : items[0] ?? -1;
for (const [i, v] of items.entries()) console.log(i, v, i => v);
// ligatures: => !== === -> <= >= :: || && ?? ?. ++ ...`,
  javascript: `// confusables: 0O o 1lI| {}[]() \`'"
export async function load(url, { retries = 3 } = {}) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url).catch(() => null);
    if (res?.ok && res.status !== 204) return res.json();
    if (i >= retries || !res) throw new Error(\`failed: \${url}\`);
  }
}

const lI1 = [0, 1, 10].map((n) => n * 2) || [];
const O0 = { o: 'o', O: "O", zero: 0 };
console.log(lI1.length === 3 ? O0 : null);
// ligatures: => !== === -> <= >= :: || && ?? ** /* */`,
  python: `# confusables: 0O o 1lI| {}[]() \`'"
from dataclasses import dataclass

@dataclass
class Point:
    x: float = 0.0
    y: float = 1.0

    def dist(self, other: "Point") -> float:
        return ((self.x - other.x) ** 2 + (self.y - other.y) ** 2) ** 0.5

lI1 = [p for p in range(10) if p >= 1 and p <= 9 or p != 0]
O0 = {"o": 'o', "O": 0O17, "l": [1, 0]}
print(f"{len(lI1)!r} -> {O0['O']}", end="\\n")
# ligatures: => != == -> <= >= :: || ** // :=`,
  rust: `// confusables: 0O o 1lI| {}[]() \`'"
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub struct Config<'a> { name: &'a str, level: u8 }

impl<'a> Config<'a> {
    pub fn parse(raw: &'a str) -> Option<Self> {
        let (name, lvl) = raw.split_once('=')?;
        let level = lvl.trim().parse::<u8>().ok()?;
        if level >= 1 && level <= 9 || level != 0 { Some(Self { name, level }) } else { None }
    }
}

fn main() {
    let mut lI1: HashMap<&str, i32> = HashMap::new();
    lI1.insert("O0", 0o10);
    match lI1.get("O0") { Some(v) => println!("{v:?}"), None => {} }
}
// ligatures: => != == -> <= >= :: || && ..= |>`,
  go: `// confusables: 0O o 1lI| {}[]() \`'"
package main

import (
	"errors"
	"fmt"
)

type Store map[string][]int

func (s Store) Get(key string) ([]int, error) {
	v, ok := s[key]
	if !ok || len(v) <= 0 {
		return nil, errors.New(\`missing "\` + key + \`"\`)
	}
	return v, nil
}

func main() {
	lI1 := Store{"O0": {0, 1, 10}}
	if v, err := lI1.Get("O0"); err == nil && len(v) >= 1 && v[0] != 1 {
		fmt.Println(v, 'o', 0o17)
	}
}
// ligatures: => != == -> <= >= :: || && := <-`,
  html: `<!-- confusables: 0O o 1lI| {}[]() \`'" -->
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>O0 lI1 | Typediff</title>
  </head>
  <body>
    <main id="app" data-count='0'>
      <button onclick="count = count !== 0 ? 0 : 1">Toggle</button>
      <p class="lI1">1 &lt;= 2 &amp;&amp; 3 &gt;= 0O</p>
    </main>
    <script>
      const total = [1, 0, 10].reduce((a, b) => a + b, 0);
    </script>
  </body>
</html>
<!-- ligatures: => != == -> <= >= :: || && /> -->`,
  css: `/* confusables: 0O o 1lI| {}[]() \`'" */
:root {
  --space-1: 0.25rem;
  --ink: oklch(0.21 0.01 260);
}

.card > .title::before {
  content: "\\2192  O0 lI1";
  font: 500 1rem/1.5 "Fira Code", ui-monospace, monospace;
  font-variant-ligatures: contextual;
}

@media (width >= 40em) and (width <= 80em) {
  .grid { grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); }
}
/* ligatures: => != -> <= >= :: || */`,
  json: `{
  "name": "typediff",
  "version": "1.0.0",
  "confusables": "0O o 1lI| {}[]() \`'\\"",
  "ligatures": ["=>", "!==", "->", "<=", ">=", "::", "||"],
  "flags": { "O0": 0, "lI1": 1, "nested": [10, 01.0, -1e10] },
  "enabled": true,
  "owner": null
}`,
  bash: `#!/usr/bin/env bash
# confusables: 0O o 1lI| {}[]() \`'"
set -euo pipefail

readonly O0="\${1:-out}"
lI1=$(find . -name '*.ttf' | wc -l)

if [[ "$lI1" -ge 1 && "$lI1" -le 10 ]] || [ -z "$O0" ]; then
  echo "found \${lI1} fonts -> $O0" >&2
fi

for f in ./fonts/*.{ttf,otf}; do
  [[ -f "$f" ]] && cp -- "$f" "$O0/" || echo "skip $f"
done
# ligatures: => != == -> <= >= :: || && |> >>`,
  c: `// confusables: 0O o 1lI| {}[]() \`'"
#include <stdio.h>
#include <stdlib.h>

typedef struct { int x, y; } Point;

static int clamp(int v, int lo, int hi) {
    return v <= lo ? lo : v >= hi ? hi : v;
}

int main(void) {
    Point lI1[] = {{0, 1}, {10, 0}};
    Point *p = &lI1[0];
    if (p->x != 0 || p->y == 1) {
        printf("O0 %d '%c' \\"%s\\"\\n", clamp(p->x, 0, 0x10), 'o', "ok");
    }
    return EXIT_SUCCESS;
}
// ligatures: => != == -> <= >= :: || && ++ <<`,
  cpp: `// confusables: 0O o 1lI| {}[]() \`'"
#include <algorithm>
#include <vector>

namespace td {
template <typename T>
auto clamp_all(std::vector<T>& v, T lo, T hi) -> std::size_t {
  std::ranges::for_each(v, [&](T& x) { x = std::clamp(x, lo, hi); });
  return std::count_if(v.begin(), v.end(), [](T x) { return x != T{}; });
}
}  // namespace td

int main() {
  std::vector<int> lI1{0, 1, 10, 0O0};
  auto n = td::clamp_all(lI1, 1, 9);
  return n >= 1 && n <= 4 || lI1.empty() ? 0 : 1;
}
// ligatures: => != == -> <= >= :: || && <=> <<`,
  java: `// confusables: 0O o 1lI| {}[]() \`'"
package dev.typediff;

import java.util.List;
import java.util.Optional;

public final class Fonts {
    record Face(String name, int weight) {}

    static Optional<Face> pick(List<Face> faces, int target) {
        return faces.stream()
            .filter(f -> f.weight() >= 100 && f.weight() <= 900)
            .filter(f -> !f.name().isEmpty() || f.weight() != 0)
            .min((a, b) -> Math.abs(a.weight() - target) - Math.abs(b.weight() - target));
    }

    public static void main(String[] args) {
        var lI1 = List.of(new Face("O0", 400), new Face("o", 700));
        System.out.println(pick(lI1, 500).map(Face::name).orElse("none") + 'l');
    }
}
// ligatures: => != == -> <= >= :: || &&`,
  swift: `// confusables: 0O o 1lI| {}[]() \`'"
import Foundation

struct Glyph: Hashable {
    let name: String
    var advance: Double = 0.0
}

enum Lookup { case hit(Glyph), miss }

func find(_ glyphs: [Glyph], _ name: String) -> Lookup {
    guard let g = glyphs.first(where: { $0.name == name }) else { return .miss }
    return g.advance >= 1 && g.advance <= 100 || g.name != "" ? .hit(g) : .miss
}

let lI1 = [Glyph(name: "O0"), Glyph(name: "o", advance: 10)]
if case .hit(let g) = find(lI1, "o") { print("\\(g.name) -> \\(g.advance)") }
// ligatures: => != == -> <= >= :: || && ...  ..<`,
  ruby: `# confusables: 0O o 1lI| {}[]() \`'"
require "json"

module Typediff
  class Catalog
    attr_reader :fonts

    def initialize(path = "fonts.json")
      @fonts = JSON.parse(File.read(path), symbolize_names: true)
    end

    def monospaced = fonts.select { |f| f[:mono] != false }

    def by_weight(lo: 100, hi: 900)
      fonts.filter_map { |f| f[:name] if f[:weight] >= lo && f[:weight] <= hi || f[:var] }
    end
  end
end

lI1 = Typediff::Catalog.new rescue nil
puts lI1&.monospaced&.size || 'O0'
# ligatures: => != == -> <= >= :: || && <=> =~`,
  sql: `-- confusables: 0O o 1lI| {}[]() \`'"
WITH ranked AS (
  SELECT f.id, f.family, f.weight,
         ROW_NUMBER() OVER (PARTITION BY f.family ORDER BY f.weight) AS rn
  FROM fonts AS f
  WHERE f.weight >= 100 AND f.weight <= 900
    AND f.license <> 'proprietary'
    AND (f.source = "bunny" OR f.source != 'local')
)
SELECT family, COUNT(*) AS styles, MAX(weight) AS heaviest
FROM ranked
WHERE rn <= 10 AND family LIKE 'O0%' OR family::text ~ 'lI1'
GROUP BY family
HAVING COUNT(*) > 0
ORDER BY styles DESC;
-- ligatures: => != == -> <= >= :: || <>`,
  yaml: `# confusables: 0O o 1lI| {}[]() \`'"
name: build
on:
  push: { branches: [main] }
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [20, 22]
    steps:
      - uses: actions/checkout@v4
      - run: bun install && bun test
        env:
          O0: "0"
          lI1: '1'
          FLAGS: "=> !== -> <= >= :: ||"`,
  markdown: `# Coding fonts

Confusables: \`0O o 1lI|\`, brackets {}[]() and quotes \`'".

| Font       | Ligatures | Zero |
| ---------- | --------- | ---- |
| Fira Code  | yes       | 0    |
| Iosevka    | yes       | O0   |

- [x] Check \`=>\` and \`!==\`
- [ ] Compare \`->\`, \`<=\`, \`>=\`, \`::\`, \`||\`

\`\`\`ts
const lI1 = (x: number) => x !== 0;
\`\`\`

> **Note:** _italic_ and **bold** are part of the test.`,
  php: `<?php
// confusables: 0O o 1lI| {}[]() \`'"
declare(strict_types=1);

final class Catalog
{
    private array $fonts = ["O0" => 0o10, 'lI1' => 1];

    public function pick(string $name, ?int $min = null): ?int
    {
        $found = $this->fonts[$name] ?? null;
        return $found !== null && $found >= ($min ?: 0) ? $found : null;
    }
}

$heavy = array_filter([100, 900], fn($w) => $w <=> 400);
echo (new Catalog())?->pick('lI1') . "\\n";
// ligatures: => != !== === -> <= >= :: || && ?? ?-> <=> .=`,
  haskell: `-- confusables: 0O o 1lI| {}[]() \`'"
{-# LANGUAGE ScopedTypeVariables #-}
module Fonts (Face (..), pick) where

import Data.List (sortOn)
import qualified Data.Map as M

data Face = Face { name :: String, weight :: Int } deriving (Show, Eq)

pick :: Int -> [Face] -> Maybe Face
pick target faces =
  case sortOn (\\f -> abs (weight f - target)) (filter ok faces) of
    (f : _) -> Just f
    []      -> Nothing
  where ok f = weight f >= 100 && weight f <= 900 || name f /= ""

main :: IO ()
main = do
  let lI1 = M.fromList [("O0", 'o'), ("l", '1')]
  mapM_ print . M.toList $ lI1
  print =<< pure (pick 400 [Face "O0" 0o17] >>= Just . name)
-- ligatures: => != == -> <- <= >= :: || && >>= =<< <$> <> ++ /=`,
  clojure: `;; confusables: 0O o 1lI| {}[]() \`'"
(ns typediff.fonts
  (:require [clojure.string :as str]))

(defrecord Face [name weight])

(defn usable? [{:keys [name weight]}]
  (and (<= 100 weight 900) (not (str/blank? name))))

(defn pick [target faces]
  (->> faces
       (filter usable?)
       (sort-by #(Math/abs (- (:weight %) target)))
       first))

(def lI1 [(->Face "O0" 400) (->Face "o" 0x2bc)])
(some-> (pick 500 lI1) :name (str \\l) println)
;; ligatures: => != == -> ->> <= >= :: || && not= #_ #{}`,
  "common-lisp": `;; confusables: 0O o 1lI| {}[]() \`'"
(defpackage :typediff
  (:use :cl))
(in-package :typediff)

(defstruct face (name "" :type string) (weight 400 :type fixnum))

(defun pick (target faces)
  "Return the face whose weight is closest to TARGET."
  (first (sort (remove-if-not (lambda (f) (<= 100 (face-weight f) 900))
                              (copy-list faces))
               #'< :key (lambda (f) (abs (- (face-weight f) target))))))

(defparameter *lI1* (list (make-face :name "O0") (make-face :name "o" :weight #x2BC)))

(let ((found (pick 500 *lI1*)))
  (when (and found (/= (face-weight found) 0))
    (format t "~A -> ~D~%" (face-name found) (face-weight found))))
;; ligatures: => != == -> <= >= /= :: || && #' #| |#`,
  pascal: `// confusables: 0O o 1lI| {}[]() \`'"
program Typediff;
{$mode objfpc}

type
  TFace = record
    Name: string;
    Weight: Integer;
  end;

var
  lI1: array[0..1] of TFace;
  i: Integer;

function Usable(const F: TFace): Boolean;
begin
  Result := (F.Weight >= 100) and (F.Weight <= 900) and (F.Name <> '');
end;

begin
  lI1[0].Name := 'O0';  lI1[0].Weight := 400;
  lI1[1].Name := 'o';   lI1[1].Weight := $2BC;
  for i := Low(lI1) to High(lI1) do
    if Usable(lI1[i]) then WriteLn(lI1[i].Name, ' -> ', lI1[i].Weight);
end.
// ligatures: := <> <= >= => != == -> :: || && .. (* *)`,
  perl: `#!/usr/bin/env perl
# confusables: 0O o 1lI| {}[]() \`'"
use strict;
use warnings;

my %faces = (O0 => 400, lI1 => 0o17, 'o' => 0x2BC);

sub usable {
    my ($weight) = @_;
    return $weight >= 100 && $weight <= 900 || $weight != 0;
}

for my $name (sort { $faces{$a} <=> $faces{$b} } keys %faces) {
    next unless usable($faces{$name});
    (my $slug = lc $name) =~ s/[^a-z0-9]+/-/g;
    printf "%-4s -> %d %s\\n", $name, $faces{$name}, $slug;
}
my $first = $faces{O0} // "none";
print "$first\\n" if $first !~ /^\\s*$/;
# ligatures: => != == -> <= >= :: || && =~ !~ <=> //= ++`,
  r: `# confusables: 0O o 1lI| {}[]() \`'"
library(stats)

faces <- data.frame(
  name   = c("O0", "lI1", 'o'),
  weight = c(400L, 700L, 100L),
  stringsAsFactors = FALSE
)

pick <- function(df, target = 400) {
  ok <- df$weight >= 100 & df$weight <= 900 && TRUE
  df <- df[ok, , drop = FALSE]
  df$name[which.min(abs(df$weight - target))]
}

faces |> subset(weight != 700) |> pick(target = 500) -> lI1
if (!is.null(lI1) || length(lI1) == 0) print(lI1)
model <- lm(weight ~ nchar(name), data = faces)
# ligatures: => != == -> <- <<- <= >= :: ::: || && |> %>% ~`,
  xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- confusables: 0O o 1lI| {}[]() \`'" -->
<catalog xmlns:td="urn:typediff" version="1.0">
  <family id="O0" td:mono="true">
    <name>lI1 Mono</name>
    <face weight="400" style='normal'/>
    <face weight="700" style='italic'/>
    <sample xml:space="preserve">0O 1lI| {[()]}</sample>
    <note><![CDATA[if (a <= b && b >= c || a != c) => ok]]></note>
  </family>
  <family id="o">
    <name>Plain &amp; &lt;Simple&gt;</name>
    <face weight="100"/>
  </family>
  <!-- ligatures: => != == -> <= >= :: || && </> /> -->
</catalog>`,
  kotlin: `// confusables: 0O o 1lI| {}[]() \`'"
package dev.typediff

data class Face(val name: String, val weight: Int = 400)

sealed interface Lookup {
    data class Hit(val face: Face) : Lookup
    object Miss : Lookup
}

fun List<Face>.pick(target: Int): Lookup =
    filter { it.weight in 100..900 && it.name.isNotEmpty() }
        .minByOrNull { kotlin.math.abs(it.weight - target) }
        ?.let(Lookup::Hit) ?: Lookup.Miss

fun main() {
    val lI1 = listOf(Face("O0"), Face("o", 0x2BC))
    when (val hit = lI1.pick(500)) {
        is Lookup.Hit -> println("\${hit.face.name} -> \${hit.face.weight}" + 'l')
        Lookup.Miss -> if (lI1.size != 0 || lI1 === null) println("none")
    }
}
// ligatures: => != !== == === -> <= >= :: || && ?: ?. !! ..<`,
  lua: `-- confusables: 0O o 1lI| {}[]() \`'"
local M = {}

local faces = {
  { name = "O0", weight = 400 },
  { name = 'o', weight = 0x2BC },
  { name = [[lI1]], weight = 100 },
}

function M.pick(target)
  local best, gap = nil, math.huge
  for _, face in ipairs(faces) do
    local d = math.abs(face.weight - target)
    if d < gap and face.weight >= 100 and face.weight <= 900 then
      best, gap = face, d
    end
  end
  return best
end

local found = M.pick(500)
if found ~= nil or #faces == 0 then print(found.name .. " -> " .. found.weight) end
return M
-- ligatures: ~= => != == -> <= >= :: || && .. ... // << >>`,
  text: `Prose: the same letters in running text, without highlighting.

The quick brown fox jumps over the lazy dog, then naps by 10:15.
Pack my box with five dozen liquor jugs; how vexingly quick daft
zebras jump! Sphinx of black quartz, judge my vow.

A good coding face keeps 0 apart from O, 1 apart from l and I, and
rn apart from m. Brackets (round), [square], {curly} and <angle>
should be hard to mistake; so should . , ; : and ' " \` marks.
Illicit minimum: llama, lilt, burn, bum, modern, modem, cl, d, vv, w.

UPPERCASE ABCDEFGHIJKLMNOPQRSTUVWXYZ
lowercase abcdefghijklmnopqrstuvwxyz
ligatures: fi fl ffi => != == -> <- <= >= :: || && ... ++ --`,
  ascii: [
    "ASCII art: alignment, line drawing and block characters.",
    "",
    "  _                        _  _   __   __ ",
    " | |_  _   _  _ __    ___ | |(_) / _| / _|",
    " | __|| | | || '_ \\  / _ \\/ _` || || |_ | |_ ",
    " | |_ | |_| || |_) ||  __/ (_| || ||  _||  _|",
    "  \\__| \\__, || .__/  \\___|\\__,_||_||_|  |_|  ",
    "       |___/ |_|                            ",
    "",
    "  +---------+      .-----------.      /\\_/\\ ",
    "  |  0O 1lI |----->| {[(<|>)]} |     ( o.o )",
    "  +---------+      '-----------'      > ^ < ",
    "",
    "  ┌────────┬────────┐  ╔══════════╗  ░░▒▒▓▓██",
    "  │ weight │  width │  ║ box test ║  ▁▂▃▄▅▆▇█",
    "  ├────────┼────────┤  ╚══════════╝  ▖▗▘▝▞▟▚▙",
    "  │    400 │    600 │  ← ↑ → ↓ ↔ ⇒   •◦○●◆◇",
    "  └────────┴────────┘",
    "",
    "ligatures: => != === -> <= >= :: || && |> <| <!-- --> ~> ##",
  ].join("\n"),
};

export const DEFAULT_SNIPPETS: Record<string, string> = Object.fromEntries(
  Object.entries(SNIPPETS).map(([id, code]) => [id, withLegibility(id, code)]),
);

/** Nerd Fonts codepoints (v3 table) shown in each pane's glyph strip. */
export const NERD_GLYPH_STRIP: Array<{ char: string; code: string; name: string }> = [
  { char: "", code: "E0B0", name: "powerline arrow" },
  { char: "", code: "E0A0", name: "branch" },
  { char: "", code: "F07B", name: "folder" },
  { char: "", code: "E718", name: "nodejs" },
  { char: "", code: "E606", name: "python" },
  { char: "", code: "E7A8", name: "rust" },
  { char: "", code: "E628", name: "typescript" },
  { char: "", code: "F48A", name: "markdown" },
];

export interface PromptSegment {
  text: string;
  /** Index into the theme's ANSI palette for the segment background. */
  tone: "blue" | "green" | "magenta";
}

export const PROMPT_SEGMENTS: PromptSegment[] = [
  { text: "  ~/typediff ", tone: "blue" },
  { text: "  main ", tone: "green" },
  { text: "  v22 ", tone: "magenta" },
];

export const POWERLINE_ARROW = "";

export const FILE_TREE: string[] = [
  " typediff",
  "├──  src",
  "│   ├──  main.ts",
  "│   ├──  tools.py",
  "│   └──  lib.rs",
  "├──  package.json",
  "└──  README.md",
];
