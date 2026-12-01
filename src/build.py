"""회피의 달인 빌드: src/ 의 원본을 합쳐 저장소 맨 위 index.html 을 만든다.
사용: 저장소 맨 위에서  python3 src/build.py   (sw.js 캐시 버전도 1 올린다)
"""
import os, re
R = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.dirname(R)
rd = lambda n: open(os.path.join(R, n), encoding='utf-8').read()
head, game, tail = rd('head.html'), rd('game.js'), rd('tail.html')
s = head + '<script>\n' + game + '</script>' + tail
s = s.replace('<meta name="theme-color" content="#ddc79a">', '<meta name="theme-color" content="#2b2112">')
L = s.split('\n'); L[7:7] = rd('pwa_meta.html')[:-1].split('\n'); s = '\n'.join(L)
s = s[:len(s) - len(tail)] + rd('pwa_tail.html')
open(os.path.join(TOP, 'index.html'), 'w', encoding='utf-8').write(s)
sw = os.path.join(TOP, 'sw.js'); t = open(sw, encoding='utf-8').read()
v = int(re.search(r'evasion-v(\d+)', t).group(1)); open(sw, 'w', encoding='utf-8').write(t.replace(f'evasion-v{v}', f'evasion-v{v+1}'))
print('index.html built, sw cache', v, '->', v + 1)
