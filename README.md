# red letter

A speed reading app for phones and tablets. Open a PDF, EPUB or text file and speed read it one word at a time, or read it page by page like a normal book.

Open the app: https://88k7d2cw27-spec.github.io/red-letter/

- **iPhone or iPad:** open the link in Safari, tap Share, then Add to Home Screen.
- **Android:** open the link in Chrome, open the menu, then Install app or Add to Home screen.

Books stay on your device and aren't uploaded.

`lib/` holds [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache 2.0) and [JSZip](https://github.com/Stuk/jszip) 3.10.1 (MIT), which includes [pako](https://github.com/nodeca/pako) (MIT). Their license files are in the same folder.

`fonts/` holds Literata, Atkinson Hyperlegible and OpenDyslexic, each under the SIL Open Font License (see the license files there).

# second wind

A running app in `run/`, built the same way as red letter: training plans, voice-guided runs, GPS tracking and run history.

Open the app: https://88k7d2cw27-spec.github.io/red-letter/run/ (install it the same way as above)

- **Plans** for a first 5K, 5K, 10K, half marathon, marathon or general fitness, built around your days, weekly distance and race date. Paces come from a recent race using the Daniels and Gilbert formulas.
- **Runs** stay on your device. Back them up from Settings. FIT, GPX and Garmin's zip exports can be imported, and runs can be shared as GPX.
- **Garmin watches** can follow planned workouts, copied over as FIT files. The app explains how under Plan, Garmin watch.
- **Strava sync** (optional) talks to Strava straight from the device, using your own Strava API app, which needs a paid Strava subscription. Synced runs are refreshed on each open and removed after seven days without a sync, as Strava's API policy requires. No keys belong in this repository.
- **GPS needs the app open.** Web apps can't track location while the phone is locked, so the screen stays on and there's a pocket lock.

The training and tracking logic is in `run/core.js`. Garmin's FIT format is handled in `run/fit.js`. Test both with `node --test run/*.test.mjs`.

`run/fonts/` holds Hanken Grotesk, under the SIL Open Font License (license file in the same folder).
