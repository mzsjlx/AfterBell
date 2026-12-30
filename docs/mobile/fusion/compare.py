"""Build an offline visual comparison. File integrity and coverage only, never visual approval."""
import argparse
import base64
import csv
import hashlib
import io
import json
import re
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'output/playwright'
DESIGN = ROOT.parent / '铃后-晴日与光序/手机页面'
DEMO = ROOT.parent / '铃后-接入验收-20261222-140005/移动端验收/index.html'
# Pin the reviewed IDs, reference hashes, roles, themes and historical observations.
REVIEW_HASH = '7bd18e32a1fbc35e990c954c78bfbfa0cf281ceab452881c713109ca4bbf06d2'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_rows(name, expected=None):
    text = (HERE / name).read_text(encoding='utf-8-sig')
    if expected and digest(text.encode()) != expected:
        raise ValueError(f'{name} 与归档不同，请核实原始清单')
    return list(csv.DictReader(io.StringIO(text)))


def originals():
    rows = read_rows('review-12003.csv', REVIEW_HASH)
    main = read_rows('screens.csv')
    demo = re.findall(r'<figcaption>(.*?)</figcaption>.*?<img src="data:image/png;base64,([^"]+)"',
                      DEMO.read_text(encoding='utf8'))
    if len(main) != 80 or len(demo) != 32 or len(rows) != 112:
        raise ValueError('需要 80 张定稿及 32 张原版操作图')
    for i, row in enumerate(rows):
        key = row['编号']
        if i < 80:
            item = main[i]
            for a, b in [('图号','编号'), ('定稿文件','左图来源'), ('主阶段','关联阶段'),
                         ('适用身份','身份'), ('图中外观','主题'), ('SHA256','左图SHA256')]:
                if item[a] != row[b]:
                    raise ValueError(f'{key} 与 screens.csv 的{a}不符')
            image = (DESIGN / item['定稿文件']).read_bytes()
            focus = item['保留要点']
        else:
            title, encoded = demo[i-80]
            if title != row['页面']:
                raise ValueError(f'{key} 原版标题不符')
            image = base64.b64decode(encoded, validate=True)
            focus = ''
        if digest(image) != row['左图SHA256']:
            raise ValueError(f'{key} 参考图内容改变')
        yield row, image, focus


def png(data, size, key):
    if (data[:8] != b'\x89PNG\r\n\x1a\n' or data[12:16] != b'IHDR'
            or data[-8:] != bytes.fromhex('49454e44ae426082')
            or struct.unpack('>II', data[16:24]) not in (size, tuple(2*n for n in size))):
        raise ValueError(f'{key} 请提供 {size[0]} × {size[1]} 的 1× 或 2× PNG，不能拉伸或裁剪')
    return 'data:image/png;base64,' + base64.b64encode(data).decode('ascii')


def build(candidate=None, phase=None):
    # A new review must not silently substitute historical pictures for missing captures.
    cards, missing = [], []
    for row, source, focus in originals():
        key = row['编号']
        if phase and phase != row['关联阶段']:
            continue
        size = tuple(map(int, row['视口'].split(' × ')))
        shot = candidate / (key + '.png') if candidate else OUT / row['右图相对output/playwright']
        right, warning = None, ''
        if candidate and not shot.is_file():
            missing.append(key)
        else:
            data = shot.read_bytes()
            checksum = digest(data)
            if not candidate and checksum != row['右图SHA256']:
                raise ValueError(f'{key} 0.12.3 截图与归档不同')
            if candidate and checksum in (row['左图SHA256'], row['右图SHA256']):
                warning = '与参考图或旧版截图文件一致，请核实本轮取图来源。'
            right = png(data, size, key)
        cards.append(dict(id=key, title=row['页面'], phase=row['关联阶段'], role=row['身份'],
                          theme=row['主题'], scene=row['实测场景'], note=row['观察'], size=size,
                          focus=focus, left=png(source, size, key), right=right, warning=warning))
    html = (HERE / 'compare.template.html').read_text(encoding='utf8')
    payload = json.dumps(dict(cards=cards, archive=candidate is None), ensure_ascii=False).replace('<', r'\u003c')
    OUT.mkdir(parents=True, exist_ok=True)
    name = 'candidate' if candidate else '12003'
    target = OUT / ('compare-' + name + ('-' + phase if phase else '') + '.html')
    target.write_text(html.replace('/*DATA*/null', payload), encoding='utf8')
    print(f'{target.name} | references {len(cards)} | captures {len(cards)-len(missing)} | visual review pending')
    if missing:
        print('Missing:', ' '.join(missing))
    return bool(missing)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--candidate', type=Path, help='New build PNGs named by ID, e.g. A05.png')
    cli.add_argument('--phase', choices=[f'U0{i}' for i in range(2, 8)])
    args = cli.parse_args()
    if args.candidate and not args.candidate.is_dir():
        cli.error('截图目录不存在')
    raise SystemExit(int(build(args.candidate, args.phase)))
