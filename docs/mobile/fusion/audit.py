"""U01 static census. Use --backup with the verified local restore tree for a visual index."""
import argparse
import base64
import csv
import hashlib
import io
import json
import re
import struct
import zipfile
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PHASES = {f"U0{i}" for i in range(2, 8)}


def check(ok, where):
    if not ok:
        raise ValueError(str(where))


def rows(path, width, required=None, archive=None):
    if archive:
        # Frozen line numbers must be checked against the matching source tree.
        with zipfile.ZipFile(archive / "U01-docs.zip") as snapshot:
            raw = snapshot.read(path.relative_to(ROOT).as_posix())
        data = list(csv.reader(io.StringIO(raw.decode("utf-8-sig"), newline="")))
    else:
        with path.open(encoding="utf-8-sig", newline="") as src:
            data = list(csv.reader(src))
    for i, row in enumerate(data, 1):
        check(len(row) == width and all(cell.strip() for cell in row[:required]), (path, i))
    return data[1:]


def ids(text):
    return [] if text == "—" else text.split()


@lru_cache(None)
def source(path):
    return path.read_text(encoding="utf-8-sig").splitlines()


def audit(backup, write_review=True):
    # Compare line anchors against the snapshot when available, even after UI work starts.
    code = backup / "restore/workspace" if backup else ROOT
    original = rows(code / "docs/desktop/师生功能对照表.csv", 9, required=7)
    coverage = rows(ROOT / "docs/backend/coverage.csv", 9, archive=backup)
    names = {str(i) for i in range(1, 123)}
    check(len(original) == len(coverage) == len(names), "coverage size")
    check([r[:5] for r in original] == [r[:5] for r in coverage], "changed business IDs")
    check({r[0] for r in original} == names, "missing original ID")

    areas = {"student": [*range(1, 31), *range(92, 104)],
             "teacher": [*range(31, 63), *range(104, 108)],
             "shared": [*range(63, 92), *range(108, 123)]}
    features, refs = [], []
    reverse = defaultdict(list)
    for file, expected in areas.items():
        data = rows(HERE / (file + ".csv"), 9, archive=backup)
        check([int(r[0]) for r in data] == expected, file)
        features.extend(data)
        for r in data:
            check(r[6] in PHASES, r[0])
            refs.extend(r[2].split(" | ") + r[4].split(" | "))
            for key in ids(r[5]):
                reverse[key].append(r[0])
    screens = rows(HERE / "screens.csv", 15, archive=backup)
    check([r[0] for r in screens] == [f"{i:03d}" for i in range(1, 81)], "image IDs")
    check(set(reverse) == {r[0] for r in screens}, "unmatched images")
    for n, r in enumerate(screens):
        check(r[2] == f"{n//4+1:02d}" and r[6] in PHASES, r[0])
        check(ids(r[7]) == reverse[r[0]] and set(ids(r[8])) <= names, r[0])
        check(re.fullmatch(r"[0-9a-f]{64}", r[14]), r[0])

    online = rows(HERE / "online.csv", 10, archive=backup)
    account = (code / "src/online/Account.tsx").read_text("utf8")
    titles = account.split("const titles = {")[1].split("};")[0]
    keys = dict(re.findall(r"(\w+): '([^']+)'", titles))
    pages = [r for r in online if r[1] == "页面键"]
    check(len(pages) == len(keys) and {r[2]: r[3] for r in pages} == keys, "Account.titles")
    check([r[0] for r in online] == [f"N{i:02d}" for i in range(1, 54 if backup else 60)], "online IDs")
    for r in online:
        check(r[7] in PHASES and set(ids(r[8])) <= names, r[0])
        refs.extend(r[6].split(" | "))
    for ref in refs:
        file, line = ref.rsplit(":", 1)
        path = (code / file).resolve()
        check(code in path.parents and 0 < int(line) <= len(source(path)), ref)
        check(source(path)[int(line)-1].strip(), ref)
    files = {ref.rsplit(":", 1)[0] for ref in refs}
    missing = [p.name for p in (code / "src/online").glob("*.tsx")
               if p.relative_to(code).as_posix() not in files]
    check(not missing, missing)
    print(f"{len(features)} features, {len(reverse)} screens, {len(pages)} page keys, "
          f"{len(online)-len(pages)} other flows. {len(refs)} anchors in {len(files)} files.")
    print("Without direct frame:", sum(not ids(r[5]) for r in features))
    print("Features by phase:", sorted(Counter(r[6] for r in features).items()))
    if backup:
        verify_images(backup / "restore", screens)
        if not write_review:
            print("Verified embedded PNGs, board count and reference paths. No files written.")
            return
        payload = dict(screens=screens, features=features, online=online,
                       names={r[0]: r[1:5] for r in original})
        page = (HERE / "review.template.html").read_text("utf8")
        data = json.dumps(payload, ensure_ascii=False).replace("<", r"\u003c")
        (backup / "页面对照.html").write_text(page.replace("/*U01_DATA*/null", data), "utf8")
        print("Verified embedded PNGs, board count and reference paths. Wrote local review.")


def verify_images(tree, screens):
    folder = tree / "design"
    album = (folder / "铃后-晴日与光序图册.html").read_text("utf8")
    cards, _ = json.JSONDecoder().raw_decode(album.split("const cards=", 1)[1])
    check(len(cards) == len(screens) == len(list((folder / "手机页面").glob("*.png"))), "album")
    check(len(list((folder / "分组预览").glob("*.png"))) == 20, "boards")
    for r, card in zip(screens, cards):
        num = int(r[0])
        data = (folder / "手机页面" / r[1]).read_bytes()
        check(hashlib.sha256(data).hexdigest() == r[14], r[0])
        check("×".join(map(str, struct.unpack(">II", data[16:24]))) == r[13], r[0])
        check(card[1] == num and card[0] == int(r[2]) and card[3] == r[3], r[0])
        check(r[1] == r[0] + "-" + card[4] + ".png", r[1])
        check(base64.b64decode(card[5].split(",")[1]) == data, r[0])
        for root, name in [(tree / "acceptance", r[10]), (tree / "workspace/output/playwright", r[11])]:
            if name != "—":
                check((root / name).is_file(), name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backup", type=Path, help="U01 directory with restore/{workspace,design,acceptance}")
    parser.add_argument("--no-write", action="store_true", help="Verify the snapshot without replacing its local review")
    arg = parser.parse_args()
    audit(arg.backup.resolve() if arg.backup else None, not arg.no_write)
