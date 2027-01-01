import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENT_FIELDS, INTENT_FIELDS, REJECT_REASONS } from "../src/core/schema";
import { KIND_CODES } from "../src/core/tiles";

// docs/events.md is the schema people read. These tests read its tables and
// compare them with src/core/schema.ts, so the doc cannot drift from the code.
// (tests/soak.test.ts checks the other side: that emitted events have exactly
// the fields in schema.ts.)

const doc = readFileSync(resolve(__dirname, "../docs/events.md"), "utf8");

/** The text of a "## Heading" section, up to the next "## ". */
function section(title: string): string {
  const start = doc.indexOf("\n## " + title + "\n");
  if (start < 0) throw new Error("events.md has no section: " + title);
  const end = doc.indexOf("\n## ", start + 1);
  return doc.slice(start, end < 0 ? doc.length : end);
}

/** Cells of each table row in a block of markdown, skipping header and rule rows. */
function tableRows(block: string): string[][] {
  const rows: string[][] = [];
  for (const line of block.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.every((cell) => /^-+$/.test(cell))) continue;
    rows.push(cells);
  }
  return rows;
}

function ticked(cell: string): string[] {
  return [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
}

describe("docs/events.md matches the code", () => {
  it("lists every event, in the same order, with the same fields", () => {
    const events = section("Events");
    const parts = events.split("\n### ").slice(1);
    const documented = parts.map((part) => {
      const name = ticked(part.split("\n")[0])[0];
      const rows = tableRows(part).filter((cells) => cells[0] !== "Field");
      return { type: name, fields: rows.map((cells) => ticked(cells[0])[0]) };
    });
    expect(documented).toEqual(EVENT_FIELDS);
  });

  it("lists every intent, in the same order, with the same fields", () => {
    const rows = tableRows(section("Intents")).filter((cells) => cells[0] !== "Intent");
    const documented = rows.map((cells) => ({ type: ticked(cells[0])[0], fields: ticked(cells[1]) }));
    expect(documented).toEqual(INTENT_FIELDS);
  });

  it("names every rejection reason", () => {
    const events = section("Events");
    const rejected = events.slice(events.indexOf("### `intentRejected`"));
    const reasonRow = tableRows(rejected).find((cells) => cells[0] === "`reason`");
    expect(reasonRow).toBeDefined();
    const documented = ticked(reasonRow![2]).map((value) => value.replace(/"/g, ""));
    expect(documented.sort()).toEqual(REJECT_REASONS.slice().sort());
  });

  it("lists the tile kinds in table order", () => {
    const types = section("Shared types");
    const rows = tableRows(types.slice(types.indexOf("### Tile"), types.indexOf("### Meld"))).filter((cells) => cells[0] !== "Codes");
    const codes: string[] = [];
    for (const cells of rows) {
      const listed = ticked(cells[0]);
      if (cells[0].includes(" to ")) {
        const prefix = listed[0][0];
        for (let n = Number(listed[0][1]); n <= Number(listed[1][1]); n++) codes.push(prefix + n);
      } else {
        codes.push(...listed);
      }
    }
    expect(codes).toEqual(KIND_CODES);
  });

  it("would notice a difference (the parser itself works)", () => {
    const events = section("Events");
    expect(events.split("\n### ").length - 1).toBe(15);
    expect(tableRows("| Field | Type |\n| --- | --- |\n| `seat` | seat |")).toEqual([
      ["Field", "Type"],
      ["`seat`", "seat"],
    ]);
    expect(ticked("`seat`, `kongType`, `kind`")).toEqual(["seat", "kongType", "kind"]);
  });
});
