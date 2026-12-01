import asyncio
from playwright.async_api import async_playwright
PAGE='https://exnoc7.github.io/evasion/'
html=open('/tmp/dbg.html').read()  # 먼저 python3 src/tools/mkdbg.py 로 디버그 빌드를 만든다
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={'width':844,'height':390}, has_touch=True); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        async def handle(route):
            u=route.request.url
            if u.startswith(PAGE+'icons/'): return await route.fulfill(path='/tmp/icons/'+u.split('/icons/')[1])
            if u.startswith(PAGE): return await route.fulfill(body=html, content_type='text/html')
            if 'session_ok' in u or 'claim' in u: return await route.fulfill(json=True)
            if '/rest/v1/saves' in u: return await route.fulfill(json=[])
            if '/rpc/' in u: return await route.fulfill(json=False)
            if 'supabase' in u: return await route.fulfill(json=[{'maintenance':False}])
            await route.abort()
        await pg.route('**/*', handle)
        await pg.add_init_script("""localStorage.setItem('evasion.wipeId','1');localStorage.setItem('evasion.tutDone','true');localStorage.setItem('evasion.adm','true');localStorage.setItem('evasion.nick','"검객"');localStorage.setItem('evasion.auth',JSON.stringify({id:'a@gmail.com',uid:'u',g:true,at:'A',rt:'R',exp:9e15}));localStorage.setItem('evasion.eqWep','"jian"');localStorage.setItem('evasion.eqAcc','"cape"');localStorage.setItem('evasion.eqS','"geomgi"')""")
        await pg.goto(PAGE); await pg.wait_for_timeout(900)
        await pg.mouse.click(422,330); await pg.wait_for_timeout(900); await pg.screenshot(path='/tmp/f1.png')
        await pg.click('#setBtn'); await pg.wait_for_timeout(500); await pg.click('#setClose'); await pg.wait_for_timeout(300)
        await pg.click('#startBtn'); await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/f2.png')
        await pg.keyboard.press(' '); await pg.wait_for_timeout(200)
        await pg.evaluate('__dbg.fill()'); await pg.evaluate('__dbg.skill()'); await pg.wait_for_timeout(1500)
        await pg.evaluate('window.GOD=false'); await pg.evaluate("die()"); await pg.wait_for_timeout(3500); await pg.screenshot(path='/tmp/f3.png')
        print('result visible', await pg.is_visible('#result'), 'errors', errs); await b.close()
asyncio.run(main())
