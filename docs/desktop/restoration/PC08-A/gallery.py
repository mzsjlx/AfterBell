"""Build the offline PC08-A visual index from frozen evidence and the fresh run.

python -X utf8 docs/desktop/restoration/PC08-A/gallery.py --pack
Use --draft for a local partial review. It never fills a missing current image
with an earlier image, updates the final manifests or packages a draft.
"""
import argparse
import csv
import hashlib
import json
import shutil
import struct
import zipfile
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOCS = HERE.parent
PLAY = DOCS.parents[2] / "output/playwright"
OLD = PLAY / "pc-restoration"
OUT = OLD / HERE.name
THEMES = ("晴日", "光序")
SIZE = "1440×900"
SHARED = "1672×941"
COUNTS = (207, 1048, 1050, 293)
HOME = {"H-01": "S034", "H-02": "S035", "H-03": "S024", "H-04": "S025"}


def require(ok, note):
    if not ok:
        raise ValueError(note)


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as src:
        return list(csv.DictReader(src))


def save(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as dest:
        writer = csv.DictWriter(dest, list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inspect(path, expected=None, size=None):
    raw = path.read_bytes()
    require(raw[:8] == b"\x89PNG\r\n\x1a\n" and raw[12:16] == b"IHDR" and raw[-8:-4] == b"IEND", path)
    dimensions = "×".join(map(str, struct.unpack(">II", raw[16:24])))
    require(not size or dimensions == size, f"{path}: {dimensions} / {size}")
    sha = hashlib.sha256(raw).hexdigest()
    require(not expected or sha == expected.lower(), f"文件校验失败 {path}")
    return sha


def copy(path, target, sha):
    target.parent.mkdir(exist_ok=True, parents=True)
    if not target.exists() or digest(target) != sha:
        shutil.copyfile(path, target)
        require(digest(target) == sha, target)


def theme_for(row):
    if row["示例外观"] in THEMES:
        return row["示例外观"]
    # L-01..03 are the warm student examples. L-04 and L-05 are teacher review.
    return "光序" if row["图号"] in ("L-04", "L-05") else "晴日"


def role_for(row):
    # These two original captions describe the student being analyzed/contacted.
    if row["图号"] in ("6-21", "7-19"):
        return "教师端"
    return "公共投影" if row["角色"] == "投影" else row["角色"] + "端"


def build(draft):
    refs = {r["图号"]: r for r in read(DOCS / "screens.csv")}
    states = {r["状态号"]: r for r in read(DOCS / "PC01/states.csv")}
    pages = read(HERE / "gallery-pages.csv")
    groups = list(dict.fromkeys(p["主组"] for p in pages))
    ids = [key for page in pages for key in page["关联原稿"].split()]
    require(len(groups) == 20 and sorted(ids) == sorted(refs), "图号缺失或重复")
    source, files, captures, pairs, views, index = {}, {}, [], [], [], []
    for key, r in refs.items():
        path = PLAY / "pc-plan/review" / r["评审册内路径"]
        sha = inspect(path, r["SHA-256"], r["尺寸"])
        rel = "gallery/original/" + key + ".png"
        copy(path, OUT / rel, sha)
        files[rel] = sha
        source[key] = dict(label=r["画面"], kind=r["类别"], role=role_for(r),
                           rawRole=r["角色"], theme=theme_for(r), rawTheme=r["示例外观"],
                           size=r["尺寸"], note=r["第八批说明"], path=rel, state=HOME.get(key))
    originals = set(files.values())
    for group in groups:
        for row in read(DOCS / group / "captures.csv"):
            captures.append(dict(row, group=group))
    old_count = len(captures)
    for tone, prefix in zip(THEMES, ("sunny", "opal")):
        captures.append(dict(group="PC04-C", 身份="教师端", 外观=tone, 页面="uploading",
                             视口=SIZE, 路径=f"shots/{prefix}-uploading.png", 参考图="8-07"))
    require((len(refs), old_count, len(captures), len(pages)) == COUNTS, "张数与清单不符")
    seen = set()
    for p in pages:
        group, role, page = p["主组"], p["身份"], p["页面"]
        ids = p["关联原稿"].split()
        for key in ids:
            require(refs[key]["主组"] == group and source[key]["role"] == role, (key, group, role))
        state = p["相关状态号"].split()
        require(all(states[s]["组号"].startswith(group) for s in state), p)
        related = [s + "  " + states[s]["入口路径"] + " · " + states[s]["操作或状态"] for s in state]
        shots = {}
        for r in captures:
            if (group, role, page) != (r["group"], r["身份"], r["页面"]):
                continue
            size, theme, path = r["视口"], r["外观"], r["路径"]
            require(path.startswith("shots/") and Path(path).parent == Path("shots"), path)
            key = group + "/" + path
            require(key not in seen and theme in THEMES and theme not in shots.get(size, {}), key)
            seen.add(key)
            earlier = fresh = old_hash = new_hash = ""
            if "SHA-256" in r:
                earlier = "gallery/previous/" + key
                old_hash = inspect(OLD / key, r["SHA-256"], size)
                copy(OLD / key, OUT / earlier, old_hash)
                files[earlier] = old_hash
            if not draft or (OUT / "run" / key).exists():
                fresh = "run/" + key
                new_hash = inspect(OUT / fresh, size=size)
                require(new_hash not in originals, "实拍与定稿文件相同 " + key)
                files[fresh] = new_hash
            shots.setdefault(size, {})[theme] = dict(old=earlier, new=fresh)
            related_id = next((HOME[i] for i in ids if i in HOME and theme_for(refs[i]) == theme), p["相关状态号"])
            pairs.append({"主组": group, "身份": role, "操作": p["实拍状态"], "页面": page, "相关状态号": related_id,
                          "外观": theme, "视口": size, "本组主稿": p["关联原稿"] or "无独立主稿",
                          "前组参考说明": r["参考图"], "前组实拍": earlier, "本轮实拍": fresh,
                          "前组 SHA-256": old_hash, "本轮 SHA-256": new_hash, "说明": p["说明"]})
        require(shots and all(set(row) == set(THEMES) for row in shots.values()), p)
        view = dict(group=group, role=role, page=page, label=p["实拍状态"], note=p["说明"],
                    related=related, ids=ids, shots=shots)
        views.append(view)
        for key in ids:
            s = source[key]
            target = SHARED if role == "公共投影" else SIZE
            primary = shots[target][s["theme"]]
            category = "层级示意" if key.startswith("L-") else "阅读区参考" if key in ("5-03", "5-04") else "操作对照"
            index.append({"图号": key, "主组": group, "原索引角色": s["rawRole"], "核对身份": role,
                          "原稿外观": s["rawTheme"], "参照用途": category, "原稿画面": s["label"],
                          "实拍状态": p["实拍状态"], "页面": page, "对应状态号": s["state"] or p["相关状态号"],
                          "实拍外观": s["theme"], "实拍视口": target, "原图": s["path"],
                          "前组实拍": primary["old"], "本轮实拍": primary["new"], "说明": p["说明"]})
    require(len(seen) == len(captures) and len(index) == len(refs), "缺少映射")
    if not draft:
        for tone in ("sunny", "opal"):
            for dest, name, origin, ref in (
                    ("PC06-D", "stale", "PC06-C", "stale"),
                    ("PC07-A", "pace", "PC05-B", "empty"),
                    *(("PC07-A", x, "PC05-C", x) for x in ("conflict", "retry", "review"))):
                target_key = f"run/{dest}/shots/{tone}-{name}.png"
                source_key = f"run/{origin}/shots/{tone}-{ref}.png"
                require(files[target_key] == files[source_key], f"复用项不同 {target_key} / {source_key}")
        for rows, name in ((index, "screens.csv"), (pairs, "pairs.csv")):
            save(HERE / name, rows)
            files[name] = digest(HERE / name)
            copy(HERE / name, OUT / name, files[name])
    script = json.dumps(dict(refs=source, views=views, draft=draft), ensure_ascii=False, separators=(",", ":"))
    html = (HERE / "gallery.html").read_text(encoding="utf-8")
    require(html.count("@@DATA@@") == 1, "图册数据占位异常")
    target = "gallery-draft.html" if draft else "index.html"
    (OUT / target).write_text(html.replace("@@DATA@@", script.replace("<", "\\u003c")), encoding="utf-8")
    files[target] = digest(OUT / target)
    print(f"{len(index)} originals, {len(views)} scenes, {old_count} earlier, {sum(bool(r['本轮实拍']) for r in pairs)} current")
    print("参考用途", Counter(r["参照用途"] for r in index))
    print("主稿分布", Counter(r["主组"] for r in index))
    print(OUT / target)
    return files


def pack(files):
    # Explicit allowlist. Never pack run logs or arbitrary files from the workspace.
    target = OUT.with_name(OUT.name + "-compare.zip")
    temp = target.with_suffix(".zip.tmp")
    with zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=2) as archive:
        for name in sorted(files):
            archive.write(OUT / name, name)
    with zipfile.ZipFile(temp) as archive:
        require(sorted(files) == sorted(archive.namelist()), "归档路径不一致")
        for name, sha in files.items():
            require(hashlib.sha256(archive.read(name)).hexdigest() == sha, name)
    temp.replace(target)
    print(target.name, len(files), target.stat().st_size, digest(target))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--draft", action="store_true")
    mode.add_argument("--pack", action="store_true")
    options = parser.parse_args()
    manifest = build(options.draft)
    if options.pack:
        pack(manifest)
