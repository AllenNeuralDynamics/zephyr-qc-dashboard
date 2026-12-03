import { describe, expect, it } from "vitest";
import { qcFixture } from "./fixtures/load";
import { fakeFetch } from "./fixtures/fake-fetch";
import { folderFromPath, folderPath, loadS3Session, parseFolder } from "./s3session";

const SHA = "4e03b281768e0f0f42adde829e0d74db803547831e48bb73f62be2016c9e256c";

describe("parseFolder", () => {
  it("accepts s3 and https folder links, with or without a slash", () => {
    const want = { bucket: "aind-open-data", prefix: "a_b" };
    expect(parseFolder(" s3://aind-open-data/a_b/ ")).toEqual(want);
    expect(parseFolder("https://aind-open-data.s3.us-west-2.amazonaws.com/a_b")).toEqual(want);
  });
  it("rejects anything else", () => {
    expect(parseFolder("a_b")).toBeNull();
    expect(parseFolder("s3://aind-open-data")).toBeNull();
    expect(parseFolder("http://example.org/a")).toBeNull();
  });
  it("round-trips through the route path", () => {
    const f = { bucket: "b", prefix: "x/y z" };
    expect(folderFromPath(folderPath(f))).toEqual(f);
  });
});

describe("loadS3Session", () => {
  const processing = {
    data_processes: [
      {
        name: "Zephyr breathing prediction",
        notes: null,
        output_parameters: null,
        code: {
          parameters: {
            camera: "FaceCamera",
            input_location: "/data/behavior_mount/behavior-videos/FaceCamera/video.mp4",
            network: { sha256: SHA },
            input_assets: { network: { location: "s3://scratch/nets/a/seed-1" } },
          },
        },
      },
    ],
  };
  it("builds the row from the folder's files and the raw session's DocDB record, never listing", async () => {
    const f = fakeFetch((url) => {
      if (url.endsWith("/processing.json")) return JSON.stringify(processing);
      if (url.endsWith("/data_description.json")) return JSON.stringify({ source_data: ["788731_2025-12-09_19-10-07"], subject_id: "788731" });
      if (url.endsWith("video.qc.json")) return JSON.stringify(qcFixture());
      if (url.endsWith("qc-reference.json")) return `{"checkpoint_sha256": "${SHA}", "x": 1`;
      if (url.startsWith("https://api.allenneuraldynamics.org"))
        return JSON.stringify([{ name: "788731_2025-12-09_19-10-07", acquisition: { instrument_id: "13A", subject_id: "788731", acquisition_start_time: "2025-12-09T19:10:07Z" } }]);
      if (url.endsWith("_network_input.png")) return "x";
      throw new Error(`unexpected ${url}`);
    });
    const { row, network } = await loadS3Session({ bucket: "aind-open-data", prefix: "asset_1" }, f);
    expect(row).toMatchObject({
      b: "https://aind-open-data.s3.us-west-2.amazonaws.com/asset_1/",
      st: "video",
      raw: "788731_2025-12-09_19-10-07",
      s: "788731",
      r: "13A",
      t: "2025-12-09T19:10:07Z",
      c: "FaceCamera",
      n: SHA,
      png: true,
    });
    expect(row.w).toBeGreaterThan(0);
    expect(network).toMatchObject({ sha: SHA, label: "nets/a/seed-1" });
    expect(f.calls.some((u) => u.includes("list-type"))).toBe(false);
  });
  it("says so when the folder has no Zephyr process", async () => {
    const f = fakeFetch((url) => (url.endsWith("processing.json") ? JSON.stringify({ data_processes: [] }) : "{}"));
    await expect(loadS3Session({ bucket: "b", prefix: "p" }, f)).rejects.toThrow(/no "Zephyr breathing prediction" process/);
  });
});
