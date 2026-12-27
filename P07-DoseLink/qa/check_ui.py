"""Run with Python + Playwright and installed Chrome. Uses isolated, disposable browser contexts."""
from pathlib import Path
from datetime import datetime, timedelta
from playwright.sync_api import sync_playwright
import sys

ROOT = Path(__file__).resolve().parents[1]
TARGET = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'index.html'
SHOTS = ROOT / 'guide' / 'screens'
SHOTS.mkdir(parents=True, exist_ok=True)
checks = []
def passed(description):
    checks.append(description)
    print('PASS', description, flush=True)

def exercise(browser, width, height):
    context = browser.new_context(viewport={'width': width, 'height':height}, device_scale_factor=1.5,
                                  timezone_id='Europe/Istanbul', locale='en-US')
    page = context.new_page()
    page.set_default_timeout(3400)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('requestfailed',lambda r:errors.append(r.url))
    page.clock.install(time=datetime.fromisoformat('2026-12-27T11:40:00+03:00'))
    page.goto(TARGET.as_uri())
    def act(s, i=None):
        selector = f'[data-action="{s}"]'
        if i is not None:
            selector+=f'[data-id="{i}"]'
        page.locator(selector).first.click()
    def sees(t):
        page.get_by_text(t, exact=True).first.wait_for(state='visible')
    def shot(name):
        assert page.locator('main').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'), (width,name,'overflow')
        if width==393:
            page.screenshot(path=str(SHOTS/(name+'.png')))
    def enter():
        act('welcome')
        shot('welcome')
        act('login')
        shot('login')
        page.locator('#login button').click()
        sees('Reminder settings')
    shot('splash')
    enter()
    shot('reminders')
    act('test')
    sees('Test reminder')
    page.locator('dialog button').click()
    act('home')
    sees('Hello Firas')
    shot('home')
    if width == 393:
        passed('Opened the demo and tested the reminder preview.')
    act('plan')
    shot('plan')
    act('next')
    sees('3 Jan')
    act('prev')
    act('today')
    act('add')
    page.fill('input[name=name]','Demo Tablet D')
    page.fill('input[name=time]','12:00')
    page.locator('input[value="2"]').check()
    page.locator('#medicine button').click()
    sees('This slot is already scheduled at that time. Change the time or slot.')
    page.fill('input[name=time]','11:41')
    page.select_option('select', 'once')
    page.locator('input[value="3"]').check()
    shot('add')
    page.locator('#medicine button').click()
    sees('Demo Tablet D')
    page.clock.fast_forward(65000)
    sees('Dose due')
    page.locator('dialog button').first.click()
    sees('Scheduled dose')
    if width == 393:
        passed('Rejected a slot collision, saved a one-time dose and triggered an in-app alert using a controlled clock.')
    act('dispense')
    sees('In the tray · Demo')
    shot('ready')
    act('home')
    act('dose','b')
    act('dispense')
    sees('Tray occupied')
    page.locator('dialog button').first.click()
    act('taken')
    sees('Dose marked as taken')
    shot('recorded')
    act('home')
    act('dose','b')
    act('miss')
    act('confirm-miss')
    sees('Dose marked as missed')
    act('plan')
    act('history')
    sees('Dose history')
    shot('history')
    if width == 393:
        passed('Kept release separate from intake, blocked a second occupied-tray release, and recorded taken and missed doses.')
    act('home')
    act('device')
    shot('device')
    act('alerts')
    shot('alerts')
    act('profile')
    shot('profile')
    act('caregiver')
    shot('care')
    sees('67% taken')
    act('review')
    sees('Patient plan')
    assert page.locator('button[data-action=dose]').count()==0
    act('caregiver')
    act('leave-care')
    act('toggle','largeText')
    assert page.locator('html').get_attribute('class')=='large'
    act('reminders')
    act('toggle','sound')
    act('profile')
    page.reload()
    enter()
    assert page.locator('[data-id=sound]').get_attribute('aria-checked')=='false'
    act('home')
    sees('Demo Tablet D')
    if width == 393:
        passed('Verified the caregiver summary and read-only plan. Saved larger text, sound preference and medicine survived reload.')
    act('list')
    page.locator('[data-action=edit]').filter(has_text='Demo Tablet D').click()
    page.fill('input[name=name]','Updated sample')
    page.locator('#medicine button').click()
    sees('Updated sample')
    act('list')
    page.locator('[data-action=edit]').filter(has_text='Updated sample').click()
    act('remove')
    act('confirm-remove')
    assert page.get_by_text('Updated sample',exact=True).count()==0
    act('plan')
    act('history')
    sees('Demo Tablet D')
    act('profile')
    act('reset')
    act('confirm-reset')
    sees('Demo Tablet B')
    act('profile')
    act('logout')
    act('care-login')
    sees('Care overview')
    act('leave-care')
    sees('Sign in')
    if width == 393:
        passed('Edited and removed a medicine without losing history. Reset sample data and opened the caregiver entry point.')
    assert not errors, errors
    passed(f'{width} × {height} viewport completed the flow without horizontal overflow or browser errors.')
    context.close()

def open_home(browser, now):
    context = browser.new_context(viewport={'width':393,'height':852}, timezone_id='Europe/Istanbul', locale='en-US')
    page = context.new_page()
    page.set_default_timeout(3400)
    page.clock.install(time=datetime.fromisoformat(now))
    page.goto(TARGET.as_uri())
    for action in ['welcome','login']:
        page.locator(f'[data-action="{action}"]').first.click()
    page.locator('#login button').click()
    page.locator('[data-action="home"]').first.click()
    return context, page

def time_edit(browser):
    context, page = open_home(browser, '2026-12-27T08:30:00+03:00')
    page.locator('[data-action="list"]').first.click()
    page.locator('[data-action=edit]').filter(has_text='Demo Tablet A').click()
    page.fill('input[name=time]','09:00')
    page.locator('#medicine button').click()
    page.locator('[data-action="home"]').first.click()
    row = page.locator('[data-action="dose"][data-id="a"]').first.inner_text()
    assert '8:00 AM' in row and 'Taken' in row, row
    assert 'Demo Tablet B' in page.locator('.banner').inner_text()
    context.close()
    passed('Changed the time of a dose already taken today. It stayed taken at its original time and was not offered again.')

def keyboard_only(browser):
    context, page = open_home(browser, '2026-12-27T11:40:00+03:00')
    for name in ['View dose','Simulate dispensing','I took it']:
        for _ in range(40):
            page.keyboard.press('Tab')
            if page.evaluate('document.activeElement.innerText || ""').strip() == name:
                break
        else:
            raise AssertionError('Keyboard could not reach ' + name)
        page.keyboard.press('Enter')
    page.get_by_text('Dose marked as taken', exact=True).wait_for(state='visible')
    context.close()
    passed('Released and confirmed a dose using only the keyboard.')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    for width,height in [(393,852),(320,640),(430,932),(1366,768)]:
        exercise(browser,width,height)
    time_edit(browser)
    keyboard_only(browser)
    browser.close()
    version=browser.version
(ROOT / 'qa' / 'results.md').write_text('# DoseLink — mobile UI checks\n\n' +
    f'Run on {datetime.now():%Y-%m-%d} with Chrome {version}, Playwright and isolated sample data. ' +
    'The schedule test advances a controlled clock. These checks cover the local UI only. Hardware, cloud latency and testing with participants remain separate.\n\n' +
    '\n'.join('- PASS — '+x for x in checks)+'\n', encoding='utf-8')
