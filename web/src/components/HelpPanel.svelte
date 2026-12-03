<script lang="ts">
  import { app } from "../lib/app.svelte";
  import { MEASURES } from "../lib/measures";
  import PctCell from "./PctCell.svelte";

  const higher = MEASURES.find((m) => m.better === "higher") ?? MEASURES[0];
  const lower = MEASURES.find((m) => m.better === "lower") ?? MEASURES[0];
  // [value, percentile, what it says]: shown with the real cell so the legend cannot drift from the table
  const examples: [number, number | null, string][] = [
    [0.91, 90, "above most reference windows"],
    [0.8, 50, "typical: the middle of the reference"],
    [0.62, 25, "lower than 3 in 4 reference windows"],
    [0.31, 5, "lower than 19 in 20: the strongest tint"],
    [0.8, null, "no reference for this network"],
  ];
</script>

{#if app.helpOpen}
  <aside class="help" aria-label="About the QC measures">
    <header class="row">
      <h2>About the QC measures</h2>
      <span class="spacer"></span>
      <button class="small ghost" onclick={() => (app.helpOpen = false)} aria-label="Close">✕</button>
    </header>
    <div class="body">
      <p>
        Zephyr predicts breathing from video. Without a breathing sensor nothing can be scored directly, so its quality
        control measures each prediction from the network's own output: label-free <b>measures</b>, over the whole video
        and per 30-s window.
      </p>
      <p>
        Each network ships a <b>reference</b>: the same measures on its validation windows, where the true breathing was
        known. A <b>percentile</b> is the share of those windows with a lower value. It is a position, not a pass or a
        fail.
      </p>
      <p>
        The comparison splits the reference windows by a true score (default: true inhale F1 ≥ 0.9) into windows the
        network predicted <b>well</b> and <b>poorly</b>, so you can see what good and poor predictions scored.
      </p>
      <p class="faint">
        Measures are proxies: a video unlike the validation windows is different, not necessarily wrong; one like them can
        still be wrong.
      </p>
      <h3>Reading a table cell</h3>
      <p>
        Each cell has two numbers: the <b>value</b> (the median of the measure over the session's 30-s windows) and, small
        and grey beside it, its <b>percentile</b> (0–100) among the network's validation windows. Here is a measure where
        higher is better:
      </p>
      <table class="legend">
        <tbody>
          {#each examples as [value, pct, text] (text)}
            <tr>
              <PctCell measure={higher} {value} {pct} />
              <td class="what">{text}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <ul class="rules">
        <li><b>Shading</b> goes from none to orange the further the percentile is toward the <i>worse</i> end of that measure. The middle and the better side are never shaded.</li>
        <li>For measures where <b>lower is better</b> (such as {lower.label}) the direction is mirrored: a high percentile is the shaded one. The column headers say which way each measure goes.</li>
        <li>Shading marks <b>unusual</b>, not <b>wrong</b>: it is a position among reference windows, not a verdict.</li>
        <li>A dash for the percentile means the network has no reference.</li>
      </ul>
      <h3>Measures</h3>
      <dl>
        {#each MEASURES as m (m.name)}
          <dt>{m.label} <span class="faint">· {m.better ? `${m.better} is better` : "description"}</span></dt>
          <dd>{m.help}</dd>
        {/each}
      </dl>
      <p class="faint">
        Source: <a href="https://github.com/AllenNeuralDynamics/zephyr" target="_blank" rel="noreferrer">Zephyr</a>,
        docs/guides/quality-control.md.
      </p>
    </div>
  </aside>
{/if}

<style>
  .help {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(420px, 100vw);
    z-index: 40;
    background: var(--surface);
    border-left: 1px solid var(--border);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
  }
  header {
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
  }
  .body {
    padding: 4px 16px 16px;
    overflow: auto;
  }
  dt {
    font-weight: 500;
    margin-top: 8px;
  }
  dd {
    margin: 2px 0 0;
    color: var(--text-2);
  }
  h3 {
    margin-top: 12px;
  }
  .legend {
    border-collapse: separate;
    border-spacing: 0 3px;
  }
  .legend .what {
    padding-left: 12px;
    color: var(--text-2);
  }
  .rules {
    margin: 8px 0;
    padding-left: 18px;
    color: var(--text-2);
  }
  .rules li {
    margin-bottom: 4px;
  }
</style>
