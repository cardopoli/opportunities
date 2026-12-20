"""Optional local browser smoke test. python tests/subscriptions_browser.py
Requires Python Playwright and Chromium (CHROMIUM_PATH may point to a system binary).
All subscription APIs and Turnstile are mocked; never contacts the production Worker.
"""
import os
import re
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
TOKEN = 'a' * 32 + '.9999999999.' + 'b' * 40
PROFILE = dict(name='You', skills=['photobook'], breadth=1, based=['UK'], **{'as':'both'},
               stage='any', kinds=['grant'], free_only=True, exclude=['architecture'])
ENDPOINT = 'https://opportunities.cardopoli.workers.dev/api/'
CONSENT = 'Email me my Opportunities matches every Monday. I can unsubscribe at any time.'
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

def run(browser, origin, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 900})
    page = ctx.new_page()
    requests, errors = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    settings = {'open': False, 'owner': False, 'request_reason': None, 'manage_failure': False, 'key': False}
    def document(route):
        body = (ROOT / 'index.html').read_text()
        key = 'mock-public-key' if settings['key'] else ''
        body = re.sub(r'(name="opportunities-turnstile-sitekey" content=")[^"]*(")', lambda m: m[1] + key + m[2], body)
        route.fulfill(status=200, content_type='text/html', body=body)
    page.route(re.compile(re.escape(origin) + r'/($|\?)'), document)
    def api(route):
        if route.request.method == 'OPTIONS':
            route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'})
            return
        path = route.request.url.split('/api/')[-1]
        body = route.request.post_data_json
        requests.append((path, body))
        status, response = 200, {'ok': True}
        if path == 'status':
            response['open'] = settings['open'] and (not settings['owner'] or body.get('preview') is True)
        elif path == 'code':
            assert body['consent'] is True and body['turnstile'] == 'mock-verification'
            assert body['profile']['skills']
            assert body['email'] == 'test@example.test'
            if settings['request_reason']:
                status, response = 429 if settings['request_reason'] == 'rate-limited' else 503, {'ok':False,'reason':settings['request_reason']}
            else:
                response['challenge'] = 'mock-challenge'
        elif path == 'confirm':
            assert body['challenge'] == 'mock-challenge'
            if body['code'] == '123456':
                response['manage'] = TOKEN
            else:
                status, response = 400, {'ok':False,'reason':'invalid-or-expired'}
        elif path == 'profile/get':
            assert body['t'] == TOKEN
            if settings['manage_failure']:
                status, response = 400, {'ok':False,'reason':'invalid-or-expired'}
            else:
                response.update(email='te…@example.test', profile=PROFILE)
        elif path == 'profile':
            assert body['t'] == TOKEN and 'photobook' in body['profile']['skills']
            assert 'SI' in body['profile']['based']
            assert body['profile']['kinds'] == ['grant'] and body['profile']['free_only'] is True
            assert body['profile']['exclude'] == ['architecture']
        else:
            raise AssertionError(f'Unexpected API: {path}')
        route.fulfill(status=status, json=response, headers={'Access-Control-Allow-Origin':'*'})
    page.route(ENDPOINT + '**', api)
    page.route('https://challenges.cloudflare.com/**', lambda route: route.fulfill(content_type='application/javascript', body="""
      window.turnstile = {render(host, cfg) {
        if (cfg.action !== 'email-login') throw Error('wrong action');
        const b = document.createElement('button'); b.type='button'; b.textContent='Mock verification';
        b.onclick=()=>cfg.callback('mock-verification'); host.append(b);
        window.mockConfig=cfg; return 'mock-widget';
      }, reset() { /* the browser test completes verification again */ }};
    """))
    page.goto(origin + '/')
    expect(page.locator('#setup')).to_be_visible()
    page.get_by_role('button', name='Photography & art direction', exact=True).click()
    expect(page.locator('#leads-wrap')).to_be_visible()
    expect(page.locator('#subscribe')).to_be_hidden()
    assert [p for p,_ in requests] == ['status']
    assert not page.evaluate('Boolean(window.turnstile)')
    # A missing production site key cannot initiate an email.
    settings['open'], settings['owner'] = True, True
    page.reload()
    expect(page.locator('#subscribe')).to_be_hidden()
    page.goto(origin + '/?test=1')
    expect(page.locator('#subscribe')).to_be_visible()
    page.locator('#sub-email').fill('test@example.test')
    page.locator('#sub-consent').check()
    page.locator('#sub-send').click()
    expect(page.locator('#sub-feedback')).to_contain_text('verification is not ready')
    assert not any(path == 'code' for path,_ in requests)
    # Open status and an installed public key enable the real interface.
    settings['key'] = True
    page.reload()
    expect(page.locator('#subscribe')).to_be_visible()
    expect(page.locator('#sub-consent')).not_to_be_checked()
    expect(page.get_by_text(CONSENT, exact=True)).to_be_visible()
    assert not page.evaluate('Boolean(window.turnstile)')
    expect(page.locator('#sub-email')).to_be_visible()
    page.locator('#sub-email').fill('Test@example.test')
    page.locator('#sub-consent').check()
    page.get_by_role('button', name='Mock verification').click()
    settings['request_reason'] = 'rate-limited'
    page.locator('#sub-send').click()
    expect(page.locator('#sub-feedback')).to_contain_text('Too many requests')
    expect(page.locator('#sub-email')).to_have_value('Test@example.test')
    settings['request_reason'] = None
    page.get_by_role('button', name='Mock verification').click()
    page.locator('#sub-send').click()
    expect(page.locator('#sub-code')).to_be_focused()
    page.locator('#sub-code').fill('000000')
    page.locator('#sub-confirm-button').click()
    expect(page.locator('#sub-feedback')).to_contain_text('incorrect or has expired')
    page.locator('#sub-code').fill('123456')
    page.locator('#sub-confirm-button').click()
    expect(page.locator('#sub-done')).to_be_visible()
    expect(page.locator('#sub-email')).to_have_value('')
    expect(page.locator('#sub-code')).to_have_value('')
    before = page.evaluate('JSON.stringify(localStorage)')
    page.locator('#sub-manage').click()
    expect(page.locator('#manage-email')).to_contain_text('te…@example.test')
    slovenia = page.locator('#m-based').get_by_role('button', name='Slovenia', exact=True)
    slovenia.focus()
    page.keyboard.press('Space')
    expect(slovenia).to_have_attribute('aria-pressed', 'true')
    expect(slovenia).to_be_focused()
    page.locator('#manage-save').click()
    expect(page.locator('#manage-save-feedback')).to_contain_text('Email profile saved')
    assert page.evaluate('JSON.stringify(localStorage)') == before
    assert not any(secret in before for secret in [TOKEN, 'test@example.test', 'mock-challenge'])
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#manage-exit').click()
    expect(page.locator('#leads-wrap')).to_be_visible()
    # Emailed management links remain usable while sign-up is closed.
    settings['open'] = False
    page.goto(origin + '/?manage-check=1#manage=' + TOKEN)
    expect(page.locator('#manage-form')).to_be_visible()
    expect(page.locator('#subscribe')).to_be_hidden()
    assert '#manage=' not in page.url
    settings['manage_failure'] = True
    page.goto(origin + '/?manage-check=1#manage=' + TOKEN)
    expect(page.locator('#manage-feedback')).to_contain_text('invalid or has expired')
    expect(page.locator('#manage-form')).to_be_hidden()
    page.get_by_role('button', name='Back to opportunities').click()
    # Malformed link does not reach the Worker.
    before_requests = len(requests)
    page.goto(origin + '/?manage-check=1#manage=bad')
    expect(page.locator('#manage-feedback')).to_contain_text('invalid or has expired')
    assert len(requests) == before_requests
    # The cap can close between status and submitting. No code field is displayed.
    settings['open'], settings['owner'], settings['request_reason'] = True, False, 'full'
    page.goto(origin + '/')
    expect(page.locator('#subscribe')).to_be_visible()
    page.locator('#sub-email').fill('test@example.test')
    page.locator('#sub-consent').check()
    page.get_by_role('button', name='Mock verification').click()
    page.locator('#sub-send').click()
    expect(page.locator('#sub-closed')).to_be_visible()
    expect(page.locator('#sub-confirm')).to_be_hidden()
    assert not errors, errors
    ctx.close()

if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            launch = {'executable_path': os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}
            browser = p.chromium.launch(**launch)
            for width in (1440, 390, 320):
                run(browser, f'http://127.0.0.1:{server.server_port}', width)
                print(f'Subscription and management browser journeys passed at {width}px')
            browser.close()
    finally:
        server.shutdown()
