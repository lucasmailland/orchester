import { describe, expect, it } from "vitest";
import { htmlToPlainText, htmlToText } from "@/lib/integrations/html-text";

const TAG_START = /<[a-z!/?]/i;

describe("htmlToText", () => {
  it("keeps the text and drops tags", () => {
    expect(htmlToText("<p>Hello <b>world</b></p><p>bye</p>")).toBe("Hello world\nbye");
  });

  it("drops script and style blocks in any case and with a spaced closing tag", () => {
    expect(htmlToText("a<SCRIPT>alert(1)</SCRIPT >b<style>x{}</style>c")).toBe("a b c");
  });

  it("does not rebuild a tag from nested fragments", () => {
    const out = htmlToText("<scr<b>ipt>alert(1)</scr</b>ipt>");
    expect(out).not.toMatch(TAG_START);
  });

  it("does not turn encoded markup back into a tag", () => {
    const out = htmlToText("&lt;script&gt;alert(1)&lt;/script&gt; and &lt;img src=x&gt;");
    expect(out).not.toMatch(TAG_START);
    expect(out).toContain("alert(1)");
  });

  it("keeps comparisons and ampersands readable", () => {
    expect(htmlToText("<p>a &lt; b &amp;&amp; c &gt; d</p>")).toBe("a < b && c > d");
  });

  it("caps the length", () => {
    expect(htmlToText(`<p>${"x".repeat(50)}</p>`, 10)).toBe(`${"x".repeat(10)}… [truncated]`);
  });

  it("returns an empty string for anything that is not a string", () => {
    expect(htmlToText(null)).toBe("");
    expect(htmlToText(42)).toBe("");
  });

  it("drops script and style blocks whose closing tag has attributes or a line break", () => {
    expect(htmlToText('a<script>x</script foo="bar">b<style>y</style\n>c')).toBe("a b c");
  });

  it("drops comments, including a '>' inside them", () => {
    expect(htmlToText("a<!-- x > <script> -->b")).toBe("ab");
  });

  it("drops everything after an unclosed script", () => {
    expect(htmlToText("keep<script>drop <p>this</p>")).toBe("keep");
  });

  it("keeps a lone '<' and '>' used as comparisons", () => {
    expect(htmlToText("1 < 2 and 3 > 2")).toBe("1 < 2 and 3 > 2");
  });
});

describe("htmlToPlainText", () => {
  it("turns each tag into a space and collapses whitespace", () => {
    expect(
      htmlToPlainText("<h1>Title</h1><p>Hello <b>world</b></p><ul><li>a</li><li>b</li></ul>")
    ).toBe("Title Hello world a b");
  });

  it("keeps the words of adjacent cells apart", () => {
    expect(htmlToPlainText("<td>a</td><td>b</td>")).toBe("a b");
  });

  it("drops script, style and comments in any case and with any closing tag", () => {
    expect(
      htmlToPlainText(
        "<p>a</p><SCRIPT>x</SCRIPT ><script>y</script foo>c<style>p{}</style><!-- <b> -->d"
      )
    ).toBe("a c d");
  });

  it("does not rebuild a tag from nested fragments", () => {
    expect(htmlToPlainText("<scr<b>ipt>alert(1)</scr</b>ipt>")).not.toMatch(TAG_START);
  });

  it("keeps comparisons in the text", () => {
    expect(htmlToPlainText("if a < b then c > d")).toBe("if a < b then c > d");
  });
});
