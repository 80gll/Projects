// DoseLink demo store: local simulation only, no device or cloud. Contract: docs/integration.md
(() => {
  'use strict';

  const KEY = 'doselink.v1';
  const BACKUP = `${KEY}.backup`;
  const DEFAULTS = { sound: true, screen: true, mobile: true, largeText: false, caregiver: true };
  // Order matters: a dose record only ever moves to the right.
  const STATUSES = ['dispensed', 'missed', 'taken'];

  function check(ok, message) {
    if (!ok) throw new TypeError(`DoseStore: ${message}`);
  }
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);

  function text(value, field) {
    check(typeof value === 'string' && value.trim(), `${field} must be a non-empty string`);
    return value.trim();
  }
  function isDay(value) {
    if (!matches(value, /^\d{4}-\d{2}-\d{2}$/)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }
  function day(value, field) {
    check(isDay(value), `${field} must be a real YYYY-MM-DD date`);
    return value;
  }
  function clock(value) {
    check(matches(value, /^([01]\d|2[0-3]):[0-5]\d$/), 'time must be HH:mm');
    return value;
  }
  function instant(value) {
    check(matches(value, /^\d{4}-\d{2}-\d{2}T.+(Z|[+-]\d{2}:\d{2})$/) && isDay(value.slice(0, 10)) &&
      !Number.isNaN(Date.parse(value)), 'at must be an ISO date-time with a time zone');
    return new Date(value).toISOString();
  }

  // Local calendar date; toISOString() would give the UTC day.
  function localDay(date) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  // crypto.randomUUID is missing on plain-http LAN pages, which a phone demo may use.
  const newId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function demo() {
    const now = new Date();
    const today = localDay(now);
    const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const medicines = [['a', 'A', '08:00'], ['b', 'B', '12:00'], ['c', 'C', '20:00']].map(([id, letter, time], i) => ({
      id, name: `Demo Tablet ${letter}`, amount: '1 tablet', time, slot: i + 1, repeat: 'daily', startDate: yesterday
    }));
    const [a, b, c] = medicines;
    const event = (m, date, status) => ({
      medicineId: m.id, date, time: m.time, status,
      at: new Date(`${date}T${m.time}:00`).toISOString(), name: m.name, amount: m.amount
    });
    return {
      medicines,
      events: [event(a, yesterday, 'taken'), event(b, yesterday, 'taken'), event(c, yesterday, 'missed'), event(a, today, 'taken')],
      settings: { ...DEFAULTS }
    };
  }

  function putMedicine(state, input) {
    check(isObject(input), 'medicine must be an object');
    check([1, 2, 3].includes(input.slot), 'slot must be the number 1, 2 or 3');
    check(['daily', 'once'].includes(input.repeat), 'repeat must be daily or once');
    const medicine = {
      id: input.id == null || input.id === '' ? newId() : text(input.id, 'id'),
      name: text(input.name, 'name'),
      amount: text(input.amount, 'amount'),
      time: clock(input.time),
      slot: input.slot,
      repeat: input.repeat,
      startDate: day(input.startDate, 'startDate')
    };
    const index = state.medicines.findIndex(m => m.id === medicine.id);
    if (index < 0) state.medicines.push(medicine);
    else state.medicines[index] = medicine;
    return medicine;
  }

  function putEvent(state, input) {
    check(isObject(input), 'event must be an object');
    check(STATUSES.includes(input.status), 'status must be dispensed, taken or missed');
    const medicineId = text(input.medicineId, 'medicineId');
    const date = day(input.date, 'date');
    const time = clock(input.time);
    const at = instant(input.at);
    const index = state.events.findIndex(e => e.medicineId === medicineId && e.date === date && e.time === time);
    const old = state.events[index];
    const known = old || state.medicines.find(m => m.id === medicineId);
    const event = {
      medicineId, date, time, status: input.status, at,
      name: text(input.name ?? known?.name, 'name'),
      amount: text(input.amount ?? known?.amount, 'amount')
    };
    if (!old) state.events.push(event);
    else if (STATUSES.indexOf(event.status) > STATUSES.indexOf(old.status)) state.events[index] = event;
    else return old;
    return event;
  }

  // Unreadable data falls back to the demo; otherwise only the invalid records are dropped.
  function load() {
    const raw = localStorage.getItem(KEY);
    let saved;
    try { saved = JSON.parse(raw); } catch { /* handled below: saved stays undefined */ }
    let state;
    if (isObject(saved)) {
      state = { medicines: [], events: [], settings: { ...DEFAULTS } };
      const restore = (list, put) => {
        for (const item of Array.isArray(list) ? list : []) {
          try { put(state, item); } catch { /* invalid record: kept only in the backup */ }
        }
      };
      restore(saved.medicines, putMedicine);
      restore(saved.events, putEvent);
      for (const key of Object.keys(DEFAULTS)) {
        if (typeof saved.settings?.[key] === 'boolean') state.settings[key] = saved.settings[key];
      }
    } else {
      state = demo();
    }
    return { state, raw, stale: JSON.stringify(state) !== raw };
  }

  function save(state, { raw, stale }) {
    if (stale && raw !== null) {
      // shortcut: keeps only the latest damaged copy, add dated backups if real records are ever stored.
      localStorage.setItem(BACKUP, raw);
      console.warn(`DoseStore: saved data was damaged and has been repaired. Original kept in ${BACKUP}.`);
    }
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  // Every call reads and writes storage directly, so a failed write leaves nothing half-changed.
  function update(change) {
    const loaded = load();
    const result = change(loaded.state);
    save(loaded.state, loaded);
    return result;
  }

  function getState() {
    const loaded = load();
    if (loaded.stale) {
      try { save(loaded.state, loaded); } catch (error) {
        console.warn('DoseStore: could not save the initial or repaired data.', error);
      }
    }
    return loaded.state;
  }

  function saveMedicine(medicine) {
    return update(state => putMedicine(state, medicine));
  }

  function removeMedicine(id) {
    update(state => { state.medicines = state.medicines.filter(m => m.id !== id); });
  }

  function recordDose(event) {
    return update(state => putEvent(state, { ...event, at: event?.at ?? new Date().toISOString() }));
  }

  function updateSettings(patch) {
    check(isObject(patch), 'settings patch must be an object');
    for (const [key, value] of Object.entries(patch)) {
      check(Object.hasOwn(DEFAULTS, key), `unknown setting ${key}`);
      check(typeof value === 'boolean', `${key} must be true or false`);
    }
    return update(state => Object.assign(state.settings, patch));
  }

  function reset() {
    return update(state => Object.assign(state, demo()));
  }

  window.DoseStore = Object.freeze({ getState, saveMedicine, removeMedicine, recordDose, updateSettings, reset });
})();
