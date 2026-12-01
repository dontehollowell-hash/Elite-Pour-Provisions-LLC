// Generate section photos with Higgsfield (Nano Banana Pro) from assets/prompts.json.
// Usage: node gen-images.mjs [--only id1,id2] [--force] [--concurrency 4]
// Skips images that already exist (unless --force), retries each up to 2 more times,
// and prints exactly one line per item.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const only = flag('--only')?.split(',').map((s) => s.trim());
const force = args.includes('--force');
const concurrency = Number(flag('--concurrency') ?? 4);

const manifest = JSON.parse(await readFile(new URL('./assets/prompts.json', import.meta.url)));
const outDir = new URL('./assets/generated/', import.meta.url);
await mkdir(outDir, { recursive: true });

const exists = (p) => access(p).then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generate(item) {
  const out = new URL(`${item.id}.webp`, outDir);
  if (!force && !only && (await exists(out))) return `skip ${item.id}`;
  const prompt = `${item.prompt} ${item.cocktail ? manifest.cocktailStyle : manifest.style}`;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { stdout } = await run('higgsfield', [
        'generate', 'create', manifest.model,
        '--prompt', prompt, '--aspect_ratio', item.aspect, '--resolution', '2k',
        '--wait', '--wait-timeout', '10m', '--json',
      ], { maxBuffer: 10 * 1024 * 1024 });
      const job = JSON.parse(stdout)[0];
      if (job.status !== 'completed') throw new Error(`status ${job.status}`);
      const res = await fetch(job.min_result_url || job.result_url);
      if (!res.ok) throw new Error(`download ${res.status}`);
      await writeFile(out, Buffer.from(await res.arrayBuffer()));
      return `ok   ${item.id}.webp`;
    } catch (err) {
      lastErr = (err.stderr || err.message || String(err)).toString().split('\n')[0].slice(0, 160);
      await sleep(2000 * (attempt + 1));
    }
  }
  process.exitCode = 1;
  return `FAIL ${item.id}: ${lastErr}`;
}

const queue = manifest.items.filter((i) => !only || only.includes(i.id));
const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
  while (queue.length) console.log(await generate(queue.shift()));
});
await Promise.all(workers);
