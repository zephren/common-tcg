import { access, readdir } from "node:fs/promises";
import path from "node:path";

const DEFAULT_LIMIT = 10;
const DEFAULT_GLOB = "*/*/index.ts";

export interface MissingArtEntry {
  label: string;
  indexPath: string;
  promptPath: string;
  hasPrompt: boolean;
}

export interface ListMissingArtOptions {
  /** Root directory containing card folders. */
  cardsDir: string;
  /** Optional root directory where `art.jpg` files live (defaults to `cardsDir`). */
  artDir?: string;
  /** Maximum number of missing entries to return (defaults to 10; pass Infinity for all). */
  limit?: number;
  /** Glob pattern matching card entry files relative to `cardsDir` (defaults to `DEFAULT_GLOB`). */
  glob?: string;
}

export interface ListMissingArtResult {
  totalMissing: number;
  selected: MissingArtEntry[];
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts a simple glob pattern (supporting `*`, `**`, and `?`) into a RegExp
 * matched against POSIX-normalized relative paths.
 */
function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, "/");
  let regexStr = "^";

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        i += 1;
        regexStr += ".*";
      } else {
        regexStr += "[^/]*";
      }
    } else if (ch === "?") {
      regexStr += "[^/]";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
    } else {
      regexStr += ch;
    }
  }

  return new RegExp(`${regexStr}$`);
}

/**
 * Scans `cardsDir` for card folders missing `art.jpg` and returns deterministic sorted entries.
 */
export async function listMissingArt(
  options: ListMissingArtOptions,
): Promise<ListMissingArtResult> {
  const cardsDir = path.resolve(options.cardsDir);
  const artDir = path.resolve(options.artDir ?? options.cardsDir);
  const limit = options.limit ?? DEFAULT_LIMIT;
  const matcher = globToRegExp(options.glob ?? DEFAULT_GLOB);

  const entries = await readdir(cardsDir, { recursive: true });
  const cardIndexPaths: string[] = [];

  for (const relativePath of entries) {
    const posixPath = relativePath.replace(/\\/g, "/");
    if (matcher.test(posixPath)) {
      cardIndexPaths.push(posixPath);
    }
  }

  // Sort alphabetically by folder path for deterministic ordering
  cardIndexPaths.sort();

  const missingCards: MissingArtEntry[] = [];

  for (const relativeIndexPath of cardIndexPaths) {
    const cardSubdir = path.dirname(relativeIndexPath);
    const cardDir = path.join(cardsDir, cardSubdir);
    const artPath = path.join(artDir, cardSubdir, "art.jpg");

    if (!(await fileExists(artPath))) {
      const promptPath = path.join(cardDir, "art-prompt.txt");
      missingCards.push({
        label: path.dirname(relativeIndexPath),
        indexPath: path.join(cardDir, path.basename(relativeIndexPath)),
        promptPath,
        hasPrompt: await fileExists(promptPath),
      });
    }
  }

  return {
    totalMissing: missingCards.length,
    selected: missingCards.slice(0, limit),
  };
}

function parseLimit(arg: string | undefined): number {
  if (!arg) {
    return DEFAULT_LIMIT;
  }

  if (arg.toLowerCase() === "all") {
    return Infinity;
  }

  const parsed = Number(arg);
  if (!Number.isInteger(parsed) || parsed < 1) {
    console.error(
      `Invalid count "${arg}". Provide a positive integer or "all".`,
    );
    process.exit(1);
  }

  return parsed;
}

/**
 * Parses CLI flags and positional limit argument for `tcg-missing-art`.
 */
export function parseListMissingArtArgs(argv: string[]): ListMissingArtOptions {
  let cardsDir = process.cwd();
  let artDir: string | undefined;
  let limit: number | undefined;
  let glob = DEFAULT_GLOB;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cards-dir") {
      cardsDir = argv[++i] ?? cardsDir;
    } else if (arg.startsWith("--cards-dir=")) {
      cardsDir = arg.slice("--cards-dir=".length);
    } else if (arg === "--art-dir") {
      artDir = argv[++i] ?? artDir;
    } else if (arg.startsWith("--art-dir=")) {
      artDir = arg.slice("--art-dir=".length);
    } else if (arg === "--limit") {
      limit = parseLimit(argv[++i]);
    } else if (arg.startsWith("--limit=")) {
      limit = parseLimit(arg.slice("--limit=".length));
    } else if (arg === "--glob") {
      glob = argv[++i] ?? glob;
    } else if (arg.startsWith("--glob=")) {
      glob = arg.slice("--glob=".length);
    } else if (!arg.startsWith("-") && limit === undefined) {
      // Preserve positional count argument support (e.g. `bun run cards:missing-art 5`)
      limit = parseLimit(arg);
    }
  }

  return { cardsDir, artDir, limit: limit ?? DEFAULT_LIMIT, glob };
}

/**
 * Prints a formatted list of cards missing `art.jpg` to stdout.
 */
export function printMissingArtReport(result: ListMissingArtResult): void {
  if (result.totalMissing === 0) {
    console.log("All cards have art.jpg.");
    return;
  }

  console.log(
    `Showing ${result.selected.length} of ${result.totalMissing} cards missing art.jpg:\n`,
  );

  for (let i = 0; i < result.selected.length; i++) {
    const card = result.selected[i];
    const promptLink = card.hasPrompt
      ? `[art-prompt.txt](file://${card.promptPath})`
      : "missing art-prompt.txt";
    const indexLink = `[index.ts](file://${card.indexPath})`;
    console.log(`${i + 1}. **${card.label}** — ${promptLink} | ${indexLink}`);
  }
}
