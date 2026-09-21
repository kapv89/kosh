#!/usr/bin/env node
// pratyaya-check.mjs — a zero-dependency approximation of Pratyaya 2.x's reading rules,
// for use by agents and CI that cannot run the VS Code extension.
//
// The extension (github.com/kapv89/pratyaya, src/concepts.ts) is the authority.
// If this script and the extension ever disagree, the extension is right and this
// script has a bug.
//
// Usage:
//   node tools/pratyaya-check.mjs spec/ui            # lint: exit 1 on errors
//   node tools/pratyaya-check.mjs spec/ui --dump     # print the concept tree as JSON
//   node tools/pratyaya-check.mjs spec/ui --list     # print every concept path, one per line
//   node tools/pratyaya-check.mjs spec/ui --todos    # print every `$.agent.*` marker with file:line
//   node tools/pratyaya-check.mjs spec/ui --strict   # undefined concepts become errors

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const targets = args.filter((a) => !a.startsWith("--"));
if (targets.length === 0) {
  console.error("usage: pratyaya-check.mjs <dir-or-file>... [--dump|--list|--todos] [--strict]");
  process.exit(2);
}

// ---------- file discovery (merged in path order, as the extension does) ----------
function walk(p, out) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const name of readdirSync(p).sort()) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      walk(join(p, name), out);
    }
  } else if (p.endsWith(".md")) out.push(p);
  return out;
}
const files = targets.flatMap((t) => walk(t, [])).sort();

// ---------- reading rules ----------
const NAME = "[A-Za-z0-9_-]+";
const REF_RE = new RegExp("(?<!`)`\\$((?:\\." + NAME + ")+)`(?!`)", "g");
const DEF_HEADING_RE = new RegExp("^#### `\\$((?:\\." + NAME + ")+)`$");
const NEAR_DEF_HEADING_RE = new RegExp("^\\s*#{1,6}\\s+.*`\\$(?:\\." + NAME + ")+`");
const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})/;
const ENDS_DEFINITION_RE = /^(---|#{1,4}(?!#))/;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const BARE_REF_RE = new RegExp("\\$(?:\\." + NAME + ")+|\\$->[a-z]+", "g");

const root = {}; // path string -> { path, segs, first: {file,line}, defs: [{file,line,text}] }
const order = []; // concept paths in first-seen order
const problems = []; // { level: "error"|"warn"|"info", file, line, msg }

function touch(segs, file, line) {
  for (let i = 1; i <= segs.length; i++) {
    const key = segs.slice(0, i).join(".");
    if (!root[key]) {
      root[key] = { path: key, segs: segs.slice(0, i), first: { file, line }, defs: [] };
      order.push(key);
    }
  }
  return root[segs.join(".")];
}

for (const file of files) {
  const rel = relative(process.cwd(), file);
  const lines = readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n");
  let fence = null; // { ch, len }
  let openDef = null; // { node, line, body: [] }

  const closeDef = () => {
    if (!openDef) return;
    const body = openDef.body.slice();
    if (body.length && body[0].trim() === "") body.shift();
    if (body.length && body[body.length - 1].trim() === "") body.pop();
    openDef.node.defs.push({ file: rel, line: openDef.line, text: body.length ? body.join("\n") + "\n" : "" });
    openDef = null;
  };

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.replace(/\s+$/, "");

    // fences
    const fm = line.match(FENCE_OPEN_RE);
    if (fence) {
      if (fm && fm[1][0] === fence.ch && fm[1].length >= fence.len && line.trim() === fm[1]) fence = null;
    } else if (fm) {
      fence = { ch: fm[1][0], len: fm[1].length };
    }
    const inFence = fence !== null;
    const isFenceLine = !!fm;

    // definition boundaries (markdown lines only)
    if (!inFence && !isFenceLine) {
      const dm = line.match(DEF_HEADING_RE);
      if (dm) {
        closeDef();
        const segs = dm[1].slice(1).split(".");
        openDef = { node: touch(segs, rel, lineNo), line: lineNo, body: [] };
        return; // heading line itself is a reference, already touched
      }
      if (openDef && ENDS_DEFINITION_RE.test(line)) closeDef();
      else if (NEAR_DEF_HEADING_RE.test(line) && /^\s*#{1,6}\s/.test(line)) {
        const hashes = line.trim().match(/^#+/)[0].length;
        const exact = /^#{1,6} `\$[^`]+`$/.test(line);
        if (hashes === 4 && !exact)
          problems.push({ level: "warn", file: rel, line: lineNo, msg: "looks like a definition heading but has extra text or indentation; it will NOT start a definition" });
      }
    }
    if (openDef) openDef.body.push(raw);

    // references (every occurrence counts, fenced code included)
    for (const m of line.matchAll(REF_RE)) touch(m[1].slice(1).split("."), rel, lineNo);

    // malformed candidates, prose only
    if (!inFence && !isFenceLine) {
      for (const span of line.match(INLINE_CODE_RE) ?? []) {
        if (span.includes("$.") && !new RegExp("^`\\$(?:\\." + NAME + ")+`$").test(span))
          problems.push({ level: "error", file: rel, line: lineNo, msg: `code span ${span} mentions a path but is not a reference (the span must be exactly \`$.a.b\`)` });
      }
      const stripped = line.replace(INLINE_CODE_RE, "");
      for (const m of stripped.matchAll(BARE_REF_RE))
        problems.push({ level: "error", file: rel, line: lineNo, msg: `bare ${m[0]} outside backticks is ignored by Pratyaya 2.x` });
    }
  });
  if (fence) problems.push({ level: "warn", file: rel, line: lines.length, msg: "unclosed code fence runs to end of file" });
  closeDef();
}

// ---------- analysis ----------
const nodes = order.map((k) => root[k]);
for (const n of nodes) {
  if (n.defs.length > 1)
    problems.push({ level: "warn", file: n.defs.at(-1).file, line: n.defs.at(-1).line, msg: `\`$.${n.path}\` is defined ${n.defs.length} times; the last one wins (${n.defs.map((d) => d.file + ":" + d.line).join(", ")})` });
  if (n.defs.length === 0 && n.segs[0] !== "agent")
    problems.push({ level: flags.has("--strict") ? "error" : "info", file: n.first.file, line: n.first.line, msg: `\`$.${n.path}\` is referenced but never defined` });
  if (n.defs.some((d) => d.text.trim() === ""))
    problems.push({ level: "warn", file: n.defs[0].file, line: n.defs[0].line, msg: `\`$.${n.path}\` has an empty definition` });
}
// near-duplicate siblings: case, '-' and '_' differences make separate concepts silently
const bySibling = new Map();
for (const n of nodes) {
  const parent = n.segs.slice(0, -1).join(".");
  const norm = parent + "|" + n.segs.at(-1).toLowerCase().replace(/[-_]/g, "");
  if (!bySibling.has(norm)) bySibling.set(norm, []);
  bySibling.get(norm).push(n);
}
for (const group of bySibling.values())
  if (group.length > 1)
    problems.push({ level: "error", file: group[1].first.file, line: group[1].first.line, msg: `near-duplicate concepts: ${group.map((g) => "`$." + g.path + "`").join(" vs ")}` });

// ---------- output ----------
function toTree() {
  const tree = {};
  for (const n of nodes) {
    let cur = tree;
    for (const s of n.segs) cur = cur[s] ??= { "($)": s };
    if (n.defs.length) {
      const { "($)": name, ...children } = cur;
      for (const k of Object.keys(cur)) delete cur[k];
      Object.assign(cur, { "($)": name, "($->def)": n.defs.at(-1).text }, children);
    }
  }
  return tree;
}

if (flags.has("--dump")) {
  console.log(JSON.stringify(toTree(), null, 2));
} else if (flags.has("--list")) {
  for (const n of nodes) console.log(`$.${n.path}${n.defs.length ? "" : "   (undefined)"}`);
} else if (flags.has("--todos")) {
  for (const n of nodes) if (n.segs[0] === "agent" && n.segs.length > 2) console.log(`${n.first.file}:${n.first.line}  $.${n.path}`);
} else {
  const rank = { error: 0, warn: 1, info: 2 };
  problems.sort((a, b) => rank[a.level] - rank[b.level] || a.file.localeCompare(b.file) || a.line - b.line);
  for (const p of problems) console.log(`${p.level.toUpperCase().padEnd(5)} ${p.file}:${p.line}  ${p.msg}`);
  const count = (l) => problems.filter((p) => p.level === l).length;
  console.log(`\n${files.length} files, ${nodes.length} concepts, ${nodes.filter((n) => n.defs.length).length} defined — ${count("error")} errors, ${count("warn")} warnings, ${count("info")} undefined`);
  process.exit(count("error") ? 1 : 0);
}
