"""Exercise the shipped APK or HAP's actual static files against the isolated fixture."""
import argparse
import json
from datetime import datetime, timezone
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit, unquote
from uuid import uuid4
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ARCHIVE = ROOT.parent / 'AgencyOS-Android/build/AgencyOS-preview.apk'
ORIGIN = 'http://127.0.0.1:5378'
OUT = ROOT / '.runtime/qa'


def web_root(archive):
    # Android uses assets/web; a HAP may include a module prefix before resources/rawfile/web.
    entries = [name for name in archive.namelist() if ('/' + name).endswith('/web/index.html')]
    if len(entries) != 1:
        raise ValueError(f'Expected one web/index.html in {archive.filename}, found {len(entries)}')
    return entries[0].rsplit('/', 1)[0]


def login(page, user, harmony):
    page.goto(ORIGIN + '/mobile')
    expect(page.locator('html.agency-android')).to_have_count(1)
    expect(page.locator('html.agency-harmony')).to_have_count(1 if harmony else 0)
    page.get_by_text('不允许', exact=True).click()
    page.locator('[name=email]').fill(user['email'])
    page.locator('[name=password]').fill(user['password'])
    page.locator('.os-enter').click()
    expect(page.locator('.mob-row[href="/coc"]')).to_be_visible(timeout=12000)


def check(page, label):
    page.evaluate('document.fonts.ready')
    page.screenshot(path=OUT / (label + '.png'))
    width, content = page.evaluate('[innerWidth,document.documentElement.scrollWidth]')
    assert content <= width + 1, (label, width, content)
    print(label, width, 'ok', flush=True)


def ta(host, peer):
    branch = None
    def api(page, path, body=None):
        return page.evaluate('''async ([path, body, branch]) => {
          const r = await fetch('/api/v1/ta/' + path, {method:body?'POST':'GET',
            headers:{authorization:'Bearer '+sessionStorage.getItem('triangle.agency.session'),
              ...(branch?{'X-TA-Branch':branch}:{}),
              ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
          const data = await r.json();
          if(!r.ok) throw Error(path+': '+r.status+' '+data.error?.code);
          return data.data;
        }''', [path, body, branch])
    office = api(host,'branches',{'name':'雾港分公司'})
    api(peer,'branches/join',{'invite':office['invite']})
    branch = office['id']
    mission = api(host,'missions',{'name':'消失的电梯','code':'A-'+uuid4().hex[:6],
        'type':'retrieval','scheduledAt':datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z'),
        'summary':'外勤通讯验证','capacity':2})['id']
    api(peer,'missions/'+mission+'/join',{})
    api(host,'missions/'+mission+'/start',{})
    for page, label in [(host,'主持'), (peer,'角色卡')]:
        page.goto(ORIGIN+'/ta/branches/'+branch+'/resume/'+mission)
        toggle = page.locator('.ta-kit-toggle')
        expect(toggle).to_contain_text(label)
        toggle.click()
        expect(page.locator('.ta-kit')).to_contain_text('外勤通讯验证')
        if page == peer:
            expect(page.locator('.ta-kit strong')).to_be_visible()
            expect(page.locator('.ta-kit [role=alert]')).to_have_count(0)
            expect(page.locator('.ta-kit [role=status]')).to_have_count(0)
        expect(page.get_by_text('调整混沌池',exact=True).filter(visible=True)).to_have_count(1 if page==host else 0)
        check(page,'ta-host' if page==host else 'ta-player')
        assert page.evaluate('window.__agencyAndroidBack()')
        expect(page.locator('.ta-kit')).to_have_count(0)
    host.locator('.composer textarea').fill('电梯停在第十三层。')
    host.locator('.composer textarea').press('Enter')
    expect(peer.locator('.message-stream')).to_contain_text('电梯停在第十三层。')


def generic(host, peer):
    def post(page, path, data):
        return page.evaluate('''async ([path,data]) => {
            const r = await fetch('/api/v1/tables'+path, {method:'POST',
              headers:{'Content-Type':'application/json',authorization:'Bearer '+sessionStorage.getItem('triangle.agency.session')},
              body: JSON.stringify(data)});
            const result = await r.json();
            if (!r.ok) throw Error(path+': '+r.status+' '+result.error?.code);
            return result.data?.id;
        }''',[path,data])
    table = post(host, '', {'module':'dice-chat','title':'雾港值夜','operationId':str(uuid4())})
    post(peer,'/'+table+'/join',{})
    post(host,'/'+table+'/start',{})
    for page in (host, peer):
        page.goto(ORIGIN+'/workspace/tables/'+table)
        page.locator('.ag-table-tools').wait_for()
        page.locator('.ag-table-tools').get_by_text('角色卡',exact=True).click()
        expect(page.locator('.ag-tools-back')).to_be_visible()
        assert page.evaluate('window.__agencyAndroidBack()')
        expect(page.locator('.p-chat-compose')).to_be_visible()
    host.locator('.m2-bar').get_by_text('骰子', exact=True).click()
    tray = host.get_by_role('region',name='快捷骰式')
    common = tray.get_by_role('group',name='常用')
    common.get_by_text('D6',exact=True).click()
    d20 = common.get_by_text('D20',exact=True)
    expect(d20).to_have_attribute('aria-pressed','false')
    d20.click()
    expect(d20).to_have_attribute('aria-pressed','true')
    tray.get_by_role('button',name='收藏当前').click()
    expect(tray.get_by_role('group',name='收藏')).to_contain_text('1d20')
    tray.get_by_role('button',name='取消收藏').click()
    expect(tray.get_by_role('group',name='收藏')).not_to_be_visible()
    host.get_by_label('骰子可见范围').select_option('private')
    host.get_by_placeholder('用途（选填）').fill('私骰查验')
    host.locator('.m2-rolls button[type=submit]').click()
    expect(host.locator('.m2-rolls')).to_contain_text('私骰查验')
    check(host,'generic')
    host.get_by_label('骰子可见范围').select_option('table')
    host.get_by_placeholder('用途（选填）').fill('公开查验')
    host.locator('.m2-rolls button[type=submit]').click()
    expect(peer.locator('.p-chat-stream')).to_contain_text('公开查验')
    expect(peer.locator('.p-chat-stream')).not_to_contain_text('私骰查验')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, default=DEFAULT_ARCHIVE,
                        help='APK or HAP to test (default: %(default)s)')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    info = json.loads((ROOT / '.runtime/fixture/ready.json').read_text(encoding='utf-8'))
    errors = []
    with ZipFile(args.archive) as archive, sync_playwright() as pw:
        root = web_root(archive)
        harmony = args.archive.suffix.lower() == '.hap' or root.endswith('resources/rawfile/web')
        kind = 'HAP' if harmony else 'APK'
        print(f'{kind} UI: {args.archive} ({root})', flush=True)
        browser = pw.chromium.launch()
        def serve(route):
            url = urlsplit(route.request.url)
            if url.hostname != '127.0.0.1' or url.port != 5378:
                return route.abort()
            path = unquote(url.path)
            if path.startswith(('/api/', '/socket.io/')):
                return route.continue_()
            if route.request.is_navigation_request() and not path.endswith('.html'):
                path = '/index.html'
            try:
                body = archive.read(root + path)
            except KeyError:
                return route.fulfill(status=404)
            mime = 'text/javascript' if path.endswith('.js') else mimetypes.guess_type(path)[0]
            route.fulfill(status=200, body=body, content_type=mime or 'application/octet-stream')
        def open_page(w, h, account):
            page = browser.new_page(viewport={'width':w, 'height':h}, is_mobile=True, has_touch=True)
            page.set_default_timeout(8000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', serve)
            login(page, info[account], harmony)
            return page
        host = open_page(360, 710, 'kp')
        check(host, 'home')
        host.locator('.mob-row[href="/coc"]').click()
        host.locator('.coc-lobby-links').wait_for()
        check(host, 'lobby')
        host.locator('.coc-lobby-links a').first.click()
        host.locator('a.abyss-scenario').filter(has_text='雾港 · 逆潮值夜簿').first.wait_for()
        check(host, 'scenarios')
        peer = open_page(320, 568, 'peer')
        peer.goto(ORIGIN + '/coc/characters/new')
        peer.locator('.coc-sheet-tabs').wait_for()
        peer.get_by_placeholder('职业、技能或来源书籍').fill('医生')
        expect(peer.locator('.coc-occupation small')).to_contain_text('匹配')
        check(peer, 'editor')
        for page in (peer, host):
            page.goto(ORIGIN + info['roomPath'])
            expect(page.locator('[data-m2-feed]')).to_contain_text('远处传来一声短哨')
        for page in (host, peer):
            text = '码头来报 ' + uuid4().hex[:8]
            field = page.locator('.abyss-composer textarea')
            field.fill(text)
            page.locator('.m2-room form button:not([type=button])').last.click()
            for client in (peer, host):
                expect(client.locator('[data-m2-feed]').get_by_text(text, exact=True)).to_have_count(1, timeout=12000)
        host.get_by_role('button', name='自定义骰', exact=True).click()
        modal = host.get_by_role('dialog', name='自定义掷骰')
        modal.get_by_text('D100', exact=True).click()
        mark = '查验 ' + uuid4().hex[:6]
        modal.get_by_label('用途').fill(mark)
        dice_url = ORIGIN + '/api/v1/coc7/scenarios/' + info['roomPath'].rsplit('/', 1)[-1] + '/dice'
        with host.expect_response(lambda r: r.request.method == 'POST' and r.url == dice_url) as sent:
            modal.locator('.abyss-primary').click()
        assert sent.value.ok, f'Public D100 submission failed: HTTP {sent.value.status}'
        dice = [page.locator('[data-m2-feed] .abyss-roll').filter(has_text=mark) for page in (host,peer)]
        for seat, roll in zip(('host', 'player'), dice):
            expect(roll, f'{seat} did not receive the public D100').to_contain_text('1D100', timeout=10000)
        assert dice[0].locator('p b').inner_text() == dice[1].locator('p b').inner_text()
        for page, tab, label in [(host,'手册与线索','kp'),(peer,'见闻与线索','player')]:
            page.locator('.m2-bar').get_by_text('工具').click()
            page.locator('.m35-tabs').get_by_text(tab).click()
            page.locator('.m35-story .abyss-studio-chapter > summary').click()
            story = page.locator('.m35-story')
            if page == host: expect(story).to_contain_text('KP-NOTE')
            else:
                expect(story).to_contain_text('铁窗外')
                expect(story).not_to_contain_text('KP-')
            check(page, label)
            page.locator('.m35-drawers').get_by_text('调查沙盘').click()
            expect(page.get_by_label('调查沙盘地图画布')).to_be_visible()
            check(page, label + '-map')
            assert page.evaluate('window.__agencyAndroidBack()')
            expect(page.get_by_label('调查沙盘地图画布')).not_to_be_visible()
        host.goto(ORIGIN+'/workspace/store')
        host.locator('.book-shelf').wait_for()
        check(host,'store')
        host.locator('.workspace-mobile-home').click()
        host.locator('.mob-directory').wait_for()
        ta(host,peer)
        generic(host,peer)
        for page in (peer, host):
            page.goto(ORIGIN + '/mobile/me')
            page.get_by_text('退出登录', exact=True).click()
            page.locator('.os-enter').wait_for()
        assert not errors, errors
        print(f'{kind} UI: login, lobby, editor, chat, roll, private handbook, map, store, TA, generic, logout passed')
        browser.close()


if __name__ == '__main__':
    main()
