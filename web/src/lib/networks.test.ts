import { describe, expect, it } from "vitest";
import { buildNetworkMap, referenceUrlFromFolder } from "./networks";
import { fakeFetch } from "./fixtures/fake-fetch";

const SHA = "c65bc2b0a0abb10ae9e2f6b089af79f0b18f8283a6a1ac8228639aaba8488427";
describe("buildNetworkMap", () => {
  const loc = "s3://other-bucket/nets/a/seed-1";
  const ref = (sha: string) => `{
 "checkpoint_sha256": "${sha}",
 "epoch": 1`;
  it("adds a network the scan did not cover, keyed by its reference's hash", async () => {
    const f = fakeFetch(() => ref(SHA));
    const map = await buildNetworkMap([{ sha: SHA, networkLocation: `${loc}/` }], f);
    expect(map[SHA]).toMatchObject({ label: "nets/a/seed-1", referenceUrl: "https://other-bucket.s3.us-west-2.amazonaws.com/nets/a/seed-1/qc-reference.json" });
  });
  it("ignores a reference whose hash is not the one the session reported", async () => {
    const f = fakeFetch(() => ref("0".repeat(64)));
    expect(await buildNetworkMap([{ sha: SHA, networkLocation: loc }], f)).toEqual({});
  });
  it("skips unreadable locations and sessions without one, and never lists", async () => {
    const f = fakeFetch(() => ({ status: 403, body: "" }));
    expect(await buildNetworkMap([{ sha: SHA, networkLocation: loc }, { sha: SHA, networkLocation: null }], f)).toEqual({});
    expect(f.calls).toEqual([`https://other-bucket.s3.us-west-2.amazonaws.com/nets/a/seed-1/qc-reference.json`]);
  });
  it("reads each location once and labels runs by their path under zephyr-manuscript-runs", async () => {
    const run = "s3://aind-scratch-data/vr-foraging/zephyr-manuscript-runs/all-cameras/cv_0/seed-17";
    const f = fakeFetch(() => ref(SHA));
    const map = await buildNetworkMap([{ sha: SHA, networkLocation: run }, { sha: SHA, networkLocation: run }], f);
    expect(map[SHA].label).toBe("all-cameras/cv_0/seed-17");
    expect(f.calls.length).toBe(1);
  });
});

describe("referenceUrlFromFolder", () => {
  const url = "https://aind-scratch-data.s3.us-west-2.amazonaws.com/a/b/qc-reference.json";
  it("accepts s3 and https folders and the file itself", () => {
    expect(referenceUrlFromFolder(" s3://aind-scratch-data/a/b/ ")).toBe(url);
    expect(referenceUrlFromFolder("https://aind-scratch-data.s3.us-west-2.amazonaws.com/a/b")).toBe(url);
    expect(referenceUrlFromFolder("s3://aind-scratch-data/a/b/qc-reference.json")).toBe(url);
  });
  it("rejects anything else", () => {
    expect(referenceUrlFromFolder("a/b")).toBeNull();
    expect(referenceUrlFromFolder("s3://bucket")).toBeNull();
  });
});
