# DoseLink usability test

**Status: NOT RUN YET.** The tables below are empty on purpose. Fill them in only with what real participants did.

P07 Smart Medication Dispenser, Team 29. Test owner: Feras.

## Before each session (about 10 minutes per person)

1. Open `DoseLink.html` in Chrome, on a phone if possible. Choose **Profile > Reset demo data**.
2. Say: "This is a demo with made-up medicines. We are testing the app, not you. You can stop at any time."
3. Do not record names, real medicines or health details. Use P1, P2 and so on.
4. Read each task aloud. Do not help unless the person is stuck for one minute.

Suggested size: 3 to 5 people, including an older adult if possible.

## Tasks

| # | Say this | Success means |
|---|---|---|
| T1 | "Find out which medicine is next, and when." | Says the correct name and time |
| T2 | "Add a medicine called Test, 1 tablet, at 21:00 every day, in slot 2." | It appears in the plan |
| T3 | "Release your next dose and record that you took it." | The dose shows as Taken |
| T4 | "Find a dose that was missed." | Finds the missed dose in the history or care overview |
| T5 | "Turn off the device sound." | The switch is off |

## Results

Write **Yes** (alone), **Help** (needed help) or **No**, and the time in seconds.

| Person | Age group | T1 | T2 | T3 | T4 | T5 | Ease, 1 (hard) to 5 (easy) |
|---|---|---|---|---|---|---|---|
| P1 | | | | | | | |
| P2 | | | | | | | |
| P3 | | | | | | | |
| P4 | | | | | | | |
| P5 | | | | | | | |

Ask at the end: "What was confusing?" and "Did *dispensed* and *taken* mean different things to you?"

| Person | Comments |
|---|---|
| P1 | |
| P2 | |
| P3 | |
| P4 | |
| P5 | |

Test date: ____________  Phone or computer used: ____________

## Bug log

These come from code review and automated checks, not from participants. Add participant findings below them.

| # | Found | Problem | Status |
|---|---|---|---|
| 1 | 2026-12-27 | Changing the time of a dose already taken allowed a second release that day | Fixed and checked in Chrome |
| 2 | 2026-12-27 | Removing a medicine and adding it again allows a second release that day | Fixed on 2026-12-28 and checked in Chrome. A re-added medicine is recognised by its name, so a different name still counts as a new medicine |
| 3 | 2026-12-27 | A dose released before midnight but not confirmed cannot be confirmed after midnight. It stays as Dispensed in the history | Fixed on 2026-12-28 and checked in Chrome |
| 4 | 2026-12-27 | If browser storage is full, the app does not record the dose, but it shows the browser's technical error text | Fixed on 2026-12-28 and checked in Chrome. The dose still cannot be saved until space is freed, and the app now says so |
