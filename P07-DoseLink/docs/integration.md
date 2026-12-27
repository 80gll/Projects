# DoseLink data contract and API handoff

P07 Smart Medication Dispenser, Team 29, Istanbul Okan University.

**Status: local simulation.** `data/store.js` keeps demo data in one browser's `localStorage`. Nothing here talks to a dispenser, a server or another phone. Use sample data only: records are unencrypted and there is no real sign-in.

Where the project references disagree, the final PowerPoint applies: 3 compartments, not the 4 (Morning/Noon/Evening/Night) shown in the earlier infographics. A slot is a physical compartment and says nothing about time.

## What is real and what is simulated

| Part | Now |
|---|---|
| Medicines, dose history, settings | Real records, saved only in this browser |
| Dispensing, tray and servo | Simulated: a button records `dispensed` |
| Intake | The user presses a button. No sensor checks it |
| Sound, screen and app reminders | Simulated inside the open page. No push notifications |
| Dispenser `P07-029` and its connection | Demo label. No device is connected |
| Caregiver view | Same browser, same data. No accounts or remote access |
| REST API, database, MQTT, firmware link | Not built in this folder |

## Store API

`window.DoseStore` has six synchronous functions. Load `data/store.js` before `app.js`.

| Function | Returns | Notes |
|---|---|---|
| `getState()` | `{ medicines, events, settings }` | Saves the demo data on first use |
| `saveMedicine(medicine)` | saved medicine | Adds or fully replaces by `id`. Creates an `id` if missing |
| `removeMedicine(id)` | nothing | Keeps dose events. An unknown `id` does nothing |
| `recordDose(event)` | stored event | See the status rules below |
| `updateSettings(patch)` | all settings | Known keys and `true`/`false` only |
| `reset()` | new state | Replaces everything with the demo data |

Returned objects are copies. Changing them does not change the store.

### Records

```js
Medicine = { id: string, name: string, amount: string, time: "HH:mm", slot: 1 | 2 | 3,
             repeat: "daily" | "once", startDate: "YYYY-MM-DD" }
Event    = { medicineId: string, date: "YYYY-MM-DD", time: "HH:mm",
             status: "dispensed" | "taken" | "missed", at: string, name: string, amount: string }
Settings = { sound: boolean, screen: boolean, mobile: boolean, largeText: boolean, caregiver: boolean }
```

- `date` and `time` are the **scheduled** local date and time. `at` is when the event happened, stored in UTC.
- `slot` must be a number. The string `"1"` is rejected.
- `name` and `amount` are copied into the event, so later edits do not rewrite history.
- `recordDose` fills a missing `at` with the current time, and a missing `name` or `amount` from the existing record or the medicine.

### Dose status rules

There is one record per `medicineId + date + time`. **`dispensed` means the dose was released, not that it was taken.**

| Stored | New | Result |
|---|---|---|
| none | any | Saved |
| `dispensed` | `taken` or `missed` | Updated |
| `missed` | `taken` | Updated, as a late confirmation |
| any | same or earlier status | Ignored. The stored event is returned with its original `at` |

Nothing becomes `missed` automatically. The user has to mark it.

### Errors and damaged data

- Invalid input throws a `TypeError` starting with `DoseStore:`. Nothing is saved.
- A failed write throws the browser's error. The previous state stays saved. If storage is full, the app says in plain words that nothing was saved.
- If the browser blocks storage, `getState()` throws. It does not show demo data as if it were the user's.
- Unreadable data is replaced by the demo. In partly damaged data, only the invalid records are dropped. The original text is first copied to `doselink.v1.backup`, which holds only the latest damaged copy.

## Changing a medicine's time

Each medicine has one dose per day. `app.js` finds that day's record by `medicineId + date` and ignores the time:

- If today's dose is already `taken` or `missed`, a new time applies **from tomorrow**. Today's plan keeps the recorded time, and the dose cannot be released again.
- If today's dose has no record yet, the new time applies today.
- While a dose is in the tray, the app blocks editing the medicine.

**Fixed on 2026-12-27:** the app used to match by the current time as well, so changing 08:00 to 09:00 after the dose was taken allowed a second release that day.

This protection is in `app.js`, not in the store. `recordDose()` still accepts a second record for the same medicine and day at a different time, so the backend and firmware need their own check.

## Removing a medicine and adding it again

**Fixed on 2026-12-28:** if a new medicine has the same name as a removed one that already has a record today, `app.js` saves it with the old `id`. Today's dose stays recorded and the medicine is next due tomorrow. Capital letters and extra spaces are ignored.

**Remaining gap:** a different name counts as a new medicine and can be released the same day. This includes a medicine renamed after its dose was recorded, then removed and added again under the new name. Only a shared medicine or dose ID can close this fully.

## A dose released before midnight

**Fixed on 2026-12-28:** a `dispensed` dose stays in the tray until it is marked `taken` or `missed`, even on a later day. The app shows it first, blocks any other release, and saves the answer under the dose's own `date` and `time`. `at` holds the real time of the answer.

## Handoff to the team

These are **proposals for discussion**, not agreed interfaces. The work plan is a draft, Kemal's backend role is provisional and the technologies are not final.

### Kemal: backend and API

| Store call | Possible endpoint |
|---|---|
| `getState()` | `GET /medicines`, `GET /dose-events?from=&to=`, `GET /settings` |
| `saveMedicine()` | `PUT /medicines/{id}` |
| `removeMedicine()` | `DELETE /medicines/{id}`, keeping its events |
| `recordDose()` | `PUT /dose-events/{medicineId}/{date}/{time}` |
| `updateSettings()` | `PATCH /settings` |

- Put a unique key on patient, `medicineId`, `date` and `time`, and apply the same status rules on the server. Repeated messages are then harmless.
- Real use needs a patient ID, sign-in and caregiver permissions. The demo has none.
- API calls are asynchronous and the store is not. `app.js` will need `await`, loading and error states when it moves to the API.
- `reset()` is for the demo only and should have no endpoint.

### Ömer: connection and messages

Suggested schedule message to the device:

```json
{ "scheduleVersion": 12, "medicines": [{ "id": "b", "time": "12:00", "slot": 2, "repeat": "daily", "startDate": "2026-12-26" }] }
```

Suggested event message from the device:

```json
{ "medicineId": "b", "date": "2026-12-27", "time": "12:00", "status": "dispensed", "at": "2026-12-27T09:00:02Z" }
```

- Queue events while offline and resend them until acknowledged. Duplicates and late arrivals are safe under the status rules.
- Send `scheduleVersion` so that the device can ignore an older schedule.
- `scheduleVersion` and acknowledgements do not exist in the store yet.

### Nilsu: firmware

- Send `dispensed` only after the release has succeeded. The team still needs to decide how the device detects this.
- Send `taken` only when a person confirms. A servo movement or an empty tray is not proof of intake.
- Never release the same `medicineId + date + time` twice, including after a restart or power cut. Save that record on the device.
- Map `slot` 1, 2 and 3 to the three servos. Do not derive the slot from the time of day.
- A failed release has no status in this contract. The team needs to add one, such as `failed`, before hardware integration.

## Open questions

1. **Dose ID:** should each scheduled dose have its own ID, so that the store, backend and firmware also recognise a dose after its time is edited?
2. **Missed:** who marks a dose as missed, the device or the backend, and after how long?
3. **Time zone:** which one applies if the phone and the dispenser differ, or the patient travels?
4. **Shared slot:** can two medicines use one compartment? The store allows it. The app only blocks the same slot at the same time.
5. **Conflicts:** if the phone and the web panel edit the same medicine, which change wins?
