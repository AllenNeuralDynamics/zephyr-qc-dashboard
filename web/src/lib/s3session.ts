// Opening one inference asset straight from its S3 folder, for assets that are not in the index:
// the folder's own metadata files are read by direct path (never listed), and DocDB supplies the
// raw session's animal, rig, experimenters and date.
import { assetMeta, PROCESS_NAME, queryDocDb, zephyrProcesses, type DocDbRecord } from "./docdb";
import { fileUrl, type IndexRow } from "./index-types";
import { buildNetworkMap, type Network } from "./networks";
import { parseQcReport } from "./qc";
import { bucketUrl, exists, fetchJson, type Fetch } from "./s3";

export interface S3Folder {
  bucket: string;
  /** key prefix without a trailing slash */
  prefix: string;
}

/** `s3://bucket/asset[/]` or the public https form of it; null for anything else. */
export function parseFolder(input: string): S3Folder | null {
  const t = input.trim().replace(/\/+$/, "");
  const m = /^s3:\/\/([^/]+)\/(.+)$/.exec(t) ?? /^https:\/\/([^.]+)\.s3\.[\w-]+\.amazonaws\.com\/(.+)$/.exec(t);
  return m ? { bucket: m[1], prefix: decodeURI(m[2]) } : null;
}

/** Route path of a folder: `s3/<bucket>/<key parts…>`. */
export const folderPath = (f: S3Folder): string[] => ["s3", f.bucket, ...f.prefix.split("/")];
export const folderFromPath = (path: string[]): S3Folder | null =>
  path[0] === "s3" && path.length >= 3 ? { bucket: path[1], prefix: path.slice(2).join("/") } : null;

export interface S3Session {
  row: IndexRow;
  /** the session's network, when its reference could be read */
  network: Network | null;
}

const QC = ".qc.json";

export async function loadS3Session(folder: S3Folder, f: Fetch = fetch): Promise<S3Session> {
  const base = `${bucketUrl(folder.bucket)}/${folder.prefix}/`;
  const [processing, description] = await Promise.all([
    fetchJson<DocDbRecord>(`${base}processing.json`, f),
    fetchJson<DocDbRecord>(`${base}data_description.json`, f).catch(() => ({}) as DocDbRecord),
  ]);
  const [p] = zephyrProcesses({ processing });
  if (!p) throw new Error(`no "${PROCESS_NAME}" process in processing.json`);
  const stem = (p.qcJson?.endsWith(QC) ? p.qcJson.slice(0, -QC.length) : null) ?? p.videoStem ?? "video";
  const raw: string | null = Array.isArray(description.source_data) && description.source_data.length ? String(description.source_data[0]) : null;
  const [rawDoc] = raw ? await queryDocDb({ name: raw }, f).catch(() => []) : [];
  const meta = rawDoc ? assetMeta(rawDoc) : null;
  const row: IndexRow = {
    id: `${folder.prefix}/${stem}`,
    b: base,
    st: stem,
    raw,
    s: meta?.subject ?? (description.subject_id ? String(description.subject_id) : null),
    r: meta?.rig ?? null,
    e: meta?.experimenters ?? [],
    t: meta?.date ?? null,
    sn: meta?.sniff ?? null,
    c: p.camera,
    n: p.sha,
    d: null,
    w: 0,
    m: {},
    png: false,
  };
  const [qc, png] = await Promise.all([
    fetchJson(fileUrl(row, ".qc.json"), f).then(parseQcReport),
    exists(fileUrl(row, "_network_input.png"), f),
  ]);
  row.n = row.n ?? qc.checkpoint_sha256 ?? null;
  row.d = Number.isFinite(qc.duration_s) ? qc.duration_s : null;
  row.w = qc.windows.length;
  row.png = png;
  const found = await buildNetworkMap([{ sha: row.n, networkLocation: p.networkLocation }], f);
  return { row, network: (row.n && found[row.n]) || null };
}
