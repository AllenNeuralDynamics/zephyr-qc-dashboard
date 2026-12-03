// Where sessions come from: the metadata service (published Zephyr inference assets, processed data
// only), with the session date taken from each raw asset's own record. Everything comes from
// DocDB; S3 is only ever read by direct file path, never listed.
import { assetMeta, queryDocDb, ZEPHYR_FILTER, zephyrProcesses, type DocDbRecord } from "./docdb";
import type { SessionRef } from "./index-types";
import { httpsUrl, type Fetch } from "./s3";

export interface Source {
  name: "metadata";
  list(f?: Fetch): Promise<SessionRef[]>;
}

const QC = ".qc.json";
const STEM_FILES = /([^/]+?)(\.qc\.json|\.prediction\.parquet|\.clip\.toml)$/;

/** DocDB records of the named assets, `chunk` names per query (keeps the GET URL short). */
async function recordsByName(names: string[], f: Fetch, chunk = 100): Promise<DocDbRecord[]> {
  const out: DocDbRecord[] = [];
  for (let i = 0; i < names.length; i += chunk) out.push(...(await queryDocDb({ name: { $in: names.slice(i, i + chunk) } }, f)));
  return out;
}

export const metadataSource: Source = {
  name: "metadata",
  async list(f: Fetch = fetch) {
    const docs = await queryDocDb(ZEPHYR_FILTER, f);
    // the session date and the sniff detector come from the raw asset's own records
    const raws = [...new Set(docs.map((d) => assetMeta(d).rawSession).filter((s): s is string => !!s))];
    const rawInfo = new Map((await recordsByName(raws, f)).map((d) => [String(d.name), assetMeta(d)]));
    const out: SessionRef[] = [];
    for (const doc of docs) {
      const derived = assetMeta(doc);
      const raw = derived.rawSession ? rawInfo.get(derived.rawSession) : undefined;
      const meta = { ...derived, date: raw?.date ?? null, sniff: raw?.sniff ?? null };
      const procs = zephyrProcesses(doc);
      procs.forEach((p, i) => {
        // the output files are named by the QC file the record names, else by the video it read
        const stem = (p.qcJson?.endsWith(QC) ? p.qcJson.slice(0, -QC.length) : null) ?? p.videoStem ?? `unknown-${i}`;
        out.push({
          ...meta,
          id: `${meta.asset}/${stem}`,
          base: `${httpsUrl(meta.location).replace(/\/$/, "")}/`,
          stem,
          camera: p.camera,
          sha: p.sha,
          networkLocation: p.networkLocation,
          failed: p.failed,
        });
      });
    }
    return out;
  },
};
