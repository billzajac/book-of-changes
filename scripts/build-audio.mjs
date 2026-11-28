// Record the Listen audio of the Book of Changes with Google Cloud (scripts/listen-config.mjs; the work is in
// scripts/core/listen-build.mjs). Usage: npm run audio -- [--en] [N... | --all] | [--en] --estimate [N... | --all]
// | [--en] --drop N | --list N | --no-force --out <path> N. --estimate and --list make no API call.
import { runListen } from './core/listen-build.mjs';
import cfg from './listen-config.mjs';

process.exitCode = await runListen(process.argv, cfg);
