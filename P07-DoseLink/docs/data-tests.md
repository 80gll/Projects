# DoseLink data store: test results

P07 Smart Medication Dispenser, Team 29. The 29 automated tests cover `data/store.js` only. The one-off frontend checks are listed separately below.

| | |
|---|---|
| Run at | 2026-12-27 13:44:11 +03:00 |
| Environment | Windows 11, Node v24.22.1, built-in `node:test`, no packages installed |
| Command, from the `DoseLink` folder | `node --test --test-reporter=spec tests/store.test.cjs` |
| Result | **29 passed, 0 failed, 0 skipped**, exit code 0 |

`localStorage` and the clock are mocks. The time zone is set to `Europe/Istanbul`.

## Output

```text
✔ exposes exactly the six agreed functions (1.4361ms)
✔ seeds the agreed demo data and persists it (0.8548ms)
✔ demo dates stay fixed after the first run (0.6071ms)
✔ uses the local calendar day, including month and year boundaries (0.3452ms)
✔ saveMedicine adds with a generated string ID and survives a reload (0.5042ms)
✔ saveMedicine updates an existing ID in place (0.2096ms)
✔ slots are independent of time (0.3258ms)
✔ removeMedicine keeps history and ignores unknown IDs (0.3554ms)
✔ an empty medicine list is not refilled with demo data (0.2742ms)
✔ dispensed is stored as dispensed, never as taken (0.4049ms)
✔ dose status only moves forward and never duplicates (1.1876ms)
✔ a different date or time is a separate dose (0.2521ms)
✔ recordDose fills at, name and amount, and normalises at to UTC (0.1874ms)
✔ a tray dose can still be confirmed after its medicine is removed (0.2123ms)
✔ history keeps the name and amount from when the dose was recorded (0.2556ms)
✔ updateSettings merges, returns all settings and persists (0.2347ms)
✔ reset restores and returns the demo data (0.3371ms)
✔ rejects invalid input without changing saved data (1.97ms)
✔ unreadable stored data falls back to the demo and is backed up (0.8915ms)
✔ partly damaged data keeps every valid record and a backup (0.2366ms)
✔ saveMedicine reports a failed write and keeps the previous state (0.2786ms)
✔ removeMedicine reports a failed write and keeps the previous state (0.1867ms)
✔ recordDose reports a failed write and keeps the previous state (0.1981ms)
✔ updateSettings reports a failed write and keeps the previous state (0.1848ms)
✔ reset reports a failed write and keeps the previous state (0.1689ms)
✔ damaged data is not overwritten when its backup cannot be saved (0.2691ms)
✔ first run still returns the demo when storage is full (0.1264ms)
✔ blocked storage raises an error instead of showing demo data (0.0929ms)
✔ changing returned or passed objects does not change the store (0.243ms)
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 82.9861
```

## One-off checks with the frontend

On the same day, the real `app.js` was run in Node against the real store, with a stub in place of the page. These were temporary scripts and are not part of the test file.

- All 16 screens rendered without an error.
- Dispense, confirm, settings toggle, add medicine and reset worked through the store.
- **Problem found, now fixed:** after Tablet A was marked taken at 08:00, changing its time to 09:00 made it a pending dose again on the same day.

### Time change fix

The same 11 checks were run on `app.js` before and after the fix, with a controlled clock. Before the fix, 6 failed. After it, all 11 passed, most recently at 13:47:18 +03:00:

```text
PASS taken dose is not pending again today
PASS second release today is refused
PASS today shows the recorded 8:00 as Taken
PASS past day keeps its 8:00 record
PASS edit list shows the new time
PASS no reminder today at the new time
PASS unrecorded dose moves today
PASS missed dose is not pending again today
PASS tomorrow: pending at the new time
PASS tomorrow: reminder fires at 9:00
PASS tomorrow: dispense then taken is stored at 9:00
ALL PASSED
```

The 29 store tests also passed again after the fix. The rule is described under "Changing a medicine's time" in `integration.md`.

The fix is also checked in Chrome by `qa/check_ui.py`. Results are in `qa/results.md`.

### Fixes on 2026-12-28

Three more problems were fixed in `app.js`. `data/store.js` was not changed. Each has a check in `qa/check_ui.py` that failed on the old code and passes now:

- Removing a medicine and adding it again allowed a second release the same day.
- A dose released before midnight could not be confirmed after it.
- Full browser storage showed a technical error. The check really fills the browser's storage.

All 14 browser checks passed on both `index.html` and `DoseLink.html`, and the 29 store tests passed again. This run used Linux and Chrome for Testing 159, not the Windows setup above.

### Accessibility scan

On 2026-12-27, before these fixes, a temporary script scanned all 16 screens in Chrome, at 393 × 852 and at 320 × 640 with larger text. It found no text below WCAG AA contrast, no control without a name, no control under 24 px and no horizontal overflow. Radio inputs were left out of the size check. The script did detect faults planted on purpose. This is not a full accessibility audit and no screen reader was used.

## Not tested

- Sound output and touch input on a real phone.
- The ESP32, servos, buzzer, OLED, Wi-Fi, MQTT, any backend or any cloud service.
- Two tabs or devices writing at the same moment.
- Use by patients or caregivers. No user testing has been done. The form for it is `qa/usability-test.md`.
