#!/usr/bin/env bun
import { optimizeCardArt, parseOptimizeCardArtArgs } from "./optimizeCardArt";

// Dedicated CLI entrypoint so Vite library builds execute reliably via package.json bin
await optimizeCardArt(parseOptimizeCardArtArgs(process.argv.slice(2)));
