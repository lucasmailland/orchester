// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// S3 escapes &, <, >, " and ' in the keys it lists. deleteByPrefix has to hand
// back exactly the keys that exist, so the order of the unescape matters:
// "&amp;lt;" is the literal text "&lt;", not "<".
const listXml = (keys: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><IsTruncated>false</IsTruncated>${keys
    .map((k) => `<Contents><Key>${k}</Key></Contents>`)
    .join("")}</ListBucketResult>`;

const ENV = [
  "STORAGE_DRIVER",
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_ACCESS_KEY",
  "S3_SECRET_KEY",
  "S3_FORCE_PATH_STYLE",
] as const;

describe("S3 storage deleteByPrefix key round-trip", () => {
  let deleteBodies: string[];

  function stubS3(listedKeys: string[]) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: { method?: string; body?: unknown }) => {
        if (init?.method === "POST") {
          deleteBodies.push(Buffer.from(init.body as Buffer).toString("utf8"));
          return new Response("", { status: 200 });
        }
        return new Response(listXml(listedKeys), { status: 200 });
      })
    );
  }

  async function deleteByPrefix(prefix: string): Promise<number> {
    const { getStorage } = await import("@/lib/storage");
    return getStorage().deleteByPrefix(prefix);
  }

  beforeEach(() => {
    vi.resetModules();
    process.env["STORAGE_DRIVER"] = "s3";
    process.env["S3_ENDPOINT"] = "http://s3.example.test";
    process.env["S3_BUCKET"] = "bucket";
    process.env["S3_ACCESS_KEY"] = "test-access-key";
    process.env["S3_SECRET_KEY"] = "test-secret-key";
    process.env["S3_FORCE_PATH_STYLE"] = "true";
    deleteBodies = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const k of ENV) delete process.env[k];
  });

  it("deletes a key that contains the literal text &lt; and not the key '<'", async () => {
    // The stored key is "ws/p/a&lt;b.txt"; S3 lists it as "ws/p/a&amp;lt;b.txt".
    stubS3(["ws/p/a&amp;lt;b.txt"]);

    await deleteByPrefix("ws/p/");

    // The delete request escapes the key once more, so it must carry "&amp;lt;".
    expect(deleteBodies).toHaveLength(1);
    expect(deleteBodies[0]).toContain("<Key>ws/p/a&amp;lt;b.txt</Key>");
    expect(deleteBodies[0]).not.toContain("<Key>ws/p/a&lt;b.txt</Key>");
  });

  it("decodes each entity once", async () => {
    // The stored key is `ws/p/x&y<z>"q'.txt`.
    stubS3(["ws/p/x&amp;y&lt;z&gt;&quot;q&apos;.txt"]);

    const deleted = await deleteByPrefix("ws/p/");

    expect(deleted).toBe(1);
    expect(deleteBodies[0]).toContain(`<Key>ws/p/x&amp;y&lt;z&gt;"q'.txt</Key>`);
  });
});
