// Anonymous access to AIND's public S3 buckets (all us-west-2, CORS-open for GET/HEAD/Range).
// Works in the browser and in Node (no DOMParser: the listing XML is parsed with regexes).

export type Fetch = typeof fetch;

const REGION = "us-west-2";

export const bucketUrl = (bucket: string): string => `https://${bucket}.s3.${REGION}.amazonaws.com`;

/** `s3://bucket/key` → public https URL; https URLs pass through. */
export function httpsUrl(uri: string): string {
  const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(uri);
  return m ? `${bucketUrl(m[1])}/${m[2]}` : uri;
}

/** Public https URL of an object or folder → bucket and key prefix (for listing); null otherwise. */
export function s3Location(url: string): { bucket: string; prefix: string } | null {
  const m = /^https:\/\/([^.]+)\.s3\.[\w-]+\.amazonaws\.com\/(.*)$/.exec(url);
  return m ? { bucket: m[1], prefix: decodeURIComponent(m[2]) } : null;
}

/** Bytes `start`–`end` (inclusive) of a public object, as text. */
export async function fetchRange(url: string, start: number, end: number, f: Fetch = fetch): Promise<string> {
  const r = await f(url, { headers: { Range: `bytes=${start}-${end}` } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

export async function fetchJson<T>(url: string, f: Fetch = fetch): Promise<T> {
  const r = await f(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return (await r.json()) as T;
}

/** Whether a public object exists (HEAD). */
export async function exists(url: string, f: Fetch = fetch): Promise<boolean> {
  try {
    return (await f(url, { method: "HEAD" })).ok;
  } catch {
    return false;
  }
}

/** Run `fn` over `items` with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
