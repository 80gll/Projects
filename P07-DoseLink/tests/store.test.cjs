'use strict';
// Run from the DoseLink folder: node --test tests/store.test.cjs
// localStorage and the clock are mocks; no browser, device or network is involved.
process.env.TZ = 'Europe/Istanbul';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../data/store.js'), 'utf8');
const KEY = 'doselink.v1';
const BACKUP = 'doselink.v1.backup';
const NOON = '2026-12-27T12:00:00+03:00';

function storage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    failOn: () => false,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) {
      if (this.failOn(key)) throw new Error('QuotaExceededError');
      data.set(key, String(value));
    }
  };
}
// Evaluates store.js the way a <script> tag would, with only the globals it is allowed to use.
function open(localStorage = storage(), now = NOON) {
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return new Date(now).getTime(); }
  }
  const window = {};
  const warnings = [];
  new Function('window', 'localStorage', 'Date', 'console', source)(
    window, localStorage, FixedDate, { warn: (...args) => warnings.push(args) });
  return { store: window.DoseStore, localStorage, warnings };
}
const medicine = (extra = {}) => ({
  name: 'Demo Tablet D', amount: '2 tablets', time: '09:30', slot: 2, repeat: 'once', startDate: '2026-12-28', ...extra
});
const doseB = (extra = {}) => ({
  medicineId: 'b', date: '2026-12-27', time: '12:00', status: 'dispensed',
  at: '2026-12-27T09:00:00.000Z', name: 'Demo Tablet B', amount: '1 tablet', ...extra
});
const findB = store => store.getState().events.filter(e => e.medicineId === 'b' && e.date === '2026-12-27');

test('exposes exactly the six agreed functions', () => {
  const { store } = open();
  assert.deepEqual(Object.keys(store).sort(),
    ['getState', 'recordDose', 'removeMedicine', 'reset', 'saveMedicine', 'updateSettings']);
  assert.ok(Object.values(store).every(value => typeof value === 'function'));
});

test('seeds the agreed demo data and persists it', () => {
  const { store, localStorage } = open();
  const state = store.getState();
  const common = { amount: '1 tablet', repeat: 'daily', startDate: '2026-12-26' };
  assert.deepEqual(state.medicines, [
    { id: 'a', name: 'Demo Tablet A', time: '08:00', slot: 1, ...common },
    { id: 'b', name: 'Demo Tablet B', time: '12:00', slot: 2, ...common },
    { id: 'c', name: 'Demo Tablet C', time: '20:00', slot: 3, ...common }
  ]);
  assert.deepEqual(state.events.map(e => [e.medicineId, e.date, e.time, e.status]), [
    ['a', '2026-12-26', '08:00', 'taken'], ['b', '2026-12-26', '12:00', 'taken'],
    ['c', '2026-12-26', '20:00', 'missed'], ['a', '2026-12-27', '08:00', 'taken']
  ]);
  assert.equal(state.events[3].at, '2026-12-27T05:00:00.000Z');
  assert.deepEqual(state.settings, { sound: true, screen: true, mobile: true, largeText: false, caregiver: true });
  assert.deepEqual(JSON.parse(localStorage.data.get(KEY)), state);
});

test('demo dates stay fixed after the first run', () => {
  const { store, localStorage } = open();
  const first = store.getState();
  assert.deepEqual(open(localStorage, '2026-12-30T12:00:00+03:00').store.getState(), first);
});

test('uses the local calendar day, including month and year boundaries', () => {
  const days = now => {
    const { medicines, events } = open(storage(), now).store.getState();
    return [medicines[0].startDate, events[3].date];
  };
  assert.deepEqual(days('2026-12-27T00:30:00+03:00'), ['2026-12-26', '2026-12-27']); // still 26 December in UTC
  assert.deepEqual(days('2027-01-01T00:30:00+03:00'), ['2026-12-31', '2027-01-01']);
  assert.deepEqual(days('2028-03-01T00:30:00+03:00'), ['2028-02-29', '2028-03-01']);
});

test('saveMedicine adds with a generated string ID and survives a reload', () => {
  const { store, localStorage } = open();
  const one = store.saveMedicine(medicine());
  const two = store.saveMedicine(medicine({ id: '' }));
  assert.ok(typeof one.id === 'string' && one.id);
  assert.notEqual(one.id, two.id);
  assert.deepEqual(open(localStorage).store.getState().medicines.slice(3), [one, two]);
});

test('saveMedicine updates an existing ID in place', () => {
  const { store } = open();
  const saved = store.saveMedicine(medicine({ id: 'b' }));
  const { medicines } = store.getState();
  assert.deepEqual(medicines.map(m => m.id), ['a', 'b', 'c']);
  assert.deepEqual(medicines[1], saved);
});

test('slots are independent of time', () => {
  const { store } = open();
  for (const slot of [1, 2, 3]) assert.equal(store.saveMedicine(medicine({ slot, time: '08:00' })).slot, slot);
});

test('removeMedicine keeps history and ignores unknown IDs', () => {
  const { store } = open();
  const { events } = store.getState();
  store.removeMedicine('a');
  store.removeMedicine('nope');
  assert.deepEqual(store.getState().medicines.map(m => m.id), ['b', 'c']);
  assert.deepEqual(store.getState().events, events);
});

test('an empty medicine list is not refilled with demo data', () => {
  const { store, localStorage } = open();
  for (const id of ['a', 'b', 'c']) store.removeMedicine(id);
  assert.deepEqual(open(localStorage).store.getState().medicines, []);
});

test('dispensed is stored as dispensed, never as taken', () => {
  const { store } = open();
  assert.equal(store.recordDose(doseB()).status, 'dispensed');
  assert.deepEqual(findB(store), [doseB()]);
});

test('dose status only moves forward and never duplicates', () => {
  const allowed = { dispensed: ['missed', 'taken'], missed: ['taken'], taken: [] };
  const statuses = ['dispensed', 'missed', 'taken'];
  for (const from of statuses) {
    for (const to of statuses) {
      const { store } = open();
      const first = store.recordDose(doseB({ status: from }));
      const later = doseB({ status: to, at: '2026-12-27T10:00:00.000Z' });
      const expected = allowed[from].includes(to) ? later : first;
      assert.deepEqual(store.recordDose(later), expected, `${from} -> ${to}`);
      assert.deepEqual(findB(store), [expected], `${from} -> ${to}`);
    }
  }
});

test('a different date or time is a separate dose', () => {
  const { store } = open();
  store.recordDose(doseB());
  store.recordDose(doseB({ time: '18:00' }));
  store.recordDose(doseB({ date: '2026-12-28' }));
  assert.equal(store.getState().events.length, 7);
});

test('recordDose fills at, name and amount, and normalises at to UTC', () => {
  const { store } = open();
  const { medicineId, date, time, status } = doseB();
  assert.deepEqual(store.recordDose({ medicineId, date, time, status }), doseB());
  assert.equal(store.recordDose(doseB({ time: '13:00', at: '2026-12-27T13:00:00+03:00' })).at, '2026-12-27T10:00:00.000Z');
});

test('a tray dose can still be confirmed after its medicine is removed', () => {
  const { store } = open();
  store.recordDose(doseB());
  store.removeMedicine('b');
  const { medicineId, date, time } = doseB();
  const taken = store.recordDose({ medicineId, date, time, status: 'taken' });
  assert.equal(taken.name, 'Demo Tablet B');
  assert.equal(taken.status, 'taken');
});

test('history keeps the name and amount from when the dose was recorded', () => {
  const { store } = open();
  store.recordDose(doseB());
  store.saveMedicine({ ...store.getState().medicines[1], name: 'Renamed', amount: '3 tablets' });
  assert.deepEqual(findB(store), [doseB()]);
});

test('updateSettings merges, returns all settings and persists', () => {
  const { store, localStorage } = open();
  const expected = { sound: false, screen: true, mobile: true, largeText: true, caregiver: true };
  assert.deepEqual(store.updateSettings({ sound: false, largeText: true }), expected);
  assert.deepEqual(open(localStorage).store.getState().settings, expected);
});

test('reset restores and returns the demo data', () => {
  const { store } = open();
  const original = store.getState();
  store.removeMedicine('a');
  store.updateSettings({ sound: false });
  store.recordDose(doseB());
  assert.deepEqual(store.reset(), original);
  assert.deepEqual(store.getState(), original);
});

test('rejects invalid input without changing saved data', () => {
  const { store, localStorage } = open();
  store.getState();
  const before = localStorage.data.get(KEY);
  const calls = [
    ...[null, [], 'x', {}].map(value => () => store.saveMedicine(value)),
    ...[{ id: 5 }, { name: ' ' }, { name: 1 }, { amount: '' }, { time: '24:00' }, { time: '9:30' }, { slot: 0 }, { slot: 4 },
      { slot: '1' }, { repeat: 'weekly' }, { startDate: '2026-02-30' }, { startDate: '27/12/2026' }]
      .map(bad => () => store.saveMedicine(medicine(bad))),
    ...[null, [], 'x', {}].map(value => () => store.recordDose(value)),
    ...[{ medicineId: '' }, { date: '2026-13-01' }, { time: '12:60' }, { status: 'skipped' }, { status: ['taken'] },
      { at: 'yesterday' }, { at: '2026-12-27T12:00:00' }, { at: '2026-02-30T12:00:00Z' }, { name: '' }, { amount: 1 }]
      .map(bad => () => store.recordDose(doseB(bad))),
    () => store.recordDose({ medicineId: 'unknown', date: '2026-12-27', time: '12:00', status: 'taken' }),
    ...[null, [true], { sound: 'yes' }, { sound: undefined }, { volume: true }, { toString: true }]
      .map(value => () => store.updateSettings(value))
  ];
  calls.forEach((call, i) => {
    assert.throws(call, /^TypeError: DoseStore: /, `case ${i}`);
    assert.equal(localStorage.data.get(KEY), before, `case ${i}`);
  });
});

test('unreadable stored data falls back to the demo and is backed up', () => {
  for (const raw of ['{broken', '', 'null', '[]', '42']) {
    const { store, localStorage, warnings } = open(storage({ [KEY]: raw }));
    assert.equal(store.getState().medicines.length, 3, raw);
    assert.equal(localStorage.data.get(BACKUP), raw);
    assert.equal(JSON.parse(localStorage.data.get(KEY)).medicines.length, 3);
    store.getState();
    assert.equal(warnings.length, 1, 'repaired once, not on every read');
  }
});

test('partly damaged data keeps every valid record and a backup', () => {
  const good = medicine({ id: 'x' });
  const raw = JSON.stringify({
    medicines: [good, null, medicine({ id: 'y', slot: 9 })],
    events: [doseB(), doseB({ status: 'taken' }), doseB({ date: 'bad' }), doseB({ time: '18:00', at: undefined })],
    settings: { sound: false, screen: 'no' }
  });
  const { store, localStorage } = open(storage({ [KEY]: raw }));
  assert.deepEqual(store.getState(), {
    medicines: [good],
    events: [doseB({ status: 'taken' })],
    settings: { sound: false, screen: true, mobile: true, largeText: false, caregiver: true }
  });
  assert.equal(localStorage.data.get(BACKUP), raw);
});

const writes = {
  saveMedicine: store => store.saveMedicine(medicine()),
  removeMedicine: store => store.removeMedicine('a'),
  recordDose: store => store.recordDose(doseB()),
  updateSettings: store => store.updateSettings({ sound: false }),
  reset: store => store.reset()
};
for (const [name, write] of Object.entries(writes)) {
  test(`${name} reports a failed write and keeps the previous state`, () => {
    const { store, localStorage } = open();
    store.updateSettings({ largeText: true });
    const raw = localStorage.data.get(KEY);
    const state = store.getState();
    localStorage.failOn = () => true;
    assert.throws(() => write(store), /QuotaExceededError/);
    assert.equal(localStorage.data.get(KEY), raw);
    assert.deepEqual(store.getState(), state);
  });
}

test('damaged data is not overwritten when its backup cannot be saved', () => {
  const { store, localStorage } = open(storage({ [KEY]: '{broken' }));
  localStorage.failOn = key => key === BACKUP;
  assert.equal(store.getState().medicines.length, 3);
  assert.throws(() => store.saveMedicine(medicine()), /QuotaExceededError/);
  assert.equal(localStorage.data.get(KEY), '{broken');
});

test('first run still returns the demo when storage is full', () => {
  const localStorage = storage();
  localStorage.failOn = () => true;
  const { store, warnings } = open(localStorage);
  assert.equal(store.getState().medicines.length, 3);
  assert.equal(warnings.length, 1);
});

test('blocked storage raises an error instead of showing demo data', () => {
  const localStorage = storage();
  localStorage.getItem = () => { throw new Error('SecurityError'); };
  assert.throws(() => open(localStorage).store.getState(), /SecurityError/);
});

test('changing returned or passed objects does not change the store', () => {
  const { store } = open();
  const input = medicine({ id: 'x' });
  const saved = store.saveMedicine(input);
  const before = store.getState();
  const copy = store.getState();
  input.name = saved.name = 'changed';
  copy.medicines.length = 0;
  copy.events[0].status = 'missed';
  store.updateSettings({}).sound = false;
  assert.deepEqual(store.getState(), before);
});
