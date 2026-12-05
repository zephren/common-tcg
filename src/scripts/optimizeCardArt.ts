import { spawn } from "node:child_process";
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import path from "node:path";

// Default target width in pixels for in-game card art (height scales proportionally)
const DEFAULT_WIDTH = 512;
const DEFAULT_QUALITY = 82;
const DEFAULT_CONCURRENCY = 6;

export interface OptimizeCardArtOptions {
  /** Root directory containing card subdirectories with `art.jpg` masters. */
  cardsDir: string;
  /** Optional target directory where `art.jpg` and `art.webp` files live (defaults to `cardsDir`). When different from `cardsDir`, any `art.jpg` files found in `cardsDir` are moved here before optimization. */
  artDir?: string;
  /** Target output width in pixels (defaults to 512). */
  width?: number;
  /** WebP quality 0–100 (defaults to 82). */
  quality?: number;
  /** Maximum concurrent `cwebp` processes (defaults to 6). */
  concurrency?: number;
  /** Force regeneration even when `art.webp` is newer than `art.jpg`. */
  force?: boolean;
  /** Suppress console summary output when invoked programmatically. */
  silent?: boolean;
}

export interface OptimizeCardArtSummary {
  moved: number;
  generated: number;
  skipped: number;
  total: number;
  totalSourceBytes: number;
  totalOutputBytes: number;
}

interface ProcessResult {
  status: "generated" | "skipped";
  sourceBytes: number;
  outputBytes: number;
}

function runCwebp(args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn("cwebp", args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

// Convert a single full-size art.jpg into a resized sibling art.webp unless already up to date
async function optimizeImage(
  sourcePath: string,
  width: number,
  quality: number,
  force: boolean,
): Promise<ProcessResult> {
  const outputPath = path.join(path.dirname(sourcePath), "art.webp");
  const sourceStat = await stat(sourcePath);

  if (!force) {
    try {
      const outputStat = await stat(outputPath);
      if (outputStat.mtimeMs >= sourceStat.mtimeMs) {
        return {
          status: "skipped",
          sourceBytes: sourceStat.size,
          outputBytes: outputStat.size,
        };
      }
    } catch {
      // Output does not exist yet; proceed to generate it
    }
  }

  // Height of 0 tells cwebp to compute height automatically from the source aspect ratio
  const exitCode = await runCwebp([
    "-quiet",
    "-q",
    String(quality),
    "-resize",
    String(width),
    "0",
    sourcePath,
    "-o",
    outputPath,
  ]);

  if (exitCode !== 0) {
    throw new Error(`cwebp failed for ${sourcePath} (exit code ${exitCode})`);
  }

  const outputStat = await stat(outputPath);
  return {
    status: "generated",
    sourceBytes: sourceStat.size,
    outputBytes: outputStat.size,
  };
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Scans `cardsDir` for `art.jpg` masters, optionally moves them into `artDir`,
 * and generates/refreshes resized sibling `art.webp` files.
 */
export async function optimizeCardArt(
  options: OptimizeCardArtOptions,
): Promise<OptimizeCardArtSummary> {
  const cardsDir = path.resolve(options.cardsDir);
  const artDir = path.resolve(options.artDir ?? options.cardsDir);
  const width = options.width ?? DEFAULT_WIDTH;
  const quality = options.quality ?? DEFAULT_QUALITY;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;

  let moved = 0;

  // When artDir differs from cardsDir, move any art.jpg masters out of cardsDir first
  if (artDir !== cardsDir) {
    const cardEntries = await readdir(cardsDir, { recursive: true });
    for (const relativePath of cardEntries) {
      if (path.basename(relativePath) === "art.jpg") {
        const sourcePath = path.join(cardsDir, relativePath);
        const destPath = path.join(artDir, relativePath);
        await mkdir(path.dirname(destPath), { recursive: true });
        await rename(sourcePath, destPath);
        moved++;
      }
    }
  }

  await mkdir(artDir, { recursive: true });

  const entries = await readdir(artDir, { recursive: true });
  const sourcePaths: string[] = [];

  for (const relativePath of entries) {
    if (path.basename(relativePath) === "art.jpg") {
      sourcePaths.push(path.join(artDir, relativePath));
    }
  }

  sourcePaths.sort();

  let generated = 0;
  let skipped = 0;
  let totalSourceBytes = 0;
  let totalOutputBytes = 0;

  // Process in bounded batches so cwebp runs quickly without saturating the machine
  for (let i = 0; i < sourcePaths.length; i += concurrency) {
    const batch = sourcePaths.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map((sourcePath) => optimizeImage(sourcePath, width, quality, force)),
    );

    for (const result of results) {
      if (result.status === "generated") {
        generated++;
      } else {
        skipped++;
      }
      totalSourceBytes += result.sourceBytes;
      totalOutputBytes += result.outputBytes;
    }
  }

  if (!options.silent) {
    if (moved > 0) {
      console.log(`Moved ${moved} art.jpg file(s) to ${artDir}.`);
    }
    console.log(
      `Card art optimization complete: ${generated} generated, ${skipped} skipped (${sourcePaths.length} total).`,
    );
    console.log(
      `Total size: ${formatMB(totalSourceBytes)} (art.jpg) -> ${formatMB(totalOutputBytes)} (art.webp)`,
    );
  }

  return {
    moved,
    generated,
    skipped,
    total: sourcePaths.length,
    totalSourceBytes,
    totalOutputBytes,
  };
}

function parsePositiveInt(flag: string, value: string | undefined): number {
  const parsed = Number(value);
  if (!value || !Number.isInteger(parsed) || parsed < 1) {
    console.error(
      `Invalid ${flag} value "${value ?? ""}". Expected a positive integer.`,
    );
    process.exit(1);
  }
  return parsed;
}

/**
 * Parses CLI flags for `tcg-optimize-art`.
 */
export function parseOptimizeCardArtArgs(argv: string[]): OptimizeCardArtOptions {
  let cardsDir = process.cwd();
  let artDir: string | undefined;
  let width = DEFAULT_WIDTH;
  let quality = DEFAULT_QUALITY;
  let force = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--force") {
      force = true;
    } else if (arg === "--cards-dir") {
      cardsDir = argv[++i] ?? cardsDir;
    } else if (arg.startsWith("--cards-dir=")) {
      cardsDir = arg.slice("--cards-dir=".length);
    } else if (arg === "--art-dir") {
      artDir = argv[++i] ?? artDir;
    } else if (arg.startsWith("--art-dir=")) {
      artDir = arg.slice("--art-dir=".length);
    } else if (arg === "--width") {
      width = parsePositiveInt("--width", argv[++i]);
    } else if (arg.startsWith("--width=")) {
      width = parsePositiveInt("--width", arg.slice("--width=".length));
    } else if (arg === "--quality") {
      quality = parsePositiveInt("--quality", argv[++i]);
    } else if (arg.startsWith("--quality=")) {
      quality = parsePositiveInt("--quality", arg.slice("--quality=".length));
    }
  }

  return { cardsDir, artDir, width, quality, force };
}
