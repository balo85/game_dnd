# Browser test guidelines

The **Publish** workflow runs every browser test on GitHub before it publishes the game. One failed test stops the release, so a test must give the same result on a fast computer and on a slow one.

GitHub runners have few CPUs and no graphics card. Frames are skipped there, and a step that takes 50 ms on a laptop can take much longer.

## Rules

- **Leave room for a slow runner.** The same tests took from 5 to 10 minutes on different runs. A test should use less than half of its limit in the Linux container described below.
- **Never wait for a random event.** `?seed=N` fixes dice, grass encounters and generated maps. Wandering monsters use `Math.random`, so the seed does not control them. To start a fight, walk in tall grass, as `meetRat` does in `tests/e2e/step2.spec.ts`.
- **Never measure real time.** Do not use `Date.now()`, `performance.now()` or `waitForTimeout` to check a speed or to play a timed minigame. Use the simulated clock described below.
- **Expect a defeat to stop at Death.** After a lost fight the screen _La Morte_ waits for a choice. `fight` in `tests/e2e/helpers.ts` closes it with Enter.
- **Wait for a state, not for a delay.** Use `await expect(locator).toBeVisible()` or a similar check. A fixed delay is fine only before a screenshot.
- **Give long walks and fights their own limit.** Call `test.setTimeout(...)` when a test crosses a map or plays several fights. The default limit is 60 seconds. The simulated clock also needs a longer limit, because a slow computer spends several real seconds on one simulated second.
- **Do not hide an unstable test.** Find the cause before adding retries, longer limits or looser checks.

## Simulated clock

Use it for typing speed and every timed minigame:

1. Call `await page.clock.install()` before the page loads.
2. Reach the timed part of the game as usual.
3. Call `stopTime(page)` from `tests/e2e/helpers.ts`. Game time now stands still.
4. Alternate one input and `await page.clock.runFor(50)`, which moves the game by 50 ms.
5. Call `await page.clock.resume()` when the timed part is over.

Examples: `2x types the story twice as fast` in `tests/e2e/step1.spec.ts` and the brewing tests in `tests/e2e/step8.spec.ts`.

## Accounts and saves

The browser tests never call Firebase. The test build uses the stand-in in `src/core/cloud-fake.ts`, which keeps accounts and saves in local storage. `signedIn` in `tests/e2e/helpers.ts` starts with a verified account, and `service` changes the data as another device would.

The test build downloads the offline copy only when the address has `?offline`. A test that cuts the network needs it: open the title with `?offline` and wait for *Pronto anche offline* first, as in `tests/e2e/step12.spec.ts`.

The stand-in does not check the Firestore rules. After a change to `firestore.rules`, run the rules tests described in `release_hosting_and_auth_analysis.md`.

## Before a push

Run the unit tests and the browser tests:

```bash
npm test
npm run test:e2e
```

Repeat a new or changed browser test to find unstable results:

```bash
npx playwright test step8 --grep "brew a good" --repeat-each=8 --workers=4
```

The browser tests use port `4179`, so two runs cannot share the same computer at the same time.

## Reproduce GitHub on your computer

A Mac is too fast to show these failures, even with a slowed browser. A Linux container without a graphics card does show them. Use the Playwright image with the same version as `@playwright/test`, limited to 4 CPUs:

```bash
docker run --rm -it --cpus=4 --ipc=host -v "$PWD":/src:ro mcr.microsoft.com/playwright:v1.66.1-noble bash
```

Inside the container, copy the project without `node_modules` to another folder and run `npm ci` there. On Apple computers the image has no Chrome, so remove `channel: 'chrome'` from the copied `playwright.config.ts`. Then run one screen size at a time with `--workers=2`, as the workflow does.

With 2 CPUs the mobile tests are much slower than on GitHub and many reach their time limit, so that result does not count.

## When the workflow fails

1. Read the failed test in the log: `gh run view <run-id> --log-failed`.
2. Repeat that test on your computer with `--repeat-each`.
3. If it always passes, repeat it in the Linux container. Look for real time or random events in the test before you change the game.
4. After the fix is on `master`, start a new run with **Run workflow**. **Re-run jobs** uses the old code.

## Known cases

- **2026-12-24, fights in the village.** Two tests waited for a wandering rat to cross the road and timed out when it walked away. They now walk in tall grass.
- **2026-12-24, typing speed and brewing.** Two tests measured real time and failed only on GitHub. They now use the simulated clock.
- **2026-12-24, dice in a fight.** One test read the attack roll after a screenshot, when the damage dice could already be on screen. It now stops the clock while it reads.
- **2026-12-24, opening the workbench.** Three tests pressed Enter after a fixed delay, before the village was ready, and the press was lost. They now press again until the workbench is open, as `openBench` does in `tests/e2e/helpers.ts`.
- **2026-12-24, taming a monster.** The test tamed a winter wolf with a warrior, and the low chance made it last minutes. It now uses a cleric against an undead, because _Turn Undead_ stuns the monster and raises the chance.
- **2026-12-25, the prologue.** The test paused 850 ms and took a screenshot on each of its 11 slides, and a slow runner passed the 30-second limit. It now moves on as soon as the text is complete.
- **2026-12-26, the monster card.** The picture did not appear within 5 seconds on one GitHub run, and the failure did not come back in the Linux container. The likely cause is `canvas.toBlob`, which waits for an idle browser and took up to ten times longer than `toDataURL` on a throttled processor. The card now uses `toDataURL`.
