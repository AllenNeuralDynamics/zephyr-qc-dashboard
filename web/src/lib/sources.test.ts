import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { metadataSource } from "./sources";
import { fakeFetch } from "./fixtures/fake-fetch";

const records = JSON.parse(readFileSync(new URL("./fixtures/docdb-records.json", import.meta.url), "utf8"));
describe("metadataSource", () => {
  it("makes one session per Zephyr process of each asset", async () => {
    const f = fakeFetch((url) => {
      if (url.startsWith("https://api.allenneuraldynamics.org")) {
        const filter = JSON.parse(new URL(url).searchParams.get("filter")!);
        if (filter.name) return "[]"; // the raw-session lookup
        expect(filter).toEqual({
          "processing.data_processes.name": "Zephyr breathing prediction",
          "data_description.data_level": "derived",
        });
        return JSON.stringify([records[0]]);
      }
      throw new Error(url);
    });
    const refs = await metadataSource.list(f);
    expect(refs.map((r) => [r.stem, r.failed])).toEqual([
      ["FaceCamera_a", false],
      ["unknown-1", true],
    ]);
    expect(refs[0]).toMatchObject({
      id: "788731_2025-12-09_19-10-07_processed_2025-12-20_19-45-53/FaceCamera_a",
    });
  });

  it("takes the date from the raw session's record, never from the derived asset", async () => {
    const derived = { ...records[0], acquisition: { ...records[0].acquisition, acquisition_start_time: "2030-01-01T00:00:00Z" } };
    const raw = { name: "788731_2025-12-09_19-10-07", acquisition: { acquisition_start_time: "2025-12-09 19:10:07.997150+00:00" } };
    const f = fakeFetch((url) => {
      if (url.startsWith("https://api.allenneuraldynamics.org")) {
        const filter = JSON.parse(new URL(url).searchParams.get("filter")!);
        if (filter.name) {
          expect(filter).toEqual({ name: { $in: ["788731_2025-12-09_19-10-07"] } });
          return JSON.stringify([raw]);
        }
        return JSON.stringify([derived]);
      }
      return "<ListBucketResult></ListBucketResult>";
    });
    const refs = await metadataSource.list(f);
    expect(refs[0].date).toBe("2025-12-09T19:10:07Z");
  });

  it("takes the sniff flag from the raw session's instrument, not the derived asset's", async () => {
    const derived = { ...records[0], instrument: { components: [{ name: "harp_sniff_detector" }] } };
    const raw = (components: { name: string }[]) => ({ name: "788731_2025-12-09_19-10-07", instrument: { components } });
    const run = async (rawRec: object | null) =>
      (
        await metadataSource.list(
          fakeFetch((url) => {
            const filter = JSON.parse(new URL(url).searchParams.get("filter")!);
            return JSON.stringify(filter.name ? (rawRec ? [rawRec] : []) : [derived]);
          }),
        )
      )[0].sniff;
    expect(await run(raw([{ name: "harp_sniff_detector" }]))).toBe(true);
    expect(await run(raw([{ name: "harp_behavior" }]))).toBe(false);
    expect(await run(null)).toBeNull();
  });

  it("has no date when the raw session is not in DocDB", async () => {
    const f = fakeFetch((url) =>
      url.startsWith("https://api.allenneuraldynamics.org")
        ? JSON.parse(new URL(url).searchParams.get("filter")!).name
          ? "[]"
          : JSON.stringify([records[0]])
        : "<ListBucketResult></ListBucketResult>",
    );
    expect((await metadataSource.list(f))[0].date).toBeNull();
  });

  it("names a process's files by the video it read when the record names no QC file, never listing S3", async () => {
    const doc = structuredClone(records[0]);
    const failed = doc.processing.data_processes.filter((p: { name: string }) => p.name === "Zephyr breathing prediction")[1];
    failed.code.parameters.input_location = "/data/behavior_mount/behavior-videos/FaceCamera/video.mp4";
    const f = fakeFetch((url) => {
      if (!url.startsWith("https://api.allenneuraldynamics.org")) throw new Error(`unexpected request ${url}`);
      return JSON.parse(new URL(url).searchParams.get("filter")!).name ? "[]" : JSON.stringify([doc]);
    });
    const refs = await metadataSource.list(f);
    expect(refs.map((r) => r.stem)).toEqual(["FaceCamera_a", "video"]);
  });

  it("builds base URLs and ids", async () => {
    const f = fakeFetch((url) =>
      JSON.stringify([records[0]]),
    );
    const refs = await metadataSource.list(f);
    expect(refs[0]).toMatchObject({
      id: "788731_2025-12-09_19-10-07_processed_2025-12-20_19-45-53/FaceCamera_a",
      base: "https://aind-open-data.s3.us-west-2.amazonaws.com/788731_2025-12-09_19-10-07_processed_2025-12-20_19-45-53/",
      camera: "Face",
      sha: "4e03b281768e0f0f42adde829e0d74db803547831e48bb73f62be2016c9e256c",
      rig: "13A",
      rawSession: "788731_2025-12-09_19-10-07",
    });
  });
});
