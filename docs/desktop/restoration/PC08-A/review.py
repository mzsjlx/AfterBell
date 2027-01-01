"""PC08-A: reconcile source IDs, test runs and image evidence. No inferred per-step passes."""
from pathlib import Path
from collections import defaultdict
from csv import DictReader, DictWriter
import hashlib
import re
import struct

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
def load(path):
    with path.open(encoding="utf-8-sig",newline="") as f:
        return list(DictReader(f))

def save(path,rows):
    with path.open('w',encoding="utf-8-sig",newline="") as f:
        writer=DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)

groups = {
    'PC02-A':'core qr privacy pc-boundaries', 'PC02-B':'desktop pc-boundaries fusion',
    'PC03-A':'teacher-home', 'PC03-B':'student-home',
    'PC04-A':'pc-courses courses core', 'PC04-B':'pc-members courses', 'PC04-C':'pc-materials materials',
    'PC05-A':'pc-attendance lessons', 'PC05-B':'pc-interactions activities',
    'PC05-C':'pc-recap activities', 'PC05-D':'pc-projection',
    'PC06-A':'pc-composer papers', 'PC06-B':'pc-answer papers', 'PC06-C':'pc-review grades grade-batch',
    'PC06-D':'pc-feedback grades', 'PC07-A':'pc-archive', 'PC07-B':'pc-ledger grades',
    'PC07-C':'pc-research research', 'PC07-D':'pc-inbox messages', 'PC07-E':'pc-agent agent',
    'PC07-F':'pc-settings core preferences privacy', 'PC08-A':'pc-school core'
}
additional = {18:'pc-agent',19:'pc-settings',20:'preferences',22:'pc-attendance',
              38:'pc-interactions',48:'pc-school',68:'pc-answer',80:'lessons',109:'pc-archive pc-inbox',
              110:'pc-inbox pc-archive',126:'pc-agent',144:'pc-feedback',148:'pc-agent',
              158:'pc-inbox',159:'pc-inbox',178:'pc-feedback',182:'pc-interactions',185:'pc-recap',
              190:'pc-feedback',194:'pc-inbox',196:'pc-archive',225:'pc-review',228:'pc-research',
              240:'pc-archive',259:'pc-ledger',272:'desktop',273:'desktop'}
notes = {
    1:'联网就绪、断开、异常响应及重试。', 6:'测试会话确认码，实体扫码留 PC08-B。',
    7:'隔离浏览器扫码同意、拒绝和取消，实体扫码未测。',
    8:'正式入口区分角色首页，个人中心单列。', 15:'重查身份、撤销旧会话。独立设备休眠未测。',
    23:'136 次布局检查含断点双向、短屏和缩放等效视口。', 63:'按格式检索在资料库。旧菜单不重新开放。',
    69:'仅阅读区参考。5-03、5-04 使用授权正文、练习与原件入口。PDF 逐页、页码引用和幻灯播放未开放。',
    75:'8-07 补拍请求在途，换肤不重复提交。503 和部分成功分别复测。',
    111:'仅浏览器独立投影窗口。真实教室投影待测。',112:'只投题面，个人数据及答案不共享。',
    113:'断线、暂停与权限变化清屏，未接实体投影。',
    136:'保留试卷所附材料，教师出题来源不自动授权。',148:'本地模板链路，未接外部模型。',
    167:'保留演示审批边界。正式批阅逐份退回与批量采纳各自确认。',
    192:'旧档案入口在学情记录中承接，旧成绩不与联网数据混用。',
    196:'跨讲次问题回到授权课次，使用实际教学班。',
    212:'旧预约抽屉仅保留源码，联网走研学时段和二次确认。',213:'旧广场回调保留，联网同问答复核验发放权限。',
    234:'权限拒绝和听写用浏览器模拟，未使用实体麦克风。',
    262:'浏览器展示当前能力，实体设备授权留 PC08-B。',
    267:'检查版本明确提示更新服务未接入。',269:'显示当前体验信息，未连接商店。',
    271:'旧切换组件仅作演示，联网按成员身份校验。',
    274:'学校资料与教务独立。取消返回、切页保留已选教师，防止保存中误改。',
    275:'院系、专业、行政班读回，未改变教学班数。新增学期，重叠日期返回 409。',
    276:'测试邀请、模拟复制、撤销及取消撤销。未等待 24 小时自然过期。',
    277:'冲突不能提交。有效预览、换文件、取消、确认及贴入后旧文件晚到、超限文件已核。',
    278:'拒绝、批准、授予与收回发放权，连续指派默认不带前一位教师权限。',
    279:'更换授课教师前可取消，确认后分别重读新旧教师课表权限。撤销后课程移除。',
    280:'连接地址与本机转发测试替身、历史模拟器记录。热点及 USB 真机未验。',
    281:'原生回调替身，选取、取消、读取失败。系统文件界面需设备实测。',
    282:'写出及超时回执用替身，真实保存位置及文件回读待测。',
    283:'旧包签名、版本及连接说明核对，切换用替身。未重打包。',
    284:'系统事件用替身验证。真实授权、前后台和进程恢复待实测。',
    285:'浏览器返回及原生替身分层处理，硬件返回键未测。'
}
checks={r['检查组'] for r in load(HERE/'checks.csv') if r['退出码']=='0'}
assert len(checks)==37
states=load(ROOT/'PC01/states.csv')
features=load(ROOT/'scope.csv')
ids={r['编号'] for r in features}
assert len(ids)==len(features)==181 and len(states)==285
shots=defaultdict(set)
for pair in load(HERE/'pairs.csv'):
    for state in re.findall('S[0-9]{3}',pair['相关状态号']):
        shots[state].add(pair['主组']+'/'+pair['页面'])
links=defaultdict(list)
review=[]
refids={r['图号'] for r in load(HERE/'screens.csv')}
assert len(refids)==207
for i,state in enumerate(states,1):
    key=state['状态号']
    assert key=='S%03d'%i
    codes=re.findall('[FN][0-9]+',state['原项']+' '+state['联网项'])
    assert codes and set(codes)<=ids,key
    for code in codes:
        links[code].append(key)
    group=state['组号']
    targets=groups[group]+' '+additional.get(i,'')
    if 149<=i<=152:
        targets=''
        notes[i]='旧版演示或回调仅核对保留边界，未挂到正式任务，未单独重演。'
    if 280<=i<=285:
        targets='fusion' if i==285 else ''
    if i in [167,212,213,271]:
        targets={167:'pc-review',212:'pc-research',213:'pc-research',271:'core'}[i]
    assert set(targets.split())<=checks, key
    assert not set(state['参考图'].split())-refids-{'—'},key
    note=notes.get(i,'')
    review.append({'状态号':key,'主组':group,'角色':state['角色'],'关联编号':' '.join(codes),
        '入口路径':state['入口路径'],'操作或状态':state['操作或状态'],'参考图':state['参考图'],
        '直接关联的图册页面':' '.join(sorted(shots[key])) or '见关联操作及组内证据',
        '相关通过脚本组（不等于每步独立实测）':targets.strip() or '—',
        '定位':('mobile.md' if i>=280 else 'README.md' if group=='PC08-A' else '../'+('PC02' if group.startswith('PC02-') else group)+'/README.md'),
        '核对说明':note or '按关联编号核对本组原操作记录及上述回归脚本。'})
assert set(links)==ids
save(HERE/'states.csv',review)
save(HERE/'features.csv',[{'编号':r['编号'],'主组':r['主组'],'角色':r['角色'],'目标':r['核对目标'],
    '对应状态':' '.join(links[r['编号']]),'操作记录与边界':r['操作验收'],'视觉结论':r['视觉结论']} for r in features])
print(len(features),'features',len(review),'states',len(refids),'originals',len(checks),'checks')

# Keep login/identity evidence separate from the design gallery and its image counts.
boundary_dir=HERE.parents[3]/'output/playwright/pc-restoration/PC08-A/boundaries'
boundary=[]
for role,label in [('teacher','教师'),('student','学生')]:
    for theme,appearance in [('sunny','晴日'),('opal','光序')]:
        for slot,page in [('home','登录首页'),('profile','个人中心'),('mobile','手机首页')]:
            sizes=[('390',390,844,1)] if slot=='mobile' else [
                ('1440',1440,900,1), ('1024-short',1024,640,1),
                ('zoom125',1536,864,1.25), ('zoom150',1280,720,1.5)]
            for suffix,w,h,dpr in sizes:
                name=f'{role}-{theme}-{slot}-{suffix}.png'
                raw=(boundary_dir/name).read_bytes()
                width,height=struct.unpack('>II',raw[16:24])
                assert (width,height)==(w,h),name  # Playwright captures at CSS scale.
                boundary.append({'角色':label,'外观':appearance,'页面':page,'CSS 视口':f'{w}×{h}',
                    '模拟 DPR':dpr,'像素':f'{width}×{height}','文件':'boundaries/'+name,
                    'SHA-256':hashlib.sha256(raw).hexdigest()})
assert len(boundary)==36
save(HERE/'boundaries.csv',boundary)
