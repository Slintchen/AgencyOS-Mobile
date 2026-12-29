"""Offline WebView DOM checks: python mobile/lifecycle/test_back.py (Node 24 + Python Playwright)."""

from pathlib import Path
from subprocess import check_output

from playwright.sync_api import sync_playwright


def test_back():
    source = check_output([
        'node', '-e',
        "process.stdout.write(require('node:module').stripTypeScriptTypes("
        "require('node:fs').readFileSync(process.argv[1], 'utf8')))",
        str(Path(__file__).with_name('index.ts')),
    ]).decode('utf-8')
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            page = browser.new_page(viewport={'width': 390, 'height': 820}, offline=True)
            page.set_content('''<style>
              button { width: 42px; height: 42px }
              section, dialog[open] { position: fixed; inset: 10px; background: white }
              dialog[open] { width: 290px; height: 500px }
            </style><body></body>''')
            page.add_script_tag(type='module', content=source)
            assert page.evaluate('typeof window.__agencyAndroidBack') == 'undefined'
            page.evaluate("document.documentElement.classList.add('agency-android')")
            page.add_script_tag(type='module', content=source)
            page.evaluate('''() => {
                window.clicks = [];
                window.focusCount = 0;
                window.addEventListener('focus', () => ++window.focusCount);
                document.addEventListener('click', e => clicks.push(e.target.id));
                document.addEventListener('submit', e => { e.preventDefault(); clicks.push('submit'); });
            }''')

            def render(html):
                page.evaluate('(html) => { document.body.innerHTML = html; clicks.length = 0; }', html)

            def check(expected, *clicks):
                assert page.evaluate('window.__agencyAndroidBack()') is expected
                actual = page.evaluate('clicks.splice(0)')
                assert actual == list(clicks), (actual, clicks)

            render('<form><button aria-label="关闭">登录</button></form>')
            check(False)
            tools = '''<aside class="abyss-field-sidebar m35-pane"><div class="m35-tabs">
                <button id="tools" type="button" aria-label="关闭桌内工具"></button></div></aside>'''
            coc = '''<div class="abyss-overlay"><section role="dialog" class="abyss-modal">
                <header><button type="button" id="coc" aria-label="关闭窗口"></button></header>
                <button id="confirm">确认</button></section></div>'''
            render(tools + coc + '''<dialog class="table-books"><div class="platform-modal-head">
              <button id="books" aria-label="关闭桌内规则书"></button></div></dialog>''')
            page.evaluate("document.querySelector('dialog').showModal()")
            check(True, 'books')
            page.evaluate("document.querySelector('dialog').remove()")
            check(True, 'coc')
            page.evaluate("document.querySelector('.abyss-overlay').remove()")
            check(True, 'tools')
            render('<aside class="m3-rail"><header><button id="card" aria-label="收起侧栏"></button></header></aside>')
            check(True, 'card')
            render('''<div class="m2-generic" data-android-panel="true"><nav class="ag-table-tools">
                <button type="button" class="ag-tools-back" id="generic"></button></nav></div>''')
            check(True, 'generic')
            render('''<div class="m2-room"><div class="chat-toolbar">
                <button type="button" class="ta-kit-toggle" id="kit" aria-expanded="true"></button>
                <button type="button" id="roll">掷骰</button></div></div>''')
            check(True, 'kit')
            page.evaluate("document.querySelector('#kit').setAttribute('aria-expanded','false')")
            check(False)
            render('''<button id="menu" class="platform-scrim" aria-label="关闭侧边菜单"
                    style="position:fixed;inset:0;width:100%;height:100%"></button>
                <aside style="position:fixed;inset:0 48px 0 0">侧边栏</aside>''')
            check(True, 'menu')
            render('''<div class="modal-backdrop"><section role="dialog" class="modal"><header>
                <button id="ta" class="icon-button" aria-label="关闭"></button></header></section></div>''')
            check(True, 'ta')
            page.evaluate("document.querySelector('button').setAttribute('type','submit')")
            check(True)
            render('<form>' + coc + '</form>')
            check(True)
            render(tools + '<section role="alertdialog"><button id="discard">放弃修改</button></section>')
            check(True)
            render(tools + coc.replace('id="coc"', 'id="coc" disabled'))
            check(True)
            render(tools + coc.replace('id="coc"', 'id="coc" hidden'))
            check(True)
            render('''<aside class="cb-drawer is-open"><div class="cb-head-actions">
              <button id="board" aria-label="收起线索板"></button></div>
              <section role="dialog" class="platform-modal cb-modal"><div class="platform-modal-head">
              <button id="clue" type="button" aria-label="关闭"></button></div>
              <form><textarea></textarea><button>保存</button></form></section></aside>''')
            check(True, 'clue')
            page.locator('textarea').fill('未保存')
            check(True)
            assert page.locator('textarea').input_value() == '未保存'
            page.evaluate("document.querySelector('section').remove()")
            check(True, 'board')
            page.evaluate("document.querySelector('aside').setAttribute('inert','')")
            check(False)
            for name in ['调查沙盘', '战棋', '沙盘']:
                render(f'''<div class="tm tw drawer"><div class="tw-top">
                  <button id="map" title="收起{name}"></button></div>
                  <div class="tw-chat" data-state="open"><div class="tw-chat-row">
                  <button id="chat" class="tw-chat-close" aria-label="收起聊天框"></button></div>
                  <form><button type="submit" aria-label="收起聊天框"></button></form></div></div>''')
                check(True, 'chat')
                page.evaluate("document.querySelector('.tw-chat').dataset.state = 'text'")
                check(True, 'map')
            page.evaluate('''() => {
              for (const type of ['blur', 'agency:resume', 'focus', 'agency:resume']) dispatchEvent(new Event(type));
            }''')
            page.wait_for_timeout(350)
            assert page.evaluate('focusCount') == 1
            page.evaluate('''() => {
              for (const type of ['blur', 'agency:resume', 'agency:resume']) dispatchEvent(new Event(type));
            }''')
            page.wait_for_timeout(350)
            assert page.evaluate('focusCount') == 2
            print('Offline lifecycle checks passed:', browser.version)
        finally:
            browser.close()


if __name__ == '__main__':
    test_back()
