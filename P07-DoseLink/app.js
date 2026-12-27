'use strict';

const view = document.querySelector('#view');
const tabs = document.querySelector('#tabs');
const modal = document.querySelector('#modal');
const message = document.querySelector('#message');
const store = window.DoseStore;
const pad = n => String(n).padStart(2, '0');
function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
}
function offset(date, days) {
  const value = new Date(date + 'T12:00:00');
  value.setDate(value.getDate() + days);
  return dayKey(value);
}
const timeLabel = time => `${Number(time.slice(0,2)) % 12 || 12}:${time.slice(3)} ${Number(time.slice(0,2)) < 12 ? 'AM' : 'PM'}`;
const dateLabel = (date, options = { day:'numeric', month:'short' }) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en-GB', options);
const dayName = date => date === dayKey() ? 'Today' : date === offset(dayKey(), -1) ? 'Yesterday' : dateLabel(date);
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

let screen = 'splash';
let date = dayKey();
let selectedId = '';
let selectedDate = date;
let editId = '';
let reminderReturn = 'home';
let user = 'Firas';
let signedIn = false;
let state;
let toastTimer;
let soundContext;
let lastReminder = '';
const icon = name => `<i aria-hidden="true" class="icon icon-${name}"></i>`;
const tile = name => `<span class="tile">${icon(name)}</span>`;
const button = (label, action, style = 'primary', id = '', on = '') =>
  `<button type="button" class="${style}" data-action="${action}" data-id="${escapeText(id)}" data-date="${on}">${label}</button>`;
const heading = (title, back) =>
  `<div class="heading">${back ? `<button type="button" class="round" aria-label="Back" data-action="${back}">${icon('back')}</button>` : ''}<h1>${title}</h1></div>`;
const tag = (text, tone = '') => `<span class="tag ${tone}">${escapeText(text)}</span>`;
const empty = text => `<p class="empty surface">${text}</p>`;

function item(symbol, title, subtitle, action = '', end = '', id = '', on = '') {
  const el = action ? 'button' : 'div';
  const attrs = action ? `type="button" data-action="${action}" data-id="${escapeText(id)}" data-date="${on}"` : '';
  return `<${el} class="item" ${attrs}>
    ${tile(symbol)}<span class="copy"><b>${escapeText(title)}</b>
    ${subtitle ? `<small>${escapeText(subtitle)}</small>` : ''}</span>${end}
  </${el}>`;
}
function toggle(key, title, subtitle, symbol) {
  const on = state.settings[key];
  return `<button type="button" role="switch" aria-checked="${on}" class="item" data-action="toggle" data-id="${key}">
    ${tile(symbol)}<span class="copy"><b>${title}</b><small>${subtitle}</small></span>
    <span class="switch" aria-hidden="true"></span></button>`;
}
function toast(text) {
  clearTimeout(toastTimer);
  message.textContent = text;
  toastTimer = setTimeout(() => { message.textContent = ''; }, 3500);
}
function ask(title, text, actions) {
  modal.innerHTML = `<h2 id="dialog-title">${escapeText(title)}</h2><p>${escapeText(text)}</p>${actions}`;
  if (!modal.open) modal.showModal();
}

function navigation() {
  const current = ({dose:'home', recorded:'home', list:'plan', history:'plan', caregiver:'profile', device:'profile'})[screen] || screen;
  const links = [['home','Home'],['plan','Plan'],['add','Add medicine'],['alerts','Alerts'],['profile','Profile']];
  return `<nav aria-label="Main">${links.map(([key,label]) =>
    `<button type="button" class="${key}" data-action="${key}" aria-label="${label}" ${current === key ? 'aria-current="page"' : ''}>
    <span>${icon(key === 'add' ? 'plus' : key)}</span>${key === 'add' ? '' : label}</button>`).join('')}</nav>`;
}
function schedule(on) {
  return state.medicines.filter(m => m.startDate === on || (m.repeat === 'daily' && m.startDate < on))
    .sort((a,b) => a.time.localeCompare(b.time) || a.slot - b.slot);
}
function eventFor(m, on = dayKey()) {
  // One dose per day: ignore the time, or editing it would offer a recorded dose again.
  // Older data can hold two records for a day; the one still in the tray must stay reachable.
  const events = state.events.filter(e => e.medicineId === m.id && e.date === on);
  return events.find(e => e.status === 'dispensed') || events[0];
}
function pending() {
  return schedule(dayKey()).filter(m => !['taken','missed'].includes(eventFor(m)?.status));
}
function doseOn(id, on) {
  const m = state.medicines.find(m => m.id === id);
  const event = eventFor({id}, on);
  if (event) return {...m, id, date:on, time:event.time, name:event.name, amount:event.amount};
  return m && schedule(on).includes(m) ? {...m, date:on} : undefined;
}
function trayDose() {
  // A released dose stays in the tray until it is resolved, even after midnight.
  const event = state.events.find(e => e.status === 'dispensed');
  return event && doseOn(event.medicineId, event.date);
}
function nextDose() {
  const next = pending()[0];
  return trayDose() || (next && {...next, date:dayKey()});
}
const slotLabel = m => m.slot ? `Slot ${m.slot}` : 'Removed medicine';
const whenLabel = m => (m.date === dayKey() ? '' : dayName(m.date) + ' · ') + timeLabel(m.time);
function doseRow(m, on, editable = false) {
  const event = eventFor(m, on);
  const status = event?.status;
  const time = editable || !event ? m.time : event.time;
  const current = on === dayKey();
  const next = nextDose();
  let text = current && m.id === next?.id && next.date === on ? 'Next' : 'Later';
  if (!current) text = on < dayKey() ? 'No record' : 'Planned';
  const label = {taken:'Taken', missed:'Missed', dispensed:'In tray'}[status] || text;
  const symbol = status === 'taken' ? 'check' : status === 'missed' ? 'warn' : 'med';
  const action = editable ? 'edit' : current || status === 'dispensed' ? 'dose' : '';
  return item(symbol, m.name, `${timeLabel(time)} · ${m.amount} · ${slotLabel(m)}`, action,
    editable ? tag('Edit') : tag(label, status === 'dispensed' ? 'ready' : status), m.id, on);
}
function doseList(on) {
  const meds = schedule(on);
  return meds.length ? `<div class="stack">${meds.map(m=>doseRow(m,on)).join('')}</div>` : empty('No doses scheduled for this day.');
}
function byRecent() {
  return [...state.events].sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
}
function historyRows(events) {
  return events.length ? `<div class="stack">${events.map(e =>
    item(e.status === 'missed' ? 'warn' : 'history', e.name, `${dayName(e.date)} · ${timeLabel(e.time)} · ${e.amount}`, '',
      tag({taken:'Taken',missed:'Missed',dispensed:'Dispensed'}[e.status], e.status))
  ).join('')}</div>` : empty('No dose records yet.');
}

function splash() {
  return `<div class="flow"><div class="intro">${tile('pill')}<h1>DoseLink</h1><p>Smart Medication Dispenser</p></div>
    ${button('Get started','welcome')}</div>`;
}
function welcome() {
  return `<div class="flow"><div class="intro">${tile('device')}
    <h1>Your medicine, on time</h1><p>See your next dose, get reminded, and track what you took.</p>
    <div class="features">${[['plan','Plan doses'],['alerts','Reminders'],['check','Confirm intake']].map(([i,label]) =>
      `<div class="surface">${icon(i)}${label}</div>`).join('')}</div></div>
    ${button('Continue to sign in','login')}</div>`;
}
function login() {
  return `<div class="flow"><div class="login"><div class="brand">DoseLink</div>
    <h1>Sign in</h1><p>Open the demo on this device.</p>
    <form id="login"><label>Display name<input required name="name" value="${escapeText(user)}" maxlength="32" autocomplete="off"></label>
    <button class="primary" type="submit">Continue as patient</button></form>
    ${state.settings.caregiver ? button('View as caregiver','care-login','secondary') : ''}
    <p class="note">Local demo · Shared sample records. Use a nickname and sample data only.</p>
  </div></div>`;
}
function reminders() {
  const next = nextDose();
  return `<div class="flow"><div><h1>Reminder settings</h1><p>Choose how DoseLink gets your attention.</p>
    <div class="stack space">
      ${toggle('sound','Device sound','Play a chime in this demo.','alerts')}
      ${toggle('screen','Device screen','Show a simulated dispenser alert.','device')}
      ${toggle('mobile','Mobile reminders','Show a reminder while the app is open.','med')}
    </div><h2>Reminder preview</h2>
    ${item('alerts', 'Your dose is ready', next ? `${next.name} · ${next.amount}` : 'Example dose · 1 tablet')}
    ${button('Test reminder','test','secondary')}
    <p>Keep DoseLink open for scheduled demo alerts.</p></div>
    ${button('Done',reminderReturn)}</div>`;
}
function home() {
  const next = nextDose();
  const doses = schedule(dayKey());
  const inTray = next && eventFor(next, next.date)?.status === 'dispensed';
  return `<div class="space"><h1>Hello ${escapeText(user)}</h1>
    <p class="location">${icon('pin')} Istanbul Okan University</p></div>
    <section class="banner"><div><small>${inTray ? 'In the tray' + (next.date === dayKey() ? '' : ' · ' + dayName(next.date)) : next ? 'Next dose' : 'Today'}</small>
      <div class="big">${next ? timeLabel(next.time) : doses.length ? 'Day complete' : 'No doses'}</div>
      <p>${next ? escapeText(next.name + ' · ' + next.amount) : doses.length ? 'All scheduled doses have a record.' : 'Add a medicine to start.'}</p></div>
      ${next ? button('View dose','dose','secondary',next.id,next.date) : doses.length ? button('History','history','secondary') : button('Add','add','secondary')}</section>
    <div class="pair section-head"><h2>Today’s plan</h2>${button('All medicines','list','text-link')}</div>
    ${doseList(dayKey())}
    <div class="space">${item('device','Dispenser simulator','P07-029 · Three slots','device',tag('Demo'))}</div>`;
}
function plan() {
  const monday = offset(date, -((new Date(date+'T12:00:00').getDay()+6)%7));
  const days = Array.from({length:7}, (_,i) => offset(monday, i));
  return `<h1>Medication plan</h1>
    <div class="pair section-head"><button class="round" data-action="prev" aria-label="Previous week">‹</button>
      <button data-action="today" class="text-link" aria-label="Return to today">${dateLabel(date,{weekday:'long',month:'short',day:'numeric'})}</button>
      <button class="round" data-action="next" aria-label="Next week">›</button></div>
    <div class="week">${days.map(d=>`<button class="${date===d?'active':''} ${d===dayKey()?'today':''}" data-action="day" data-id="${d}" aria-label="${d}" aria-pressed="${d===date}"><small>${dateLabel(d,{weekday:'narrow'})}</small><b>${Number(d.slice(-2))}</b></button>`).join('')}</div>
    <div class="pair section-head"><h2>${dayName(date)}</h2>${button('All medicines','list','text-link')}</div>
    ${doseList(date)}
    <div class="pair section-head"><h2>Recent history</h2>${button('See all','history','text-link')}</div>
    ${historyRows(byRecent().slice(0,3))}`;
}
function medicines() {
  return `${heading('All medicines','plan')}<div class="stack">
    ${state.medicines.length ? state.medicines.map(m=>doseRow(m, dayKey(), true)).join('') : empty('No medicines saved.')}
    </div>${button('Add medicine','add')}`;
}
function medicineForm() {
  const m = state.medicines.find(m=>m.id===editId) || {name:'',amount:'1 tablet',time:'12:00',startDate:dayKey(),repeat:'daily',slot:1};
  return `${heading(editId ? 'Edit medicine' : 'Add medicine',editId ? 'list':'home')}
    <form id="medicine">
    <label>Medicine name<input name="name" required maxlength="60" placeholder="e.g. Demo Tablet B" value="${escapeText(m.name)}"></label>
    <div class="fields"><label>Amount<input name="amount" required maxlength="35" value="${escapeText(m.amount)}"></label>
    <label>Time<input type="time" name="time" required value="${m.time}"></label></div>
    <div class="fields"><label>Repeat<select name="repeat"><option value="daily">Every day</option><option value="once" ${m.repeat==='once'?'selected':''}>Once</option></select></label>
    <label>Start date<input type="date" name="startDate" value="${m.startDate}" required></label></div>
    <fieldset><legend>Dispenser slot</legend><div class="slots">${[1,2,3].map(n=>`<label><input type="radio" name="slot" value="${n}" ${m.slot===n?'checked':''}><span>Slot ${n}</span></label>`).join('')}</div></fieldset>
    <p class="note">${icon('device')} This plan is saved on this device for the demo.</p>
    <p class="error" role="alert"></p><button class="primary" type="submit">${editId?'Save changes':'Save medicine'}</button></form>
    ${editId ? button('Remove medicine','remove','plain delete',editId) : ''}`;
}

function dose() {
  const m = doseOn(selectedId, selectedDate);
  if (!m) return heading('Dose no longer scheduled','home');
  const status = eventFor(m, m.date)?.status;
  if (status === 'taken' || status === 'missed') return recorded();
  const ready = status === 'dispensed';
  return `${heading(ready?'Dose ready':'Scheduled dose','home')}
    <section class="surface summary">${tile('med')}<h2>${escapeText(m.name)}</h2>
    <p>${escapeText(m.amount)} · ${slotLabel(m)} · ${whenLabel(m)}</p>
    ${ready?tag('In the tray · Demo','ready'):tag('Scheduled')}</section>
    <p class="space">${ready?'Confirm only after taking the dose.':'Preview a release from the three-slot dispenser simulator.'}</p>
    ${ready?button('I took it','taken'):button('Simulate dispensing','dispense')}
    ${button('Mark as missed','miss','plain')}
    <div class="stack space">
    ${item('device',ready?'Release simulated':'Waiting for release',`${slotLabel(m)} · P07-029`)}
    ${item('history','Intake confirmation',ready?'Waiting for you to confirm':'No confirmation yet')}</div>`;
}
function recorded() {
  const m = doseOn(selectedId, selectedDate);
  const event = m && eventFor(m, m.date);
  if (!event) return heading('Record unavailable','home');
  const taken = event.status==='taken';
  const next = nextDose();
  const count = schedule(dayKey()).filter(d=>eventFor(d)?.status==='taken').length;
  return `<h1>Dose recorded</h1><p>${new Date(event.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})} · Today</p>
    <section class="space success ${taken?'':'missed'}">${tile(taken?'check':'warn')}
    <h2>Dose marked as ${taken?'taken':'missed'}</h2><p>${escapeText(m.name)} · ${escapeText(m.amount)}${m.date===dayKey()?'':' · '+whenLabel(m)}</p>
    <p>Saved to your dose history.</p></section>
    <h2>Next up</h2><div class="stack">${next?doseRow(next,next.date):empty('No remaining doses today.')}
    ${item('history','Today’s intake',`${count} of ${schedule(dayKey()).length} taken`,'history')}</div>
    ${button('Back to Home','home','secondary')}`;
}
function alerts() {
  const notices = pending().map(m => {
    const ready = eventFor(m)?.status==='dispensed';
    const due = new Date(dayKey()+'T'+m.time) <= new Date();
    return item('alerts', ready?'Your dose is ready':due?'Dose due':'Upcoming reminder',
      `${timeLabel(m.time)} · ${m.name}`,'dose',tag(ready?'In tray':'View',ready?'ready':''),m.id);
  });
  const tray = trayDose();
  if (tray && tray.date !== dayKey()) {
    notices.unshift(item('alerts','Your dose is ready',`${whenLabel(tray)} · ${tray.name}`,'dose',tag('In tray','ready'),tray.id,tray.date));
  }
  return `<h1>Alerts</h1><p>Dose and dispenser updates</p><h2>Today</h2>
    <div class="stack">${notices.join('') || empty('No pending doses today.')}</div>
    <h2>Recent activity</h2>${historyRows(byRecent().slice(0,3))}
    <div class="space">${item('alerts','Notification settings','Sound, display and mobile reminders','reminders')}</div>`;
}
function profile() {
  return `${heading('Profile')}<div class="row surface"><span class="avatar">${escapeText(user[0]?.toUpperCase())}</span>
    <span class="copy"><b>${escapeText(user)}</b><small>Istanbul Okan University</small></span></div>
    <h2>Dispenser</h2>${item('device','P07-029','Three-slot simulator','device',tag('Demo'))}
    <h2>Preferences</h2><div class="stack">
    ${item('alerts','Reminders','Sound, screen and mobile','reminders')}
    ${toggle('largeText','Larger text','Increase the reading size.','profile')}
    ${toggle('caregiver','Caregiver view','Show the local care overview.','profile')}
    ${state.settings.caregiver?item('history','Care overview','Review the weekly summary','caregiver'):''}
    </div>${button('Sign out','logout','secondary')}${button('Reset demo data','reset','plain')}`;
}
function caregiver() {
  if (!state.settings.caregiver) return heading('Caregiver view is off','profile');
  const recent = byRecent().filter(e=>e.date>=offset(dayKey(),-6) && e.date<=dayKey());
  const resolved = recent.filter(e=>['taken','missed'].includes(e.status));
  const count = resolved.filter(e=>e.status==='taken').length;
  const missed = resolved.filter(e=>e.status==='missed');
  const percent = resolved.length ? Math.round(count/resolved.length*100)+'%' : '—';
  const next = nextDose();
  return `<h1>Care overview</h1><p>${escapeText(user)} · Local demo</p>
    <section class="banner space"><div><small>Last 7 days</small><div class="big">${percent} taken</div>
    <p>${count} taken · ${missed.length} missed</p></div></section>
    <h2>Needs attention</h2>${missed.length ? historyRows(missed) : empty('No missed doses recorded.')}
    <h2>Patient plan</h2>${next?item('med',next.name,`${whenLabel(next)} · ${next.amount}`,'',tag('Next')):empty('No remaining doses today.')}
    ${button('Review plan','review','secondary')}${button('Back','leave-care','plain')}`;
}
function device() {
  const next = nextDose();
  const released = next && eventFor(next, next.date)?.status==='dispensed';
  return `${heading('Dispenser simulator','home')}<section class="banner">
    <div><small>P07-029 · Simulated screen</small>
    <div class="big">${next?timeLabel(next.time):'Standby'}</div>
    <p>${next?escapeText(next.name)+' · '+slotLabel(next):'No pending dose today'}</p></div>${icon('pill')}</section>
    <h2>Compartments</h2><div class="features">${[1,2,3].map(n=>
      `<div class="surface ${n===next?.slot?'ready':''}">${icon('med')}<b>Slot ${n}</b>${n===next?.slot?(released?'Released':'Selected'):'Standby'}</div>`).join('')}</div>
    <p class="note">This simulator records local events. It does not operate hardware.</p>
    ${next?button(released?'View dose':'Simulate dispensing',released?'dose':'dispense','primary',next.id,next.date):''}
    ${button('Test reminder','test','secondary')}`;
}
let observer = false;
const screens = {
  splash, welcome, login, reminders, home, plan, list:medicines, add:medicineForm,
  alerts, profile, caregiver, dose, recorded, device,
  history:()=>heading('Dose history','plan')+historyRows(byRecent()),
  review:()=>heading('Patient plan','caregiver') + doseList(dayKey()).replaceAll('data-action="dose"', 'disabled') +
    '<h2>Dose history</h2>' + historyRows(byRecent())
};
function show(target, keepScroll=false) {
  if (!Object.hasOwn(screens,target)) return;
  state = store.getState();
  const top = keepScroll ? view.scrollTop : 0;
  screen = target;
  document.documentElement.classList.toggle('large',state.settings.largeText);
  document.querySelector('#phone').classList.toggle('dark',screen==='splash');
  message.textContent = '';
  view.innerHTML = screens[screen]();
  tabs.innerHTML = ['splash','welcome','login','reminders','review','caregiver'].includes(screen) ? '' : navigation();
  view.scrollTop = top;
  if (!keepScroll) view.focus({preventScroll:true});
  document.title = (view.querySelector('h1')?.textContent || 'P07') + ' · DoseLink';
}

function record(id, status, on) {
  state = store.getState();
  const m = doseOn(id, on);
  if (!m) return show('home');
  selectedId = id;
  selectedDate = on;
  const old = eventFor(m, on)?.status;
  if (old==='taken' || old==='missed') return show('home');
  if (status==='taken' && old!=='dispensed') return show('dose');
  if (status==='dispensed') {
    const other = trayDose();
    if (other && (other.id!==id || other.date!==on)) return ask('Tray occupied','Resolve the previous simulated release first.',button('View dose','dose','primary',other.id,other.date)+button('Cancel','close','plain'));
  }
  store.recordDose({medicineId:m.id,date:on,time:m.time,status,at:new Date().toISOString(),name:m.name,amount:m.amount});
  show(status==='dispensed' ? 'dose':'recorded');
  if (status==='dispensed' && state.settings.sound) chime();
}

function enableSound() {
  if (!window.AudioContext) return;
  if (!soundContext) soundContext = new AudioContext();
  if (soundContext.state==='suspended') soundContext.resume().catch(()=>{});
}
function chime() {
  if (!soundContext || soundContext.state!=='running') return;
  const tone = soundContext.createOscillator();
  const gain = soundContext.createGain();
  const now = soundContext.currentTime;
  tone.frequency.value = 660;
  gain.gain.setValueAtTime(0.001,now);
  gain.gain.exponentialRampToValueAtTime(0.12,now+0.02);
  gain.gain.exponentialRampToValueAtTime(0.001,now+0.5);
  tone.connect(gain).connect(soundContext.destination);
  tone.start(); tone.stop(now+0.51);
}
function reminder(m, test=false) {
  const {sound,screen:display,mobile} = state.settings;
  if (sound) chime();
  if (!display && !mobile) {
    if (test) toast(sound ? 'Sound preview played.' : 'All demo reminders are off.');
    return;
  }
  const title = test ? 'Test reminder' : 'Dose due';
  const body = [display ? `Dispenser · ${slotLabel(m)}` : '', mobile ? `${m.name} · ${m.amount} at ${timeLabel(m.time)}` : ''].filter(Boolean).join(' — ');
  ask(title,body,test ? button('Done','close') : button('View dose','dose','primary',m.id)+button('Dismiss','close','secondary'));
}
let lastDay = dayKey();
function checkTime() {
  if (!signedIn || observer || modal.open) return;
  const now = new Date();
  const today = dayKey(now);
  if (lastDay!==today) {
    lastDay=today;
    date=today;
    if (screen!=='add') show('home');
  }
  state=store.getState();
  const time=pad(now.getHours())+':'+pad(now.getMinutes());
  const due = pending().find(m=>m.time===time && !eventFor(m));
  if (!due) return;
  const key = today+time+due.id;
  if (lastReminder===key) return;
  lastReminder=key;
  reminder(due);
}

function run(action, id, on) {
  if (modal.open) modal.close();
  switch(action) {
    case 'close': return;
    case 'login':
    case 'logout': signedIn=false; observer=false; return show('login');
    case 'care-login': observer=true; return show('caregiver');
    case 'leave-care': return show(observer?'login':'profile');
    case 'plan': date=dayKey(); return show('plan');
    case 'add': editId=''; return show('add');
    case 'edit': editId=id; return show('add');
    case 'dose': selectedId=id; selectedDate=on || dayKey(); return show('dose');
    case 'dispense': return record(id || selectedId,'dispensed',dayKey());
    case 'taken': return record(selectedId,'taken',selectedDate);
    case 'miss': return ask('Mark as missed?', 'This dose will appear as missed in your history.',
      button('Mark as missed','confirm-miss','danger')+button('Cancel','close','secondary'));
    case 'confirm-miss': return record(selectedId,'missed',selectedDate);
    case 'today': date=dayKey(); return show('plan');
    case 'day': date=id; return show('plan');
    case 'prev':
    case 'next': date=offset(date,action==='prev'?-7:7); return show('plan');
    case 'reminders': reminderReturn=screen; return show('reminders');
    case 'toggle':
      store.updateSettings({[id]:!state.settings[id]});
      show(screen,true);
      view.querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true});
      return;
    case 'test': return reminder(nextDose() || {name:'Demo Tablet',amount:'1 tablet',slot:1,time:'12:00'},true);
    case 'remove': return ask('Remove medicine?','Your previous dose records will stay in history.',
      button('Remove','confirm-remove','danger',id)+button('Cancel','close','secondary'));
    case 'confirm-remove':
      if (state.events.some(e=>e.medicineId===id && e.status==='dispensed')) return toast('Resolve the dose in the tray first.');
      store.removeMedicine(id); show('list'); return toast('Medicine removed.');
    case 'reset': return ask('Reset demo data?','This replaces local medicines, history and settings with the original examples.',
      button('Reset','confirm-reset','danger')+button('Cancel','close','secondary'));
    case 'confirm-reset':
      store.reset(); user='Firas'; lastReminder=''; show('home'); return toast('Demo data restored.');
    default: return show(action);
  }
}
function removedToday(name) {
  // Adding a removed medicine again keeps its ID, or today's recorded dose would be offered again.
  const plain = value => value.trim().replace(/\s+/g,' ').toLowerCase();
  return state.events.find(e=>e.date===dayKey() && plain(e.name)===plain(name) &&
    !state.medicines.some(m=>m.id===e.medicineId));
}
function saveMedicine(form) {
  const inputs = Object.fromEntries(new FormData(form));
  const m = {...inputs,name:inputs.name.trim(),amount:inputs.amount.trim(),slot:Number(inputs.slot)};
  if (editId) m.id=editId;
  if (!m.name || !m.amount) throw new Error('Enter the medicine name and amount.');
  if (m.repeat==='once' && m.startDate<dayKey()) throw new Error('Choose today or a future date for a one-time dose.');
  state=store.getState();
  if (editId && state.events.some(e=>e.medicineId===editId && e.status==='dispensed')) {
    throw new Error('Resolve the dose in the tray before editing.');
  }
  const conflict=state.medicines.some(other=>{
    if (other.id===editId || other.time!==m.time || other.slot!==m.slot) return false;
    if (other.startDate===m.startDate) return true;
    return other.startDate<m.startDate ? other.repeat==='daily' : m.repeat==='daily';
  });
  if (conflict) throw new Error('This slot is already scheduled at that time. Change the time or slot.');
  const earlier = editId ? undefined : removedToday(m.name);
  if (earlier) m.id=earlier.medicineId;
  store.saveMedicine(m);
  date = m.startDate > dayKey() ? m.startDate : dayKey();
  show('plan');
  toast(earlier ? 'Medicine saved. Its name matches a removed medicine, so today’s dose is already recorded.' : 'Medicine saved.');
}
const storageFull = error => ['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name);
const fullText = 'Nothing was saved because this browser’s storage is full. Free up some space, then try again.';
document.addEventListener('click', event=>{
  const control = event.target.closest('[data-action]');
  if (!control) return;
  try {
    enableSound();
    run(control.dataset.action, control.dataset.id || '', control.dataset.date);
  } catch (error) {
    if (storageFull(error)) return ask('Not saved',fullText,button('OK','close'));
    toast(error.message || 'Could not save changes. Please retry.');
  }
});
document.addEventListener('input',event=>{
  const warning = event.target.form?.querySelector('.error');
  if (warning) warning.textContent='';
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  const form = event.target;
  try {
    enableSound();
    if (form.id==='login') {
      const name = form.elements.name.value.trim();
      if (!name) return toast('Enter a display name.');
      user=name; signedIn=true; observer=false; reminderReturn='home'; show('reminders');
    } else if (form.id==='medicine') saveMedicine(form);
  } catch (error) {
    const warning = form.querySelector('.error');
    if (warning) warning.textContent=storageFull(error) ? fullText : error.message;
    else toast(error.message);
  }
});

if (store) {
  show('splash');
  setInterval(checkTime,5000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) checkTime();});
} else {
  view.innerHTML='<h1>DoseLink</h1><p>Missing data/store.js. Extract the complete project folder and open index.html again.</p>';
}
