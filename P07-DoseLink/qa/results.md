# DoseLink — mobile UI checks

Run on 2026-12-27 with Chrome 160.0.8195.45, Playwright and isolated sample data. The schedule test advances a controlled clock. These checks cover the local UI only. Hardware, cloud latency and testing with participants remain separate.

- PASS — Opened the demo and tested the reminder preview.
- PASS — Rejected a slot collision, saved a one-time dose and triggered an in-app alert using a controlled clock.
- PASS — Kept release separate from intake, blocked a second occupied-tray release, and recorded taken and missed doses.
- PASS — Verified the caregiver summary and read-only plan. Saved larger text, sound preference and medicine survived reload.
- PASS — Edited and removed a medicine without losing history. Reset sample data and opened the caregiver entry point.
- PASS — 393 × 852 viewport completed the flow without horizontal overflow or browser errors.
- PASS — 320 × 640 viewport completed the flow without horizontal overflow or browser errors.
- PASS — 430 × 932 viewport completed the flow without horizontal overflow or browser errors.
- PASS — 1366 × 768 viewport completed the flow without horizontal overflow or browser errors.
- PASS — Changed the time of a dose already taken today. It stayed taken at its original time and was not offered again.
- PASS — Released and confirmed a dose using only the keyboard.
