// Trained networks and their QC references, keyed by checkpoint SHA-256. Each network is found
// by the S3 folder its sessions' DocDB records name (`input_assets.network.location`); nothing is
// listed or scanned. The file `qc-reference.json` is read directly, and its first KB holds the SHA.
import { bucketUrl, fetchRange, httpsUrl, mapLimit, type Fetch } from "./s3";

const REFERENCE = "qc-reference.json";
const RUNS = "/zephyr-manuscript-runs/";

export interface Network {
  sha: string;
  prefix: string;
  /** Short name: the prefix under NETWORKS_PREFIX, e.g. `all-cameras/cv_0/seed-17`. */
  label: string;
  referenceUrl: string;
}

const SHA = /"checkpoint_sha256"\s*:\s*"([0-9a-f]{64})"/;

/**
 * The networks the sessions' metadata names by location. Each `<location>/qc-reference.json` is
 * trusted only if its checkpoint SHA-256 is one the sessions reported for that location; anything
 * else is left out (those sessions show "no reference").
 */
export async function buildNetworkMap(
  sessions: { sha: string | null; networkLocation: string | null }[],
  f: Fetch = fetch,
): Promise<Record<string, Network>> {
  const wanted = new Map<string, Set<string>>(); // location -> SHAs sessions expect there
  for (const s of sessions) {
    if (!s.networkLocation) continue;
    const loc = s.networkLocation.replace(/\/+$/, "");
    if (!wanted.has(loc)) wanted.set(loc, new Set());
    if (s.sha) wanted.get(loc)!.add(s.sha);
  }
  const out: Record<string, Network> = {};
  await mapLimit([...wanted], 8, async ([loc, shas]) => {
    const m = /^s3:\/\/([^/]+)\/(.+)$/.exec(loc);
    if (!m) return;
    const referenceUrl = `${bucketUrl(m[1])}/${m[2]}/${REFERENCE}`;
    try {
      const sha = SHA.exec(await fetchRange(referenceUrl, 0, 1023, f))?.[1];
      if (!sha || (shas.size && !shas.has(sha))) return;
      const at = loc.indexOf(RUNS);
      const label = at >= 0 ? loc.slice(at + RUNS.length) : m[2].split("/").slice(-3).join("/");
      out[sha] = { sha, prefix: `${m[2]}/`, label, referenceUrl };
    } catch {
      // unreadable location: those sessions show no reference
    }
  });
  return out;
}

/** URL of the `qc-reference.json` in a network folder given as an `s3://` or public https link (the file's own link also works); null if not a link. */
export function referenceUrlFromFolder(input: string): string | null {
  const t = input.trim().replace(/\/+$/, "");
  if (!/^(s3|https?):\/\/[^/]+\/.+/.test(t)) return null;
  const url = httpsUrl(t);
  return url.endsWith(`/${REFERENCE}`) ? url : `${url}/${REFERENCE}`;
}
