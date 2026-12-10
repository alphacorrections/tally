"""Builds index.html and version.json from the files in src/.

    python3 build.py           write index.html and version.json
    python3 build.py --check   fail if index.html doesn't match src/ (used by the check workflow)

Edit src/, never index.html: index.html is overwritten on every build.
Release steps: bump APP_VERSION in src/app1.js, write the release note in src/NOTE.txt, build, commit both.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
JS_FILES = ['app1.js', 'app2.js', 'app3.js', 'app4.js', 'app5.js', 'boot.js']


def read(name):
    with open(os.path.join(SRC, name), encoding='utf-8') as f:
        return f.read()


def build():
    js = '\n'.join(read(f) for f in JS_FILES)
    if '</script' in js.lower():
        sys.exit('src/*.js contains "</script", which would end the page script early')
    html = read('shell.html').replace('/*CSS*/', read('style.css')).replace('/*JS*/', js)
    m = re.search(r"APP_VERSION = '([^']+)'", js)
    if not m:
        sys.exit('APP_VERSION not found in src/app1.js')
    note = read('NOTE.txt').strip() if os.path.exists(os.path.join(SRC, 'NOTE.txt')) else ''
    return html, json.dumps({'version': m.group(1), 'note': note}) + '\n'


def main():
    html, ver = build()
    page, vfile = os.path.join(ROOT, 'index.html'), os.path.join(ROOT, 'version.json')
    if '--check' in sys.argv:
        bad = []
        if open(page, encoding='utf-8').read() != html:
            bad.append('index.html')
        if open(vfile, encoding='utf-8').read() != ver:
            bad.append('version.json')
        if bad:
            sys.exit(' and '.join(bad) + ' do not match src/. Run python3 build.py and commit the result. Never edit index.html by hand.')
        print('index.html and version.json match src/')
        return
    with open(page, 'w', encoding='utf-8') as f:
        f.write(html)
    with open(vfile, 'w', encoding='utf-8') as f:
        f.write(ver)
    print('built', json.loads(ver)['version'], len(html), 'bytes')


if __name__ == '__main__':
    main()
