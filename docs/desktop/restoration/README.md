# 铃后 · 联网 PC 端晴日与光序复原计划

2026-12-30 制定 · 基线 `main / 4446eeb` · **PC05～PC07 各组用户已确认。PC08-A 本机复核用户已确认。PC08-B 现场课堂与本机内测归档完成，实体投影等分项待补。**

[PC01 恢复与清点结果](PC01/README.md) · [当前交接](../../backend/STATUS.md) · [逐组实施单](groups.md) · [复核与交付](verification.md) · [207 张原图索引](screens.csv) · [功能与入口对照](scope.csv)

## 先解决登录后看到的页面

教师登录后第一眼应能看见授课班级，并能切班、上课、查课表、接着批作业。学生登录后应能看见下一堂课、当天安排、自己的课程和学习动态。两端都保留左侧竖排导航，个人资料从侧栏底部进入。晴日和光序各自沿用原版构图。

这次用临时学校独立登录，复现了教师首页的错位，学生也有同样的问题。身份识别正常。[联网入口](../../../src/online/main.tsx)进入 [Account](../../../src/online/Account.tsx) 后，宽屏 `home` 选中「个人中心」，正文由 `Profile` 与 [Dashboard](../../../src/online/Academics.tsx) 组成。[profile.css](../../../src/online/profile.css) 将正文限制在 `min(82%, 740px)`。因此换了账号、拉宽窗口、换了主题，仍然是身份卡加一列入口。修复要同时处理首页归属、桌面框架、业务数据三个问题。

**第一份可验收成果**是登录后的教师工作台。PC01 先保全现状，PC02 恢复两端共用的导航和路由，PC03-A 先交教师双主题，再做 PC03-B 学生双主题。PC02 期间过渡页保留完整业务入口，不能把过渡页报成首页已还原。

## 原稿在哪里，冲突时听谁的

| 用途 | 证据 | 使用范围 |
| --- | --- | --- |
| 师生首页 | 左栏版 H-01 学生晴日、H-02 学生光序、H-03 教师晴日、H-04 教师光序 | 确定区域、顺序和主操作。排版第一轮的六张探索图不进入主索引 |
| 页面层级与深层流程 | L-01～05、第一至第七批 164 张、各批原说明 | 长流程用独立页面，列表有详情、筛选和返回位置。看完整操作链，勿只截首页 |
| 修订与异常 | 第八批 8-01～34 原图与同号 HTML 样稿 | 与早稿冲突时按第八批修订。原评审的 408 项尺寸记录只描述当年样稿 |
| 实装和适配 | `e5cc62b` 接入，`6525db9` 合并。见 [原版 PC 组件与样式](../../../src/components/desktop)、[原画素材](../../../public/student-assets/desktop)、[第十阶段](../README.md)、[第十一阶段](../release.md) | 图上没有画出的另一主题、响应式、键盘操作及后补入口，先查历史实装与测试。差异留图说明 |
| 联网能力 | [在线端](../../../src/online)、[接口类型](../../../src/online/generated/api.d.ts)、[迁移清单](../../backend/coverage.csv)、[联网入口表](../../mobile/fusion/online.csv) | 账号、权限、课次、分数、回执、草稿以当前服务为准。新增能力没有原图时，沿用最接近的页面结构并标为补位，注明参考图 |

12 月 4 日早期设计目录、移动端定稿、当前联网问题截图均不作为桌面定稿。原版设计与历史实装也有差异，例如原版实装多了「同问答疑」「研学实践」等入口，保留功能。场景图中的姓名、课程、人数、倒计时和评分均为示例。无真实来源时使用空态或说明缺口，不填演示数。

### 图册与本机证据

- 原档保存在设计者本机，不随仓库分发。在原稿目录打开 `铃后-PC第八批-全局规范与功能核对/打开评审.html`。同级有 `铃后-PC师生首页左栏版`、`铃后-PC页面层级与扩展`、各批设计说明，以及第十阶段全局精修、第十一阶段体验与发布核验等实拍目录。
- 对照入口为项目内 `output/playwright/pc-plan/index.html`。可切换师生、外观、六档尺寸，按图号、阶段、角色和关键词查图。`teacher-compare.png`、`student-compare.png` 从左至右为原设计、历史构建实拍、当前联网实拍。`deep.png` 汇集 15 张内页原图。`review/` 为第八批原评审册的本地副本。
- [screens.csv](screens.csv) 记录每张图的原档、评审册相对路径、主组、尺寸、SHA-256 和修订说明。173 张旧图与原批次文件逐张一致，另有 34 张修订图。207 个图号全部能反查到[原表](../师生功能对照表.csv)。单图示例外观不限制另一外观。34 个 HTML 样稿可在评审册中切换外观和尺寸。
- `output/` 与本机设计档不随 Git 克隆。异机先取得离线评审册，按索引校验，或用历史提交重建可操作的实装。缺原图时记录「缺原图」，不能把本轮新截图改称原图。调研图册另存于 `output/playwright/pc-baseline-20261230.zip`。PC01 已另存独立备份和[本轮核对册](PC01/README.md)，禁止将临时学校、账号或未清理的工作区打入交付包。

## 八个阶段，25 个实施组

PC 编号独立于后端 P、移动 U 和早期 PC 接入批次。组号、原图和验收场景见[实施单](groups.md)。阶段允许按组复核，问题跟随原组修正。

| 阶段 | 本阶段交付 | 开始下一阶段前看什么 | 当前 |
| --- | --- | --- | --- |
| PC01 保全与清点 | A 独立备份及还原演练，B 逐入口、状态、数据源与权限清点 | 可回退副本、逐项差异和缺图清单，确认原图版本 | 2026-12-30 完成 |
| PC02 桌面框架 | A 登录分流、左栏与个人中心分开，B 外观、搜索、返回与草稿 | 双端双主题、1023/1024 切换，管理员和手机路径保持 | [功能和实拍完成，视觉待确认](PC02/README.md) |
| PC03 双首页 | A 教师工作台，B 学习首页 | 两套不同构图，真实切班、进课、课表和任务跳转 | [A 已确认](PC03-A/README.md) · [B 已确认](PC03-B/README.md) |
| PC04 课程与资料 | A 课程与日程，B 班级与成员，C 资料和授权 | 课程→班级→详情→返回，跨学期、同名班和资料撤权 | [A 已确认](PC04-A/README.md) · [B 已确认](PC04-B/README.md) · [C 已确认](PC04-C/README.md) |
| PC05 课堂与投影 | A 进入与签到，B 互动与快问快答，C 下课与复盘，D 公共投影 | 教师、学生、投影独立窗口联动，断网恢复和隐私检查 | [A 已确认](PC05-A/README.md) · [B 已确认](PC05-B/README.md) · [C 已确认](PC05-C/README.md) · [D 已确认](PC05-D/README.md) |
| PC06 作业闭环 | A 命题与发放，B 作答与交卷，C 批阅，D 订正与历史 | 从资料组卷到学生看到已发布反馈，检查长文、版本和回执 | [A 已确认](PC06-A/README.md) · [B 已确认](PC06-B/README.md) · [C 已确认](PC06-C/README.md) · [D 已确认](PC06-D/README.md) |
| PC07 复盘、学情与个人工具 | A 档案，B 成绩，C 研学，D 消息，E 小铃，F 个人中心与设置 | 对账、权限、确认执行、撤权和返回位置，深层页逐组交图 | [A 已确认](PC07-A/README.md) · [B 已确认](PC07-B/README.md) · [C 已确认](PC07-C/README.md) · [D 已确认](PC07-D/README.md) · [E 已确认](PC07-E/README.md) · [F 已确认](PC07-F/README.md) |
| PC08 总验收与交付 | A 双主题逐屏及全量回归，B 教师电脑、双机、投影与归档 | 遗留项、可恢复版本、测试说明，区分实机验证和待测 | [A 本机复核](PC08-A/README.md) · [B 本机交付](PC08-B/README.md) |

## 如何保证功能不丢

1. [scope.csv](scope.csv) 将原表第 1～122 条标为 F001～F122，保留原分类。86 条常规入口、5 条路径、16 条保留分支、8 条口径差异、7 条建议分别处理。N01～N59 继承联网表原编号，覆盖当前 `Account.titles` 的 38 个页面键，外加 21 个状态或跨端流程。两份清单有交叉，181 行不代表 181 个独立页面，也不能按行数宣称通过。
2. 每行有主组，协同组注明需联动复验的环节。F 行查原图，N 行查相关 F 号和联网实现。PC01 已按同一路由拆分弹窗、抽屉、编辑和错误状态，并记录移动端先接入的能力。表中历史后端结论只供查证。管理和安卓专属能力保留原入口，单列兼容回归。
3. 优先复用原版布局和素材，分离依赖演示数据的部分。所有联网读写继续经过现有登录、授权、请求与回执。每组保留可退回的旧路径或独立可回退的变更，切换展示层不得切换数据源。未经验证先保留原联网操作，禁止用空壳按钮顶替。
4. 每组按「找原图 → 走旧版 → 记联网现状 → 列数据差异 → 复原 → 操作回归 → 并排交图」做。分别登记功能、截图、视觉、设备结果。没有用户确认，视觉列保持待确认。完成或暂停时更新[同一份交接](../../backend/STATUS.md)和本表，功能实测再回填[后端清单](../../backend/coverage.csv)。

### 制定计划时的证据边界

已独立构建历史演示版，在隔离数据库中通过当前联网入口登录虚构师生，采集 2 个版本 × 2 个角色 × 2 套外观 × 6 个尺寸，共 [48 张首页实拍](baseline.csv)。核对过源代码、原图编号和首页差异。两套数据集不同，不能比对具体人数或姓名。制定计划时未修改业务代码。PC01 已补做备份、恢复验证和选定路径的回归，详见 [本轮实测](PC01/checks.md)。

[PC02 实测及旧入口去向](PC02/README.md) · [44 张实拍](PC02/captures.csv) · [16 组联网结果](PC02/checks.csv)。对照册在本机 `output/playwright/pc-restoration/PC02/index.html`。账户分流和左栏已接入。PC02 图册仅记录当时的过渡页。

[PC03-A 教师工作台](PC03-A/README.md) · [16 张实拍](PC03-A/captures.csv) · [联网分组结果](PC03-A/checks.csv)。对照册在本机 `output/playwright/pc-restoration/PC03-A/index.html`。

[PC03-B 学生学习首页](PC03-B/README.md) · [16 张实拍](PC03-B/captures.csv) · [联网分组结果](PC03-B/checks.csv)。对照册在本机 `output/playwright/pc-restoration/PC03-B/index.html`。

[PC04-A 师生课程与日程](PC04-A/README.md) · [34 张实拍](PC04-A/captures.csv) · [联网分组结果](PC04-A/checks.csv)。本机 `output/playwright/pc-restoration/PC04-A/index.html` 可切换书架、课程、日程、详情和无课状态。

[PC04-B 教学班、成员与详情](PC04-B/README.md) · [48 张实拍](PC04-B/captures.csv) · [联网分组结果](PC04-B/checks.csv)。本机 `output/playwright/pc-restoration/PC04-B/index.html` 可切换双主题、原稿、名单及个人明细。

[PC04-C 师生资料、预览与共享](PC04-C/README.md) · [82 张实拍](PC04-C/captures.csv) · [21 组联网结果](PC04-C/checks.csv)。本机 `output/playwright/pc-restoration/PC04-C/index.html` 可对照 12 张原稿和双主题资料实拍。

[PC05-A 开课、签到与补签](PC05-A/README.md) · [36 张实拍](PC05-A/captures.csv) · [联网分组结果](PC05-A/checks.csv)。本机 `output/playwright/pc-restoration/PC05-A/index.html` 可切换师生签到、错误和审批状态，原稿和双主题实拍分别标注。

[PC05-B 互动、教师快问与学生快答](PC05-B/README.md) · [40 张实拍](PC05-B/captures.csv) · [联网分组结果](PC05-B/checks.csv)。本机 `output/playwright/pc-restoration/PC05-B/index.html` 可查看 8 张主稿及晴日、光序的对应状态，另有收卷后加分和未交草稿实拍。

[PC05-C 小结、复盘与下课](PC05-C/README.md) · [36 张实拍](PC05-C/captures.csv) · [联网分组结果](PC05-C/checks.csv)。本机 `output/playwright/pc-restoration/PC05-C/index.html` 可对照 5 张原稿，另外展示未发布、版本冲突与下课后状态。

[PC05-D 公共投影](PC05-D/README.md) · [32 张实拍](PC05-D/captures.csv) · [联网分组结果](PC05-D/checks.csv)。本机 `output/playwright/pc-restoration/PC05-D/index.html` 可对照共用原稿 3-02 和 3-07，另有投影待机和长题实拍。口令截图只保留无效示例。

[PC06-A 教师命题、组卷与发放](PC06-A/README.md) · [46 张实拍](PC06-A/captures.csv) · [26 组联网结果](PC06-A/checks.csv)。本机 `output/playwright/pc-restoration/PC06-A/index.html` 可对照 11 张主稿与 1 张跨组参考图。已验证生成失败保稿、不同学科、预检去重、发放丢回包重试、返回原资料和已发卷冻结。

[PC06-B 学生作业、长答、拓展与交卷](PC06-B/README.md) · [58 张实拍](PC06-B/captures.csv) · [27 组联网结果](PC06-B/checks.csv)。本机 `output/playwright/pc-restoration/PC06-B/index.html` 可查 19 份定稿和 30 张大图。已验证三万字符拓展、多图重试、断网跨布局保稿、交卷丢回包核验及实际到期补交。

[PC06-C 教师提交名单与批阅](PC06-C/README.md) · [46 张实拍](PC06-C/captures.csv) · [28 组联网结果](PC06-C/checks.csv)。本机 `output/playwright/pc-restoration/PC06-C/index.html` 可查 15 份参考图与 24 张大图。已核名单预览、连续评分、长文与手写附件、选人提醒、批量冲突和旧版保护。

[PC06-D 退回、订正与历史答卷](PC06-D/README.md) · [44 张实拍](PC06-D/captures.csv) · [29 组联网结果](PC06-D/checks.csv)。本机 `output/playwright/pc-restoration/PC06-D/index.html` 可查 9 张原稿、18 张大图及 82 种对照。已核重交、到期与延期、发布权限、更正和历史，见 [S168～S174](PC01/states.csv)。

[PC07-A 学生往期小结与教师复盘](PC07-A/README.md) · [52 张实拍](PC07-A/captures.csv) · [30 组联网结果](PC07-A/checks.csv)。本机 `output/playwright/pc-restoration/PC07-A/index.html` 可看 14 张原稿、24 张大图和 100 种对照。已核个人快答与收藏隔离、课件阅读、作业与批阅回跳、手记、加分、疑问带入和归档恢复，见 [S175～S185](PC01/states.csv)。

[PC07-B 学生学情、平时分与教师成绩台账](PC07-B/README.md) · [60 张实拍](PC07-B/captures.csv) · [31 组联网结果](PC07-B/checks.csv)。本机 `output/playwright/pc-restoration/PC07-B/index.html` 可看 18 张原稿、30 张大图和 116 种对照。已核本人已发布成绩、跨讲次分析、计分版本与更正、筛选和全量导出，见 [S186～S201](PC01/states.csv)。

[PC07-C 实验研学与课后同问](PC07-C/README.md) · [48 张实拍](PC07-C/captures.csv) · [32 组联网结果](PC07-C/checks.csv)。本机 `output/playwright/pc-restoration/PC07-C/index.html` 可看 5 张晴日原稿、21 张大图及 78 种对照。已核课程双入口、预约冲突与名单、预习撤权、匿名同问、发布预览、解答修订及题主反馈，见 [S202～S213](PC01/states.csv)。

[PC07-D 师生消息中心、班级群与定向通知](PC07-D/README.md) · [80 张实拍](PC07-D/captures.csv) · [33 组联网结果](PC07-D/checks.csv)。本机 `output/playwright/pc-restoration/PC07-D/index.html` 可看 26 张原稿、45 张大图和 152 种对照。已核成员私信返回、通知检索、清空期间新消息、丢包重试、退课后阻断旧预览与逐人送达，见 [S214～S228](PC01/states.csv)。

[PC07-E 师生小铃与授权执行](PC07-E/README.md) · [72 张实拍](PC07-E/captures.csv) · [34 组联网结果](PC07-E/checks.csv)。本机 `output/playwright/pc-restoration/PC07-E/index.html` 可看 11 张原稿、39 张大图及 114 种对照。已核对话、资料与原题并读、复讲、预览、名单变更、执行回执和私有周报，见 [S229～S242](PC01/states.csv)。

[PC07-F 个人中心、资料与设置](PC07-F/README.md) · [158 张实拍](PC07-F/captures.csv) · [35 组联网结果](PC07-F/checks.csv)。本机 `output/playwright/pc-restoration/PC07-F/index.html` 可看 47 张原稿、78 张大图及 352 种对照。角色捷径、选班、个人与公共设备、设置冲突、安全、隐私、帮助反馈及版本见 [S243～S273](PC01/states.csv)。

**PC07-A～F 用户已确认。** [PC08-A 全量复核](PC08-A/README.md) · [207 张原稿](PC08-A/screens.csv) · [1,050 项本轮实拍](PC08-A/pairs.csv) · [181 条功能](PC08-A/features.csv) · [285 个状态](PC08-A/states.csv) · [37 组联网记录](PC08-A/checks.csv) · [安卓边界](PC08-A/mobile.md)。

本机 `output/playwright/pc-restoration/PC08-A/index.html` 可切换原稿、前组、本轮和双主题对照。优先看同目录 `before-teacher.png`、`home-teacher.png` 与 `home-student.png`。教学工作台、学习首页和个人中心分流已复核。总图用户已确认。

2027-01-01　[PC08-B 本机交付与回退](PC08-B/README.md) · [环境与结果](PC08-B/checks.csv) · [截图目录](PC08-B/captures.csv) · [编号实测表](PC08-B/field.md)。

教师电脑热点联测确认 2 位学生签到、两轮抢答、教师快问与两份学生快答。联测服务中断后沿用原库恢复，课次与积分核对一致，下课成功并保存复盘。晴日、光序独立公共窗口及双人作业由浏览器验证。安卓 15 模拟器验证覆盖升级与师生操作。现场另有 1 次作业发放，两位签到学生均已交卷。一份退回后已保存订正草稿，另一份待批阅。现场记录截至 16:28:19，已按用户决定归档。订正重交、确认评分、发布成绩、手机端反馈及实体投影等设备分项留待补验。本机已分装体验、评审、源码三份归档，保留 F117 资料预览缺口。沿用安卓内测 0.12.5。后续已[合并到主分支](https://github.com/mzsjlx/AfterBell/commit/ac179f50b8665d65642496a31a0b7629956a015e)，见[同学启动步骤](../../../README.md)和[交付记录](../../backend/STATUS.md)。
