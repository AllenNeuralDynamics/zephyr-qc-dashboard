<script lang="ts">
  import { app } from "../lib/app.svelte";
  import { loadS3Session, type S3Folder, type S3Session } from "../lib/s3session";
  import SessionView from "./SessionView.svelte";

  let { folder }: { folder: S3Folder } = $props();
  let session = $state<S3Session | null>(null);
  let error = $state<string | null>(null);

  $effect(() => {
    const f = folder;
    session = null;
    error = null;
    let alive = true;
    loadS3Session(f)
      .then((s) => {
        if (!alive) return;
        if (s.network && s.row.n) app.extraNetworks[s.row.n] = { label: s.network.label, ref: s.network.referenceUrl };
        session = s;
      })
      .catch((e: Error) => alive && (error = e.message));
    return () => {
      alive = false;
    };
  });
</script>

{#if error}
  <div class="notice error" style="margin: 12px">
    Could not open <span class="mono">s3://{folder.bucket}/{folder.prefix}</span>: {error}
  </div>
{:else if !session}
  <div class="empty">Reading <span class="mono">s3://{folder.bucket}/{folder.prefix}</span>…</div>
{:else}
  <SessionView id={session.row.id} adhoc={session.row} />
{/if}
