# Testing the thunder synthesizer

These scripts measure the synthesizer and real thunder recordings in the same way, so they can be compared. They are only for testing. The synthesizer itself needs nothing but a browser.

## What you need

- [Bun](https://bun.sh), to run the scripts
- [ffmpeg](https://ffmpeg.org) on the PATH, to decode the recordings
- Edge or Chrome, for the browser check only

Bun has no Web Audio. That does not matter here, because the synthesis is plain JavaScript. The scripts load it straight from `thunder-synthesiser.html`, so they always test the real page.

## Running the tests

Run these from the project folder.

- `bun test/compare.js recordings` measures the recordings.
- `bun test/compare.js presets` renders every preset to a WAV file in `test/output` and measures it. Add a number to use a different random seed.
- `bun test/compare.js presets 20260724 thunder-synthesiser.v2-backup.html` does the same for the earlier version.
- `bun test/compare.js distances` renders one flash at 1, 2, 3 and 5 km, with and without the landscape.
- `bun test/stress.js` tries random and extreme settings for 45 seconds, looking for crashes, silence or invalid output. These stay within the natural ranges.
- `bun test/stress.js 100 45 extreme` does the same far outside the natural ranges. It also checks that more energy is always louder.
- `bun test/browser-check.js` opens the page in a hidden browser and runs every preset with real key presses. It checks that Alt+G, Alt+A and Alt+R work, that the seed changes only when it should, that focus stays where it was, that the parameter groups open and close, that saved settings are remembered and can be cleared, and that every control has a label and a hint.
- `bun test/lesson-check.js` checks the first lesson, "Why does thunder last so long?" It works out every figure in the text again, times each sound from its samples, and tries the page in a hidden browser. Add `wav` to write the sounds to `test/output`.
- `bun test/lesson2-check.js` does the same kind of checks for the second lesson, "Why is thunder so deep?"
- `bun test/lesson3-check.js` checks the third, "Why does distant thunder lose its crack?" It also compares the lesson's air absorption with the synthesizer's.
- `bun test/lesson4-check.js` checks the fourth, "What turns a crackle into a roll?" It also compares the fast convolution with the plain two-loop version.

The first three can take up to a minute each.

## What the measurements mean

- **Duration above the noise:** from the start of the thunder until it is 30 decibels below its peak, or until it sinks into the background noise.
- **Repetition score:** how strongly the sound repeats itself after a delay of 30 to 900 milliseconds. Echoes and copied strokes raise it. Most of the recordings score 0.04 to 0.09.
- **Depth of gaps between pulses:** how far the level drops, moment to moment, below its local average. A larger negative number means pulses are more separate. The recordings range from −7 to −11 dB.
- **Spikiness (kurtosis):** plain random noise gives 3. Separate sharp pulses give more. Typical values for the confirmed thunder recordings are 3.2 to 5.5.
- **Level of octave bands:** the balance from bass to treble, compared with the loudest octave.
- **Level each second after the peak:** how the thunder dies away. Bumps are later claps.
- **Left-right correlation:** 1 means both channels are identical, and 0 means they are unrelated.

## Limits of the comparison

- Distance is known for only one recording, about 400 feet.
- The recordings include rain, microphone limits and, in some cases, distortion. Differences of a few decibels mean little.
- No single number says whether thunder sounds real. Listening is the final test.

## Recordings

The recordings, their authors and their licences are listed in `recordings/SOURCES.md`.
