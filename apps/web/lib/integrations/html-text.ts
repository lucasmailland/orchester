/**
 * Plain text out of HTML written by someone else (Odoo notes and messages, pages
 * a knowledge base fetches). A model reads text, and markup is both noise and a
 * way to smuggle instructions in. These are readers, not sanitisers for rendering.
 *
 * The markup is walked once, left to right, and every character is looked at a
 * bounded number of times. Do not go back to chained regular expressions
 * (`/<script[\s\S]*?<\/script>/`, `/<[^>]*>/`): on input with many `<` and no
 * closing `>` or `</script`, each one rescans the rest of the input: the cost
 * grows with the square of the size (2 to 11 s on 80 KB, 5 to 37 s on 160 KB)
 * and it blocks the event loop.
 */

// Unlike a plain `</script>` match, these accept the end tags a browser accepts:
// any case, then whitespace, `/` or `>` (`</script >`, `</script foo="bar">`).
const SCRIPT_END = /<\/script(?=[\s/>])/gi;
const STYLE_END = /<\/style(?=[\s/>])/gi;

const BLOCK_TAGS = new Set(["p", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6"]);

/**
 * Drops script and style blocks (and the rest of the document when one is never
 * closed, as a browser would treat it) and comments. Every other tag goes through
 * `tag`, which returns what to leave in its place. A `<` that does not start a
 * tag, like a comparison in `a < b`, stays as text, and so does a `>` outside a
 * tag. A tag that is never closed ends the text.
 */
function stripTags(html: string, tag: (name: string, closing: boolean) => string): string {
  const out: string[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      out.push(html.slice(i));
      break;
    }
    out.push(html.slice(i, lt));

    if (html.startsWith("<!--", lt)) {
      out.push(tag("!--", false));
      const end = html.indexOf("-->", lt + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }

    // A tag starts with a letter, `/`, `!` or `?`; anything else is text.
    const c = html.charCodeAt(lt + 1);
    const startsTag =
      (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 47 || c === 33 || c === 63;
    if (!startsTag) {
      out.push("<");
      i = lt + 1;
      continue;
    }

    const gt = html.indexOf(">", lt + 1);
    if (gt === -1) break;
    const closing = c === 47;
    const name = /^\/?([a-z][a-z0-9-]*)/i.exec(html.slice(lt + 1, gt))?.[1]?.toLowerCase() ?? "";

    if (!closing && (name === "script" || name === "style")) {
      const endTag = name === "script" ? SCRIPT_END : STYLE_END;
      endTag.lastIndex = gt + 1;
      const found = endTag.exec(html);
      out.push(" ");
      if (!found) break;
      const close = html.indexOf(">", found.index);
      if (close === -1) break;
      i = close + 1;
      continue;
    }

    out.push(tag(name, closing));
    i = gt + 1;
  }
  return out.join("");
}

/**
 * Odoo stores notes and descriptions as HTML. Tags are dropped, line breaks and
 * the end of a block become newlines, and the result is capped.
 */
export function htmlToText(html: unknown, maxLength = 1500): string {
  if (typeof html !== "string" || !html) return "";
  const stripped = stripTags(html, (name, closing) =>
    name === "br" || (closing && BLOCK_TAGS.has(name)) ? "\n" : ""
  );
  const text = stripped
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    // Decoded text must not open a tag again (`&lt;script&gt;` → `‹script>`);
    // a lone `<` used as a comparison stays as it is.
    .replace(/<(?=[a-z!/?])/gi, "‹")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}… [truncated]` : text;
}

/**
 * A page for the knowledge base: every tag becomes a space, so the words of
 * adjacent cells or links stay apart, and whitespace is collapsed. Entities are
 * left as they are and the length is not capped (the caller bounds the download).
 */
export function htmlToPlainText(html: string): string {
  return stripTags(html, () => " ")
    .replace(/\s+/g, " ")
    .trim();
}
