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
            social = '''<dialog class="soc-panel" aria-label="好友与邀请"><div class="soc-head">
              <button id="reload" type="button" aria-label="刷新"></button>
              <button id="social" type="button" aria-label="关闭"></button></div>
              <fieldset class="soc-body" aria-busy="false"><form class="soc-row"><input>
              <button type="submit">发送申请</button></form></fieldset></dialog>'''
            host = social.replace('好友与邀请', '邀请好友').replace('id="social"', 'id="host"')
            preview = '''<dialog class="soc-panel" aria-label="查看并报名"><div class="soc-head">
              <button type="button" id="exit" aria-label="关闭"></button>
              <button type="button" id="back" data-social-back>返回邀请</button></div>
              <fieldset class="soc-body"><form><select><option>角色</option><option>另一位</option></select>
              <button id="join" type="submit" disabled>加入本桌</button></form></fieldset></dialog>'''
            render(host + preview)
            page.evaluate('document.querySelectorAll("dialog").forEach(d => d.showModal())')
            check(True, 'back')
            page.locator('#back').evaluate('b => b.disabled = true')
            check(True)
            page.locator('#back').evaluate('b => b.disabled = false')
            page.locator('#back').evaluate('b => b.textContent = "确认报名"')
            check(True)
            page.locator('#back').evaluate('b => b.textContent = "返回邀请"')
            page.locator('#back').evaluate('b => b.style.pointerEvents = "none"')
            check(True)
            page.locator('#back').evaluate('b => b.style.pointerEvents = "auto"')
            for label in ['正在加入…', '正在报名…']:
                page.locator('#join').evaluate('(b, text) => b.textContent = text', label)
                check(True)
            page.locator('#join').evaluate('b => b.textContent = "加入本桌"')
            page.locator('select').select_option(index=1)
            check(True)
            page.locator('dialog').last.evaluate('d => d.remove()')
            check(True, 'host')
            render(social.replace('<dialog ', '<dialog open '))
            check(True, 'social')
            page.locator('fieldset').evaluate('f => f.setAttribute("aria-busy", "true")')
            check(True)
            page.locator('fieldset').evaluate('f => f.setAttribute("aria-busy", "false")')
            page.locator('input').fill('F-1234')
            check(True)
            page.locator('input').fill('')
            check(True, 'social')
            page.locator('fieldset').evaluate('''f => f.innerHTML = `<div class="soc-row soc-confirm">
                <button class="soc-danger" type="button" id="danger">确认删除</button>
                <button type="button" id="cancel">取消</button></div>`''')
            check(True, 'cancel')
            page.locator('#cancel').evaluate('b => b.remove()')
            check(True)
            render(preview.replace('<dialog ', '<dialog open ').replace(' data-social-back', ''))
            check(True, 'back')
            page.locator('#back').evaluate('b => b.textContent = "确认报名"')
            check(True)
            render('''<dialog open class="android-options"><header>
              <button type="button" aria-label="关闭" id="options"></button></header>
              <input type="checkbox"></dialog>''')
            page.locator('input').check()
            page.evaluate('clicks.length = 0')
            check(True, 'options')
            render('''<dialog open class="p-table-music" aria-label="桌内配乐"><header>
              <button type="button" id="stop">停止播放</button>
              <button type="button" class="p-btn small" id="music">收起配乐</button></header>
              <div class="music-local"><input type="range"><button>退出聆听</button></div>
              <form><input type="text"></form></dialog>''')
            page.locator('[type=range]').dispatch_event('input')
            check(True, 'music')
            page.locator('[type=text]').fill('未添加')
            check(True)
            workshop = '''<section class="card-workshop"><header>
              <button type="button" id="workshop" data-workshop-back>我的角色卡</button>
              <button id="save">核对并保存</button></header></section>'''
            render(workshop)
            check(True, 'workshop')
            page.locator('#workshop').evaluate('b => b.removeAttribute("data-workshop-back")')
            check(True)
            render(workshop.replace('id="workshop"', 'id="workshop" disabled'))
            check(True)
            for kind in ['workshop-review', 'p-forge']:
                render(workshop + f'''<dialog open class="platform-modal {kind}">
                  <div class="platform-modal-head"><button type="button" aria-label="关闭" id="review"></button></div>
                  <fieldset><input><button>保存到我的角色卡</button></fieldset></dialog>''')
                check(True, 'review')
                page.locator('input').fill('草稿')
                check(True)
            render(workshop + '''<dialog open class="workshop-review" aria-label="私有原稿">
              <div class="p-actions"><button class="p-btn small ghost" id="private">关闭</button>
              <button class="p-btn small" id="abort">取消</button>
              <button class="p-btn small" id="erase">确认清除</button></div></dialog>''')
            check(True, 'abort')
            page.locator('#abort').evaluate('b => b.remove()')
            check(True, 'private')
            render('''<dialog open class="shelf-dialog"><div class="shelf-row">
              <button aria-label="关闭" class="p-btn ghost" id="shelf"></button></div>
              <button>确认购买</button></dialog>''')
            check(True, 'shelf')
            page.locator('#shelf').evaluate('b => b.disabled = true')
            check(True)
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
            shell = '<section class="companion-shell"><div id="locked">沙盘</div></section>'
            picker = '<dialog class="companion-picker"><button>切屏</button></dialog>'
            receive = '<dialog class="companion-receive"><textarea id="companion-receive-code"></textarea></dialog>'
            render(shell + picker + receive + social)
            page.evaluate('''() => {
                window.onCompanion = e => {
                    e.preventDefault();
                    if (!e.defaultPrevented) return;
                    const dialog = document.querySelector('dialog.companion-receive[open]') || document.querySelector('dialog.companion-picker[open],dialog.clue-reader[open]');
                    clicks.push(dialog?.className || 'table');
                    if (dialog) dialog.close();
                    else document.querySelector('.companion-shell').remove();
                };
                window.addEventListener('agency:companion-back', onCompanion);
                document.querySelectorAll('dialog').forEach(d => d.showModal());
            }''')
            check(True, 'social')
            page.locator('.soc-panel').evaluate('d => d.close()')
            page.locator('textarea').fill('temporary')
            check(True)
            assert page.locator('textarea').input_value() == 'temporary'
            assert not page.locator('textarea').evaluate('t => t.matches(":focus")')
            check(True, 'companion-receive')
            check(True, 'companion-picker')
            check(True, 'table')
            check(False)
            render(shell + '<dialog open class="clue-reader">线索详情</dialog>')
            check(True, 'clue-reader')
            check(True, 'table')
            render(shell.replace('<section ', '<section hidden ') + picker + receive)
            check(False)
            render(shell + '<section role="alertdialog">确认？</section>')
            check(True)
            page.evaluate("window.removeEventListener('agency:companion-back', onCompanion)")
            render(shell)
            check(False)
            render(picker.replace('<dialog ', '<dialog open '))
            check(True)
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
            render(coc.replace('</section>', '''<aside role="alertdialog" style="position:absolute;bottom:0">
              <button>确认</button></aside></section>'''))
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
            page.locator('.tw').evaluate('''m => m.insertAdjacentHTML('beforeend', `
              <div class="tw-panel" aria-busy="true"></div>
              <dialog open class="tw-cut-confirm" aria-label="跳过演出"><div class="tw-cut-actions">
                <button type="button" class="tm-primary" id="skip">确认跳过</button>
                <button type="button" id="keep">取消</button></div></dialog>`)''')
            check(True, 'keep')
            page.locator('dialog').evaluate('d => d.remove()')
            check(True)
            page.locator('.tw-panel').evaluate('p => p.setAttribute("aria-busy", "false")')
            check(True, 'map')
            page.locator('.tw-chat form').evaluate('f => f.innerHTML = `<input value="待发送">`')
            check(True, 'map')
            page.locator('.tw-panel').evaluate('''p => p.innerHTML = `<div class="tw-card">
                <form><input type="number" name="current" value="9"><button>写回卡片</button></form></div>`''')
            page.locator('[name=current]').fill('5')
            check(True)
            page.locator('[name=current]').fill('9')
            check(True, 'map')
            page.locator('.tw-chat').evaluate('p => p.dataset.state = "open"')
            check(True, 'chat')
            page.locator('.tw-chat form').evaluate('f => f.setAttribute("aria-busy", "true")')
            check(True)
            render('''<div class="tm"><dialog open class="tm-editor-dialog"><div class="tm-row">
              <button title="关闭" id="editor"></button></div><div class="tm-anchor">
              <button aria-pressed="false">上</button></div></dialog></div>''')
            check(True, 'editor')
            page.locator('.tm-anchor button').click()
            page.evaluate('clicks.length = 0')
            check(True)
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
