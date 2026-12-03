#!/usr/bin/env python3
"""v70.7 谱面文字字体子集（版面①确定性，docs/plan-2026-11-foundation.md §3.5 范围 2）。

把谱面用到的西文 / 数字 / ♯♭ 字形从许可字体里取子集、改名、压成 WOFF2，写进 muse-tab/index.html 的
`const PQ_FONTS = [...]` 一行（base64；编辑器启动时 FontFace 注册，导出 SVG / PNG / 分享卡内联 @font-face）。

为什么是这几款：它们正是 Linux（本机测试与 CI，Playwright 依赖装的 fonts-dejavu-core / fonts-liberation2）
此前谱面实际回落到的字体——无衬线（--font-ui）→ DejaVu Sans，--font-num → DejaVu Serif，Georgia,serif → Liberation Serif。
嵌入后任何平台都画这几款，CI 上的版面基本不变，本机（装了 Inter 的机器）与 Mac / Windows 才变。

  PQ Sans   400 / 700  ← DejaVu Sans / Sans Bold 2.37（Bitstream Vera 许可 + DejaVu 修改公有领域；改名后可再分发）
  PQ Num    400 / 700  ← DejaVu Serif / Serif Bold 2.37（同上）
  PQ Serif  italic 400 / italic 700 ← Liberation Serif Italic / Bold Italic 2.1.5（SIL OFL 1.1；保留字体名 Liberation / Tinos，
                        子集属修改版，按 OFL 第 3 条改名、不再用保留名）
中文不进子集：中文歌词 / 标题照旧回落系统中文字体（拍板 §6.1-3 ①「中文歌词约定回落」）。

用法：python3 muse-tab/tools/gen_fonts.py [--write]   （默认只打印各面大小；--write 改写 index.html 的 PQ_FONTS 行）
依赖：fontTools + brotli（pip install fonttools brotli）；源字体取 Debian / Ubuntu 包 fonts-dejavu-core、fonts-liberation2 的安装路径，
      路径可用环境变量 PQ_FONT_DIR 覆盖（目录下按文件名找）。生成结果与源文件 sha256 一并打印，便于复核。"""
import base64, hashlib, io, json, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = os.path.join(HERE, '..', 'index.html')
DIRS = [os.environ.get('PQ_FONT_DIR', ''), '/usr/share/fonts/truetype/dejavu', '/usr/share/fonts/truetype/liberation']

def src(fn):
    for d in DIRS:
        if d and os.path.isfile(os.path.join(d, fn)): return os.path.join(d, fn)
    sys.exit('找不到源字体 ' + fn + '（装 fonts-dejavu-core / fonts-liberation2，或设 PQ_FONT_DIR）')

R = lambda a, b: ''.join(chr(c) for c in range(a, b + 1))
ASCII = R(0x20, 0x7E)
LAT1 = R(0xA0, 0xFF)                       # Latin-1 补充：西文歌词的重音字母与常用符号（° © · « » 等）
LAT1L = R(0xC0, 0xFF)                      # 只要 Latin-1 字母（À–ÿ，含 × ÷ 两个符号）：粗体 / 斜体面省地方
PUNC = '–—‘’“”…•′″'   # – — ‘ ’ “ ” … • ′ ″
MUS = '♭♮♯'                 # ♭ ♮ ♯（简谱变化音、1=♭B）
LATX = 'āēīōūĀĒĪŌŪʻʼ♩♪'        # v70.7 集成补：长音符元音与夏威夷语 ʻokina（曲库《夏威夷骊歌（Aloha ʻOe）》标题 / 歌词）、页头速度 ♩= / ♪=（tempoGlyph）；不补则回落系统字体，本机与 CI 字宽不同
NUMSET = '0123456789 =+-/.,:()#' + 'ABCDEFGabcdefg' + '–—' + MUS
PINY = 'ǎěǐǒǔǖǘǚǜ'                   # v70.8（规格 §2.12 / D-20）拼音第三声与 ü 四声（第一声 āēīōū 在 LATX、第二 / 四声与 ü 在 Latin-1）：拼音歌词 / 标题此前这几个字回落系统字体
SYM7 = '·°©«»¡¿'                   # v70.8（D-20）粗体面补 Latin-1 常用符号：标题里的「·」（指弹练习曲·行板、视唱谱例…）此前回落系统字体，本机与 CI 字宽不同；不补大写、不补整个 LAT1（字节预算）

FACES = [
    # (family, weight, style, 源文件, 字符集, 说明)
    ('PQ Sans', 400, 'normal', 'DejaVuSans.ttf', ASCII + LAT1 + PUNC + MUS + LATX + PINY, '简谱数字 / 变化音、歌词、和弦名、页头'),
    ('PQ Sans', 700, 'normal', 'DejaVuSans-Bold.ttf', ASCII + LAT1L + PUNC + MUS + LATX + SYM7 + PINY, '标题、排练号、粗体标注'),
    ('PQ Num', 400, 'normal', 'DejaVuSerif.ttf', NUMSET, '1=X、拍号、页码'),
    ('PQ Num', 700, 'normal', 'DejaVuSerif-Bold.ttf', NUMSET, 'TAB / 简谱曲中拍号'),
    ('PQ Serif', 400, 'italic', 'LiberationSerif-Italic.ttf', ASCII, 'rit. / accel. 等常规斜体'),
    ('PQ Serif', 700, 'italic', 'LiberationSerif-BoldItalic.ttf', ASCII + LAT1L + PUNC, '表情 / 速度术语、D.C. / Fine、Ped.、8va'),
]
LICENSE = {'DejaVu': 'Bitstream Vera Fonts license + DejaVu changes (public domain); renamed per license',
           'Liberation': 'SIL Open Font License 1.1 (Reserved Font Names Liberation, Tinos); renamed per OFL §3'}

def build(fam, wt, st, fn, text):
    p = src(fn)
    raw = open(p, 'rb').read()
    f = TTFont(io.BytesIO(raw), recalcTimestamp=False)   # 不写当前时间：同一源文件逐字节可复现
    o = subset.Options()
    o.flavor = 'woff2'; o.hinting = False; o.desubroutinize = True; o.notdef_outline = True
    o.layout_features = ['kern']           # 保留字距（与系统字体同排法：Chromium 默认开 kern）
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
    o.drop_tables += ['FFTM']
    s = subset.Subsetter(o); s.populate(text=text); s.subset(f)
    sub = ('Bold ' if wt >= 700 else '') + ('Italic' if st == 'italic' else '')
    sub = sub.strip() or 'Regular'
    nm = f['name']
    for rec in list(nm.names):
        if rec.nameID in (1, 16): rec.string = fam
        elif rec.nameID in (2, 17): rec.string = sub
        elif rec.nameID == 4: rec.string = fam + ' ' + sub
        elif rec.nameID == 6: rec.string = (fam + '-' + sub).replace(' ', '')
        elif rec.nameID == 3: rec.string = 'puyouquan: ' + fam + ' ' + sub + ' subset'
    b = io.BytesIO(); f.flavor = 'woff2'; f.save(b)
    return b.getvalue(), hashlib.sha256(raw).hexdigest(), p

def main():
    out, tot = [], 0
    for fam, wt, st, fn, text, why in FACES:
        data, sha, p = build(fam, wt, st, fn, text)
        b64 = base64.b64encode(data).decode('ascii')
        tot += len(b64)
        print(f'{fam:9s} {wt} {st:6s} ← {p}  sha256={sha[:16]}…  woff2 {len(data)} B  base64 {len(b64)} B  （{why}）', file=sys.stderr)
        out.append({'f': fam, 'w': wt, 's': st, 'b': b64})
    print(f'合计 base64 {tot} B（上限 60 000 B）', file=sys.stderr)
    if tot > 60000: sys.exit('超过 60 KB 上限')
    line = 'const PQ_FONTS = ' + json.dumps(out, separators=(',', ':')) + ';'
    if '--write' in sys.argv:
        s = open(INDEX, encoding='utf-8').read()
        n = len(re.findall(r'^const PQ_FONTS = .*;$', s, flags=re.M))
        if n != 1: sys.exit('index.html 里 const PQ_FONTS 行应恰好 1 处，实际 %d' % n)
        s = re.sub(r'^const PQ_FONTS = .*;$', lambda m: line, s, flags=re.M)
        open(INDEX, 'w', encoding='utf-8').write(s)
        print('已写入 index.html', file=sys.stderr)
    else:
        print(line)

if __name__ == '__main__':
    main()
