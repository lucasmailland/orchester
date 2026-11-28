import { describe, expect, it } from "vitest";
import { htmlToPlainText, htmlToText } from "@/lib/integrations/html-text";

// Pages built to make a pattern rescan the rest of the input from every
// position. The regex-based versions took 2 to 11 seconds on 80 KB of these and
// 5 to 37 seconds on 160 KB (they run on pages and messages written by third
// parties), which blocks the Node event loop. A single pass stays in the
// milliseconds, so one second is a wide margin even on a slow CI runner.
const HOSTILE_PAGES: [string, string][] = [
  ["unclosed <script", "<script ".repeat(50_000)],
  ["< without >", "<".repeat(400_000)],
  ["<a without >", "<a ".repeat(100_000)],
  ["<!-- without -->", "<!--".repeat(100_000)],
];

describe.each([
  ["htmlToText", htmlToText],
  ["htmlToPlainText", htmlToPlainText],
])("%s on hostile pages", (_name, fn) => {
  it.each(HOSTILE_PAGES)("stays linear on %s", (_label, page) => {
    const start = performance.now();
    fn(page);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
