// Check the Listen recordings of the Book of Changes (part of npm run check; scripts/core/listen-check.mjs).
// Usage: node scripts/check-audio.mjs [--all]. Without --all, only the recorded hexagrams are checked.
import { listenCheckMain } from './core/listen-check.mjs';
import cfg from './listen-config.mjs';

process.exitCode = listenCheckMain(process.argv, cfg);
