---
description: Build, test, and deploy the app to yijing.windupworkshop.com, then check the live site
---

Deploy this app from this machine with Wrangler. Wrangler uses your own sign-in, so no API token is necessary.

1. Run `git status --short`. If files are changed or not committed, list them and stop. Ask whether to commit them first. Do not deploy work that is not committed.
2. Run `npm test`. If a test fails, show the output and stop.
3. Run `npm run deploy`. It runs `npm run build`, then `npm run check`, then `npx wrangler deploy`.
4. Run `git status --short` again. If the build changed a tracked file (for example `app/sw.js`), the commit was not built. Tell the user, show the changed files, and ask to commit them.
5. Check the live site:
   - `curl -s https://yijing.windupworkshop.com/sw.js | grep "const VERSION"` must show the same value as `grep "const VERSION" app/sw.js`.
   - If the values differ, wait 30 seconds and try once more. Then report.
6. If the branch is ahead of `origin`, say so. Push only when the user asks.

Report the Wrangler version ID, the live `VERSION`, and any step that did not pass.
$ARGUMENTS
