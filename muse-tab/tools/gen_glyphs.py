#!/usr/bin/env python3
"""Extract SMuFL glyph outlines from Bravura (SIL OFL 1.1) as SVG paths.
Units: 1.0 = one staff space; Y flipped to SVG convention (down = +).
Registration follows SMuFL: y=0 is the glyph's staff-position anchor line."""
import json, re
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform

import os, sys
BASE = os.environ.get('BRAVURA_DIR') or '/tmp/claude-0/-home-user-My-claude-code-project/394d17e8-2f77-5e48-9185-52b2decb2b69/scratchpad'

# v70.7 版面①：谱面力度 / 连音数字 / 指法字形（index.html 的 SM_V707 一行）。
#   BRAVURA_DIR=<目录> python3 gen_glyphs.py --v707  → 打印 JSON（d / bb / adv）。目录里放 Bravura.otf（steinbergmedia/bravura redist/otf，v1.482 起）
#   与 glyphnames.json（w3c/smufl metadata）；bb 由轮廓量出（与 bravura_metadata 的 glyphBBoxes 逐值相同，已核 dynamicMF / tuplet3 / fingering3），adv＝步进宽。
if '--v707' in sys.argv:
    from fontTools.pens.boundsPen import BoundsPen
    V707 = (['dynamicPiano', 'dynamicMezzo', 'dynamicForte', 'dynamicSforzando', 'dynamicZ', 'dynamicRinforzando', 'dynamicNiente']
            + ['tuplet%d' % i for i in range(10)] + ['tupletColon'] + ['fingering%d' % i for i in range(6)])
    names = json.load(open(f'{BASE}/glyphnames.json'))
    font = TTFont(f'{BASE}/Bravura.otf'); sps = font['head'].unitsPerEm / 4.0; cmap = font.getBestCmap(); gset = font.getGlyphSet()
    out = {}
    for nm in V707:
        g = cmap[int(names[nm]['codepoint'][2:], 16)]
        pen = SVGPathPen(gset, ntos=lambda v: f'{round(v,3):g}')
        gset[g].draw(TransformPen(pen, Transform().scale(1.0/sps, -1.0/sps)))
        d = re.sub(r'(\.\d*?)0+\b', r'\1', pen.getCommands()).replace('.0 ', ' ')
        bp = BoundsPen(gset); gset[g].draw(bp); x0, y0, x1, y1 = bp.bounds
        out[nm] = {'d': d, 'bb': [round(x0/sps, 3), round(-y1/sps, 3), round(x1/sps, 3), round(-y0/sps, 3)], 'adv': round(gset[g].width/sps, 3)}
    print(json.dumps(out, separators=(',', ':')))
    sys.exit(0)

# v70.8 版面组（规格 docs/spec-2026-12-v708.md §2.12）：index.html 的 SM_V708 一行——预组合力度（DYN_PRE）、括号力度、
#   跨声部 / 提示记号括号（G6 / T14，记谱字段组用）、简谱顿音竖楔（JP2）、T8 预组合演奏法与 *Below 字形（D-32，记谱字段组用）。
#   BRAVURA_DIR=<目录> python3 gen_glyphs.py --v708           → 打印 const SM_V708 行
#   BRAVURA_DIR=<目录> python3 gen_glyphs.py --v708 --write   → 改写 index.html 里恰好 1 处的 const SM_V708 行
#   BRAVURA_DIR=<目录> python3 gen_glyphs.py --v708 --check   → 与 index.html 现有一行逐字节比（相同退出 0）
#   口径同 --v707（3 位小数、1 = 一个谱线距、y 向下、bb 由轮廓量出、adv＝步进宽）。源文件按 sha256 认（规格 §2.12：Bravura.otf 与 glyphnames.json
#   的副本随时可能被清，重下后 sha 不同就停，免得悄悄换了字形）；SMuFL 表里已有轮廓的名字（v68.0 面板追加表的 dynamicMF）只出 adv，轮廓一字不动。
V708_SHA = {'Bravura.otf': 'cdf0f893ee1fdb64b7f6713d71ee0dcfc349c0ac01429a8e451b01a9e79f5f3b',
            'glyphnames.json': 'ce00a47327423eabe9e6219a63667989fda54ec0d9da33165c96d54538640061'}
V708 = (['dynamicPP', 'dynamicPPP', 'dynamicPPPP', 'dynamicMP', 'dynamicMF', 'dynamicFF', 'dynamicFFF', 'dynamicFFFF', 'dynamicPF',
         'dynamicFortePiano', 'dynamicForzando', 'dynamicSforzando1', 'dynamicSforzandoPiano', 'dynamicSforzandoPianissimo',
         'dynamicSforzato', 'dynamicSforzatoPiano', 'dynamicSforzatoFF', 'dynamicRinforzando1', 'dynamicRinforzando2',
         'dynamicHairpinParenthesisLeft', 'dynamicHairpinParenthesisRight', 'accidentalParensLeft', 'accidentalParensRight',
         'articStaccatissimoStrokeAbove']
        + [n + p for n in ('articTenutoStaccato', 'articAccentStaccato', 'articMarcatoStaccato', 'articTenutoAccent', 'articMarcatoTenuto') for p in ('Above', 'Below')]
        + ['articAccentBelow', 'articMarcatoBelow', 'articTenutoBelow', 'articStaccatoBelow'])
V708_ADV_ONLY = {'dynamicMF'}
if '--v708' in sys.argv:
    import hashlib
    from fontTools.pens.boundsPen import BoundsPen
    for fn, want in V708_SHA.items():
        got = hashlib.sha256(open(f'{BASE}/{fn}', 'rb').read()).hexdigest()
        if got != want: sys.exit(f'{fn} sha256 {got} ≠ 规格登记的 {want}（换了源文件？）')
    names = json.load(open(f'{BASE}/glyphnames.json'))
    font = TTFont(f'{BASE}/Bravura.otf'); sps = font['head'].unitsPerEm / 4.0; cmap = font.getBestCmap(); gset = font.getGlyphSet()
    out = {}
    for nm in V708:
        g = cmap[int(names[nm]['codepoint'][2:], 16)]
        adv = round(gset[g].width/sps, 3)
        if nm in V708_ADV_ONLY: out[nm] = {'adv': adv}; continue
        pen = SVGPathPen(gset, ntos=lambda v: f'{round(v,3):g}')
        gset[g].draw(TransformPen(pen, Transform().scale(1.0/sps, -1.0/sps)))
        d = re.sub(r'(\.\d*?)0+\b', r'\1', pen.getCommands()).replace('.0 ', ' ')
        bp = BoundsPen(gset); gset[g].draw(bp); x0, y0, x1, y1 = bp.bounds
        out[nm] = {'d': d, 'bb': [round(x0/sps, 3), round(-y1/sps, 3), round(x1/sps, 3), round(-y0/sps, 3)], 'adv': adv}
    line = 'const SM_V708 = ' + json.dumps(out, separators=(',', ':')) + ';'
    if '--write' in sys.argv or '--check' in sys.argv:
        INDEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
        s = open(INDEX, encoding='utf-8').read()
        hits = re.findall(r'^const SM_V708 = .*;$', s, flags=re.M)
        if len(hits) != 1: sys.exit('index.html 里 const SM_V708 行应恰好 1 处，实际 %d' % len(hits))
        if '--check' in sys.argv:
            print('SM_V708 %d 个字形：%s' % (len(out), '与 index.html 逐字节相同' if hits[0] == line else '与 index.html 不同'), file=sys.stderr)
            sys.exit(0 if hits[0] == line else 1)
        s = re.sub(r'^const SM_V708 = .*;$', lambda m: line, s, flags=re.M)
        open(INDEX, 'w', encoding='utf-8').write(s)
        print('已写入 index.html（%d 个字形，%d B）' % (len(out), len(line)), file=sys.stderr)
    else:
        print(line)
    sys.exit(0)
WANT = ['gClef','fClef',
  'noteheadWhole','noteheadHalf','noteheadBlack',
  'restWhole','restHalf','restQuarter','rest8th','rest16th','rest32nd',
  'flag8thUp','flag8thDown','flag16thUp','flag16thDown','flag32ndUp','flag32ndDown',
  'accidentalSharp','accidentalFlat','accidentalNatural','accidentalDoubleSharp','accidentalDoubleFlat',
  'timeSig0','timeSig1','timeSig2','timeSig3','timeSig4','timeSig5','timeSig6','timeSig7','timeSig8','timeSig9',
  'ornamentTrill','ornamentTurn','ornamentTurnInverted','ornamentShortTrill','ornamentMordent','ornamentMordentInverted',
  'segno','coda','augmentationDot','fermataAbove','articAccentAbove','articStaccatoAbove','articTenutoAbove','articMarcatoAbove']

names = json.load(open(f'{BASE}/glyphnames.json'))
meta  = json.load(open(f'{BASE}/bravura_metadata.json'))
font  = TTFont(f'{BASE}/Bravura.otf')
upem  = font['head'].unitsPerEm
sps   = upem/4.0                      # font units per staff space
cmap  = font.getBestCmap()
gset  = font.getGlyphSet()
anchors = meta.get('glyphsWithAnchors', {})
bboxes  = meta.get('glyphBBoxes', {})

out, found, missing = {}, [], []
for nm in WANT:
    if nm not in names: missing.append(nm); continue
    cp = int(names[nm]['codepoint'][2:], 16)
    if cp not in cmap: missing.append(nm+'(nocmap)'); continue
    gname = cmap[cp]
    pen = SVGPathPen(gset, ntos=lambda v: f'{round(v,3):g}')
    tp = TransformPen(pen, Transform().scale(1.0/sps, -1.0/sps))
    gset[gname].draw(tp)
    d = pen.getCommands()
    d = re.sub(r'(\.\d*?)0+\b', r'\1', d).replace('.0 ',' ')
    entry = {'d': d}
    bb = bboxes.get(nm)
    if bb:
        entry['bb'] = [round(bb['bBoxSW'][0],3), round(-bb['bBoxNE'][1],3),
                       round(bb['bBoxNE'][0],3), round(-bb['bBoxSW'][1],3)]  # [x0,y0(top),x1,y1(bot)] SVG coords
    a = anchors.get(nm)
    if a:
        keep = {}
        for k in ('stemUpSE','stemDownNW','stemUpNW','stemDownSW'):
            if k in a: keep[k] = [round(a[k][0],3), round(-a[k][1],3)]
        if keep: entry['an'] = keep
    out[nm] = entry
    found.append(nm)

js = ('/* SMuFL 出版级音乐字形（轮廓取自 Bravura 字体，Steinberg Media，SIL Open Font License 1.1；\n'
      '   单位：1 = 一个谱线距(staff space)，y 向下为正，y=0 为 SMuFL 注册线。*/\n'
      'const SMUFL = ' + json.dumps(out, separators=(',',':'), ensure_ascii=False) + ';\n'
      'function smg(name, x, y, SG, opts){\n'
      '  const g = SMUFL[name]; if(!g) return "";\n'
      '  const s = SG * (opts && opts.scale || 1);\n'
      '  return `<path d="${g.d}" transform="translate(${(+x).toFixed(1)},${(+y).toFixed(1)}) scale(${s.toFixed(3)})" fill="${opts && opts.fill || \'var(--ink)\'}"/>`;\n'
      '}\n'
      'function smw(name){ const b=SMUFL[name]&&SMUFL[name].bb; return b? b[2]-b[0] : 1; }\n')
open(f'{BASE}/glyphs.js','w').write(js)
print('upem', upem, '| found', len(found), '| missing:', missing)
print('size', len(js), 'bytes')
for nm in ('gClef','fClef','noteheadBlack','noteheadWhole','restQuarter','accidentalSharp','flag8thUp','segno','ornamentShortTrill','ornamentMordent'):
    if nm in out:
        e=out[nm]; print(nm, 'bb=', e.get('bb'), 'an=', e.get('an'), 'dlen=', len(e['d']))
