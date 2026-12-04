#!/usr/bin/env bun
import {
  listMissingArt,
  parseListMissingArtArgs,
  printMissingArtReport,
} from "./listMissingArt";

// Dedicated CLI entrypoint so Vite library builds execute reliably via package.json bin
const result = await listMissingArt(
  parseListMissingArtArgs(process.argv.slice(2)),
);
printMissingArtReport(result);
