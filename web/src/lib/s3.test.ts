import { describe, expect, it } from "vitest";
import { fetchJson, fetchRange, httpsUrl, s3Location } from "./s3";
import { fakeFetch } from "./fixtures/fake-fetch";

describe("httpsUrl", () => {
  it("turns an s3 URI into a public us-west-2 URL", () =>
    expect(httpsUrl("s3://aind-open-data/a_b/c.json")).toBe(
      "https://aind-open-data.s3.us-west-2.amazonaws.com/a_b/c.json",
    ));
  it("passes https URLs through", () => expect(httpsUrl("https://x/y")).toBe("https://x/y"));
});

describe("s3Location", () => {
  it("splits a public folder URL into bucket and prefix", () =>
    expect(s3Location("https://aind-open-data.s3.us-west-2.amazonaws.com/a_b/c/")).toEqual({ bucket: "aind-open-data", prefix: "a_b/c/" }));
  it("is null for other URLs", () => expect(s3Location("https://example.org/x/")).toBeNull());
});

describe("fetchRange / fetchJson", () => {
  it("asks for the byte range", async () => {
    const f = fakeFetch(() => "abc");
    expect(await fetchRange("https://x/y", 0, 1023, f)).toBe("abc");
    expect(f.headers[0]?.range).toBe("bytes=0-1023"); // Headers lower-cases names
  });
  it("throws with status and URL when not OK", async () => {
    const f = fakeFetch(() => ({ status: 404, body: "" }));
    await expect(fetchJson("https://x/missing", f)).rejects.toThrow("404 https://x/missing");
  });
});
