"""Opens the built app in a real browser, new and with saved data, and fails if the first screen doesn't appear.
All data here is made up. Outside requests are blocked, so this also proves Tally opens without them."""
import functools, http.server, json, sys, threading
from playwright.sync_api import sync_playwright

SAVED = {'v': 2, 'updatedAt': '2026-12-01T10:00:00.000Z', 'profile': {'name': 'Test', 'weekStart': 1}, 'accounts': [{'id': 'chk', 'name': 'Checking', 'kind': 'spend'}],
         'cards': [{'id': 'visa', 'name': 'Visa', 'dueDay': 12}], 'bills': [{'id': 'b1', 'name': 'Rent', 'amount': 1200, 'day': 5}], 'snaps': [{'date': '2026-12-01', 'bal': {'chk': 2500}, 'cards': {'visa': 600}}]}
CASES = {'new phone': None, 'saved data': json.dumps(SAVED), 'damaged list': json.dumps({**SAVED, 'cards': {}, 'txns': [None]}), 'cut-off data': json.dumps(SAVED)[:150]}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='.'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, saved in CASES.items():
        c = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        if saved: c.add_init_script("localStorage.setItem('tally.state.v1', %s)" % json.dumps(saved))
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
        pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        pg.goto('http://127.0.0.1:%d/' % srv.server_port); pg.wait_for_timeout(4000)
        ok = pg.evaluate("() => !document.getElementById('safe') && !document.querySelector('.tp-loading') && document.getElementById('app').innerText.trim().length > 50")
        print(name.ljust(14), 'opens' if ok and not errs else 'FAILED', errs or '')
        if not ok or errs: bad.append(name)
        c.close()
    b.close()
sys.exit('Tally does not open: ' + ', '.join(bad) if bad else 0)
