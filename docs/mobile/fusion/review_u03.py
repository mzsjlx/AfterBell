"""Build an offline, self-contained review from the signed package's browser and AVD checks."""
from pathlib import Path
from base64 import b64encode, b64decode
from datetime import datetime
import csv
import hashlib
import json
import re
import struct

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'output'
SHOTS = OUT / 'playwright'
DESIGN = ROOT.parent / '铃后-晴日与光序/手机页面'
DEMO = ROOT.parent / '铃后-接入验收-20261222-140005/移动端验收/index.html'
PACKAGE = OUT / 'android/AfterBell-0.12.3-internal.apk'
INDEX = Path(__file__).with_name('screens.csv')
FRAMES = [
    ('001', '学生 · 晴日', '纸飞机与暖黄按钮。课堂未开时可以查看安排，主按钮会随开课状态变化。'),
    ('002', '学生 · 光序', '按日期看学习动态。分数只显示已发布结果，点作业进入对应答卷。'),
    ('003', '教师 · 晴日', '班名放在书堆旁，主操作直接开课。截止时间和批阅状态取自本班记录。'),
    ('004', '教师 · 光序', '班级人数与提交人数分开。联测大学语文合班有 4 人，批阅入口定位到具体发放。'),
    ('005', '电路原理 · 学生', '与语文共用小铃形象。学习动态、教室和班级随选课切换。'),
    ('006', '电气 2401 · 教师', '同一门课可滑到另一个教学班。班级无作业时会清空上一班的列表。'),
    ('007', '电路原理 · 课程详情', '未开课时显示等待状态。没有独立课次标题时用教学班、教师和地点。'),
    ('008', '电气 2401 · 班级主页', '保留真实合班上课控件。未发布总评显示横线，作业提交率按已分发的份数计算。'),
    ('009', '作业与待办', '滑到第二张封面，显示当前班最近到期的可作答任务。'),
    ('010', '课堂小结', '该班尚无已结束的课次。查看详情进入本班课堂记录。'),
    ('011', '平时成绩', '本人的已发布总评来自成绩台账，和单份作业分开。'),
    ('013', '学期目录', '虚构学生本学期选了两门课。进度按当学期的起止日期计算，与学习完成率分开。'),
    ('014', '每周课表', '按周几、起止时间和教室定位。与目录互换时共享学期。'),
    ('015', '大学语文 · 学习档案', '按班级展示练习、资料、小结和学情。保留课程研学与退课入口。'),
    ('033', '教师 · 授课安排', '同页显示本学期跨学科的三个班。周课表显示固定授课时段，待复核数来自本人可批阅的作业。'),
    ('036', '班级成员', '点击分数段筛选，进入成员详情后可以原路返回。均分只含已发布总评，导出仍在原有成绩台账中。'),
    ('061', '学生 · 晴日课程', '读书场景与暖色课表带。练习和档案使用同一个教学班。'),
    ('062', '教师 · 晴日班级', '时钟与书本。真实班级数据下方保留编辑、邀请和研学入口。'),
]
STEPS = [
    ('wait', '学生等候'), ('start', '教师开课'), ('checked', '学生已签到'), ('present', '教师收到签到'),
]
EDGE = [
    ('student-long-sunny', '学生 · 晴日'), ('student-long-studio', '学生 · 光序'),
    ('teacher-long-sunny', '教师 · 晴日'), ('teacher-long-studio', '教师 · 光序'),
    ('student-shelf-large', '学生 · 125% 字号'), ('teacher-shelf-large', '教师 · 125% 字号'),
    ('empty', '退课后的空态'), ('pending', '待学校审核'),
]
DEVICE = [
    ('student', '学生 · 初始外观'), ('student-alternate', '学生 · 切换后'),
    ('teacher', '教师 · 初始外观'), ('teacher-alternate', '教师 · 切换后'),
    ('student-picker', '学生切课'), ('teacher-picker', '教师切课'), ('resumed', '回前台'), ('back', '系统返回'),
]
CIRCUIT = {'001':'student-circuit-sunny', '002':'005', '003':'teacher-circuit-sunny', '004':'006'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def figure(source, label, size=None, check=None):
    if isinstance(source, Path):
        data = source.read_bytes()
        stamp = datetime.fromtimestamp(source.stat().st_mtime).strftime('%m-%d %H:%M')
    else:
        data, stamp = source, '12-22 · 原演示'
    if not data.startswith(b'\x89PNG\r\n\x1a\n') or check and sha(data) != check:
        raise ValueError(label + ' 校验失败')
    w, h = struct.unpack('>II', data[16:24])
    if size and (w, h) != size:
        raise ValueError(f'{label} 尺寸变化 {w} × {h}')
    info = f'{stamp} · {w} × {h}'
    return (f'<figure><figcaption>{label}<small>{info}</small></figcaption>'
            f'<button type="button" aria-label="放大{label}"><img alt="{label}" loading="lazy" width="{w}" height="{h}" '
            f'src="data:image/png;base64,{b64encode(data).decode()}"></button></figure>')


def create():
    with INDEX.open(encoding='utf-8-sig', newline='') as f:
        ref = {r[0]:r for r in csv.reader(f)}
    if {k for k,r in ref.items() if r[6]=='U03'} != {n for n,*_ in FRAMES}:
        raise ValueError('U03 定稿清单变化')
    demo = DEMO.read_bytes()
    if sha(demo) != 'cb6866681e41e5c886670fa53469946273b41b3a2d5a5c9ce147e090c700c698':
        raise ValueError('请核对 12 月 22 日原版验收图册')
    original = re.findall(r'<figcaption>(.*?)</figcaption>.*?<img src="data:image/png;base64,([^"]+)"',
                          demo.decode('utf8'))
    report = json.loads(Path(str(PACKAGE)+'.json').read_text('utf8'))
    if report['sha256'] != sha(PACKAGE.read_bytes()) or report['build'] != 12003:
        raise ValueError('APK 摘要或版本不一致')
    body, links = [], []

    def block(key, title, desc, pictures):
        links.append(f'<a href="#{key}">{title}</a>')
        body.append(f'<section id="{key}"><a href="#top" class="up" aria-label="回到目录">↑</a>'
                    f'<h2>{title}</h2><p>{desc}</p><div class="grid c{len(pictures)}">{"".join(pictures)}</div></section>')

    def apk(label):
        path = SHOTS/f'u03-apk-{label}.png'
        if path.stat().st_mtime < PACKAGE.stat().st_mtime:
            raise ValueError(f'{label} 截图早于测试包')
        return path

    for n,title,desc in FRAMES:
        r = ref[n]
        course = ' · 大学语文' if n in CIRCUIT else ''
        pictures = [figure(DESIGN/r[1], '定稿 '+n+course, (780,1688), r[14]),
                    figure(apk(n), '0.12.3'+(course or ' · 解包联测'), (780,1688))]
        if n in CIRCUIT:
            heading, data = original[int(n)-1]
            if heading != title:
                raise ValueError('原版角色或外观不匹配')
            pictures.append(figure(b64decode(data), '原演示 · 电路原理', (390,844)))
            pictures.append(figure(apk(CIRCUIT[n]), '0.12.3 · 电路原理', (780,1688)))
        block('p'+n, title, desc, pictures)

    block('steps','从开课到签到','电路原理 · 电气 2401。两个独立浏览器会话，灰色区域遮盖临时签到口令。',
          [figure(apk(name), title, (780,1688)) for name,title in STEPS])
    block('extra','小屏与大字','320 × 660 · 2×。另一个虚构学校仅有一门长名称课程。最后两张为学生退课和教师申请。',
          [figure(apk(name), title, (640,1320)) for name,title in EDGE])
    block('more','编辑与课表','教学班编辑与每周课表保留原权限。地点保存后，学生重新进入课程可见。',
          [figure(apk('teacher-edit'),'编辑授课安排'),figure(apk('teacher-week'),'教师周课表')])
    for suffix in ('','-teacher'):
        record = OUT/f'verification/u03-avd{suffix}.json'
        proof = json.loads(record.read_text('utf8'))
        if (proof['apkSha256'] != report['sha256'] or proof['build'] != report['build'] or
                proof['avd'] != 'AfterBell35' or proof['sdk'] != '35'):
            raise ValueError('模拟器报告与 APK 不一致')
        for name,_ in DEVICE:
            if name.startswith('teacher') == bool(suffix):
                shot = SHOTS/f'u03-avd-{name}.png'
                if not PACKAGE.stat().st_mtime <= shot.stat().st_mtime <= record.stat().st_mtime:
                    raise ValueError(f'{name} 模拟器截图与本次运行时间不符')
    block('avd','Android 15 模拟器','同一签名包安装在 AfterBell35。电气 2401，720 × 1600，保留系统栏和模拟器字号。两部实体手机待体验。',
          [figure(SHOTS/f'u03-avd-{name}.png', title, (720,1600)) for name,title in DEVICE])
    target = SHOTS/'u03-review.html'
    html = TEMPLATE.replace('@@links@@',''.join(links)).replace('@@body@@',''.join(body))
    target.write_text(html.replace('@@sha@@', report['sha256']),encoding='utf8')
    print(target, len(body), 'sections,', html.count('<figure>'), 'images')


TEMPLATE = """<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>铃后 · U03 晴日与光序</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#262329;background:#f6f6f8;font:16px/1.65 "Microsoft YaHei UI",sans-serif}
header{background:radial-gradient(circle at 85% 40%,#feecda,transparent 33%),linear-gradient(115deg,#fff,#ecf3ff);border-bottom:1px solid #0001}
main,header>div{max-width:1200px;width:calc(100% - 50px);margin:0 auto;padding:38px 0}
h1,h2,p{margin:0}h1{font-size:clamp(29px,5vw,54px);letter-spacing:-.04em}
h2{font-size:clamp(21px,3vw,29px)}p,small{color:#61616b}p{max-width:890px}
header b{color:#90501c;letter-spacing:.12em}header p{margin-top:9px;font-size:15px}
code{font-size:12px;overflow-wrap:anywhere}nav{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:32px}
a{background:white;color:#262329;border-radius:24px;padding:7px 14px;text-decoration:none;font-size:14px}
a:hover,a:focus-visible{background:#ffdd90}.up{float:right;font-weight:bold}
section{border-top:1px solid #dedee3;padding:24px 0 42px}
.grid{display:grid;gap:clamp(14px,2vw,28px);grid-template-columns:repeat(4,minmax(0,1fr));align-items:start}
.c2{grid-template-columns:repeat(2,minmax(0,1fr));max-width:800px}
figure{margin:0;min-width:0}figcaption{font-weight:650;padding:16px 0 8px}small{display:block;font-size:12px;font-weight:400}
button{border:0;background:none;padding:0;display:block;width:100%;cursor:zoom-in}
img{display:block;width:100%;height:auto;border-radius:19px;box-shadow:0 10px 32px #2327310d}
dialog{padding:0;border:0;border-radius:18px;max-width:min(96vw,900px);max-height:96vh;overscroll-behavior:contain}
dialog::backdrop{background:#181a23ca}dialog img{cursor:zoom-out}
@media(max-width:860px){.c4,.c8{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){main,header>div{width:calc(100% - 28px);padding:23px 0}p,header p{font-size:14px}
nav a{font-size:12px;padding:7px 10px}section{padding:20px 0 30px}.grid{gap:10px}
figcaption{font-size:13px}small{font-size:10px}img{border-radius:12px}}
</style></head><body>
<header id="top"><div><b>铃后　/　移动端　U03</b><h1>晴日与光序 · 首页和课程</h1>
<p>前四组按同一课程成对展示。先看大学语文的定稿和新版，再看电路原理的 12 月 22 日演示和新版。点击图片可放大，再点一次返回。</p>
<p>新版来自 0.12.3 内测 APK 解包资源，使用临时学校联网实测。主视口 390 × 844，默认字号。实际课程、课次、头像、人数与定稿示例会有差异。底部附模拟器安装实测，双机体验待确认。</p>
<details><summary>查看安装包摘要</summary><code>SHA-256　@@sha@@</code></details></div></header>
<main><nav>@@links@@</nav>@@body@@<footer><a href="#top">回到目录 ↑</a></footer></main>
<dialog aria-label="原尺寸查看"><img alt=""></dialog>
<script>
const viewer=document.querySelector('dialog'), large=viewer.firstChild;
for (const button of document.querySelectorAll('button')) button.onclick=()=>{
  large.src=button.firstChild.src; large.alt=button.firstChild.alt; viewer.showModal(); viewer.scrollTop=0;
};
viewer.onclick=()=>viewer.close();
</script></body></html>"""


if __name__ == '__main__':
    create()
