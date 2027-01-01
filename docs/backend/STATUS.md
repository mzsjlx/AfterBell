# 铃后后端 · 当前进度与交接

## GitHub 团队内测 · PC08-B 主分支交付 · 2027-01-01

**PC08-B 已合并至 `main`。** [合并记录 ac179f5](https://github.com/mzsjlx/AfterBell/commit/ac179f50b8665d65642496a31a0b7629956a015e) · [同学启动步骤](../../README.md) · [双机联测](android.md) · [六页 Word 表](../desktop/restoration/PC08-B/PC08-B-双机与投影实测表.docx) · [分环境验收](../desktop/restoration/PC08-B/checks.csv) · [GitHub 自动检查](https://github.com/mzsjlx/AfterBell/actions/workflows/phase-one.yml?query=branch%3Amain)

- **版本定位**　原主分支 `4446eeb`，交付分支 `codex/pc08-team-trial`，功能提交 `b03262a`，内测说明与空表 `298fda5`。合并树与交付分支一致。归档中的 888 个文件全部保留，增加一份空白测试表。原版演示、联网入口、安卓源码和 14 次数据库迁移随仓库交付。签名包、账号、数据库、日志、私人资料和本机归档不入库。
- **克隆与启动**　从 GitHub 独立检出交付分支，使用 Node 24、Docker Desktop、隔离测试库执行 `npm ci`、`npm run api:install`、`npm run android:prepare` 和 `npm run android:trial -- 127.0.0.1`。14 次迁移检查无差异。5184 入口与就绪接口均返回 200，密码模式和 3 个页面资源通过。已停止该回环会话并核对凭据清理。此电脑 Docker 默认地址池已满，验证使用单独的临时网络。
- **回归**　候选版独立检出后，API 契约一致。93 个演示文件和 96 个联网文件与归档时构建逐字节一致。63 个 API 构建文件中 60 个相同，3 个仅换行不同。演示复跑桌面首页、师生连续流程、手机外观和手机入口 4 组。隔离联网复跑晴日和光序课堂、公共投影和双人作业 2 组。以上均通过。完整云端任务状态以本次提交的 Actions 为准。本机验证材料在 `output/verification/pc08-github/`。
- **接续**　同学要看本轮教学工作台和学习首页，请用 5184 临时课堂。GitHub Pages 和 5173 为独立演示。用原安卓内测 0.12.5（12005）补测订正重交、单份评分发布、两人反馈、实体投影和系统文件。按下方 PC08-B 现场记录继续，浏览器结果与真机反馈分别登记。

## PC08-B · 课堂联测与交付 · 2027-01-01

**PC08-A 用户已确认。PC08-B 本轮按实测结果归档。现场作业核至订正草稿，余项下次补测。** [结果与回退](../desktop/restoration/PC08-B/README.md) · [分环境记录](../desktop/restoration/PC08-B/checks.csv) · [截图清单](../desktop/restoration/PC08-B/captures.csv) · [编号实测表](../desktop/restoration/PC08-B/field.md) · [迁移清单](coverage.csv)

- **现场**　用户确认两机已连接电脑热点。15:47:21 开课，2 位学生签到。两轮抢答共 4 条记录，教师快问 1 道，学生快答 2 份、3 个版本。服务中断后沿用原地址和原库恢复，无重复课次。15:56:07 下课，复盘保存成功。全部 6 条参与记录与加减分明细一致。现场只保留脱敏统计。临时库原定电脑时间 16:51 到期，交付包不含现场答卷。起初 7 次登录失败另记。后续两堂课分别在 16:17:19 和 16:22:31 开始，均已下课，各 1 人签到。两堂课与首堂双机课堂分别统计。
- **现场作业（截至 16:28:19）**　15:59:49 向一班 3 人发放，首堂签到的两位学生分别于 16:00:37、16:02:03 首次交卷。16:03:47 教师退回第二份首卷。16:25:48 该卷有 1 条新的订正草稿，仍为待订正，首卷保留。另一份待批阅。现场第 2 次交卷、教师确认评分和成绩发布记录均为 0，手机查看反馈待补测。用户决定先归档。见 B19～B23 和本机 `output/verification/pc08b/close-counts.txt`。
- **隔离验证**　修正教师电脑临时登录入口，普通站点继续支持原登录方式。演示分两次通过 11 组。联网课堂、作业、账号与扫码 4 组通过。晴日和光序各走一堂课，独立公共窗口清屏及隐私通过。两个学生浏览器分别交卷、读回各自反馈。安卓 15 模拟器验证 12003 覆盖至 12005、学生签到、教师继续上课及系统选择器取消。现场机型、实际入口类型和设备画面尚待反馈。
- **交付**　`output/delivery/AfterBell-PC08-B-20270101/` 下 Test、Review、Source 三包与摘要。本机 `output/playwright/pc-restoration/PC08-B/index.html` 有浏览器和模拟器截图，`output/verification/pc08b/` 留验证记录与 6 页 Word 表。独立目录恢复源码、安装依赖、重建接口和联网端，63 个 API 和 96 个前端文件逐项一致，课堂与作业再次通过。本机归档时使用 `main / 4446eeb` 加当时工作区。后续 GitHub 交付见上方合并记录。
- **下一步**　按编号表补实体投影、换码、手机前后台与断线恢复、系统文件写出和回读、订正重交、批阅发布和手机端反馈。保留 F117 逐页 PDF、页码引用与演示文稿播放缺口。新一轮使用独立临时会话，重新发放并退回其中一份。先查第 2 次交卷回执与原卷，再逐份确认评分、分别发布和核对个人反馈。

## PC08-A · 全量复核与边界保护 · 2027-01-01

**PC07-F、PC08-A 用户已确认。PC08-A 已完成本机逐屏复核与回归。** [结果与回退](../desktop/restoration/PC08-A/README.md) · [图号](../desktop/restoration/PC08-A/screens.csv) · [功能](../desktop/restoration/PC08-A/features.csv) · [状态](../desktop/restoration/PC08-A/states.csv) · [分组结果](../desktop/restoration/PC08-A/checks.csv) · [安卓边界](../desktop/restoration/PC08-A/mobile.md) · [迁移清单](coverage.csv)

- 本机 `output/playwright/pc-restoration/PC08-A/index.html` 与同级 `PC08-A-compare.zip`。重点看 `before-teacher.png`、`home-teacher.png`、`home-student.png`。教师登录后进入教学工作台，学生进入学习首页，个人中心独立。双主题共 136 次布局检查，另存 36 张边界实拍。开新窗口、后退、刷新、键盘与焦点、手机四入口、短屏和模拟缩放已核。
- 207 张原稿分为 200 张操作对照、5 张层级示意和 2 张阅读区参考。对应 293 个角色页面状态，其中 98 个缺独立原稿。1,048 张前组图摘要未变，1,050 项本轮实拍含 10 项跨组复用。补拍 8-07 双主题上传中。图册全部 2,305 张图经本机预览核验。181 条 F/N 与 285 个状态已回查，未将关联脚本折算成每步单独实测。
- 教务复测 S274～279。修正切换及返回的草稿保护、连续指派的发放权重置、晚到文件覆盖与超限预览问题。复现同出口登录等待 500 及拥堵期间教师读取课堂详情 500。仅在验证前取地址锁失败时先回滚、释放连接再有限重试。六个请求等待时原课堂仍可读，超时明确返回 503，恢复后重试通过。
- 演示 9 组桌面、2 组手机分批通过。隔离联网 37 组共 39 个脚本分批通过。最终登录修复后重跑账号及教学组织、教务、课堂、桌面边界、小铃与手机融合 6 组。后端 232 项通过，接口契约与恢复验证通过，源库未变，本次恢复样本附件为 0。未发送真实短信、接入外部模型或重打安卓包。
- 开工前局部副本 659 份及 `auth.test.mjs` 单独副本留在 `output/verification/pc08a/before/`。详见同级摘要清单及各轮日志。保留前组工作区，未合并或推送。**下一步 PC08-B** 按[实施单](../desktop/restoration/groups.md)以教师电脑、两部独立安卓手机和教室投影联测，核对系统文件和返回，整理遗留问题及可恢复交付版本。本组使用独立浏览器窗口和安卓替身，实体结果留空。

## PC07-F · 个人中心、设置、安全与支持 · 2027-01-01

**PC07-A～F 已获用户确认。PC07-F 已接入联网 PC，浏览器回归与图册核验完成。** [实施和回退](../desktop/restoration/PC07-F/README.md) · [158 张实拍](../desktop/restoration/PC07-F/captures.csv) · [35 组联网结果](../desktop/restoration/PC07-F/checks.csv) · [分组实施](../desktop/restoration/groups.md) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S243～S273、40 项 PC07-F 功能已登记。师生个人中心、身份资料、个性化预览、通知、阅读、缓存、安全、隐私、帮助、反馈、关于及协议已对照。换教学班后实测成员及台账请求和权重试算选中班级，正式成绩仍走台账。验证双窗口编辑冲突与重读、模拟断网重试、反馈和安全表单跨断点保稿、取消离开、公共设备与远程退出。
- 演示 9 组通过，含设置子页 80 次。联网本机隔离数据库分批通过 35 组共 37 个脚本。后端首次完整运行有 1 项双班同步超时，原条件复跑 231 项通过，接口契约和数据库恢复通过，源库未变，样本附件数为 0。未重新打包或连接真机，未发送真实短信，未验证实体设备权限或应用商店更新。
- 本机 `output/playwright/pc-restoration/PC07-F/index.html` 和同级 `PC07-F-compare.zip`。47 张定稿、49 个角色页面状态、78 张大图、352 种对照与离线包 286 项已核对。个人资料、身份列表、注销申请和反馈记录无独立定稿，单列双主题实拍。前组 890 张实拍未改。
- 本组临时测试库已停。开工前局部备份按目录复核为 588 份文件和 1 份工作区清单，见 `output/verification/pc07f`。用户已确认，进入 PC08-A 全量复核与边界保护。

## PC07-E · 师生小铃与授权执行 · 2027-01-01

**PC07-D 用户已确认。PC07-E 联网 PC 接入、本机回归和对照图册核验完成，晴日与光序已获用户确认。** [本组实施与回退](../desktop/restoration/PC07-E/README.md) · [72 张实拍](../desktop/restoration/PC07-E/captures.csv) · [34 组联网检查](../desktop/restoration/PC07-E/checks.csv) · [分组实施](../desktop/restoration/groups.md) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S229～S242 已在本机复核。保留本人查课及小铃工作台两个入口。搜索只预填，按班和来源保存草稿。历史按本人提问检索并重新核验权限，原题或资料与回答并读，打开历史不增加课件已读。教师可核对未交、查看课堂疑问和复讲、带入出题。保留手机布局和演示数据。
- 发卷、定向私信、班群通知和合班下课先核范围再执行。模拟同人数换成员、实际测试退课使旧预览失效。发卷、私信和下课模拟成功后断响应，均只确认一次并从原审批读取结果。私有周报授权、暂停、恢复、取消和保留历史通过。听写及外设异常用浏览器模拟，模型使用本地模板，未接外部模型、实体麦克风或真机，未向真实学校投递。
- 演示 9 组、联网 34 组共 36 个脚本、后端 231 项、接口契约及数据库恢复检查通过。恢复样本附件数 0，源库未变。复跑消息转同问和小铃关联组通过。旧运行时图片路径和分块提示详见本组实施。测试库已停，日志及开工前局部备份在 `output/verification/pc07e`。
- 本机 `output/playwright/pc-restoration/PC07-E/index.html`，同级 `PC07-E-compare.zip`。11 张原稿，26 个状态，39 张大图，114 种对照、125 个归档文件核验通过。前组 818 张实拍校验未变。无独立原稿的 15 个状态标为双主题实拍。已进入 PC07-F。

## PC07-D · 消息中心、班级群与定向通知 · 2026-12-31

**PC07-C 用户已确认。PC07-D 联网 PC 接入、浏览器回归与图册验证完成，用户已确认双主题。** [本组实施与回退](../desktop/restoration/PC07-D/README.md) · [80 张实拍](../desktop/restoration/PC07-D/captures.csv) · [33 组联网检查](../desktop/restoration/PC07-D/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S214～S228 已核。师生会话与正文并列，详情打开时切换为正文与详情并列。测试成员私信原班返回、群内搜索与定位、系统通知、匿名同问、未读、失败保稿、置顶和免打扰。清空确认期间的新消息、本人的草稿和他人记录保留。普通通知确认前再次读取成员，实测退课后旧预览被阻止。未交催交与小铃定向私信分别验证，两位目标学生各自收件，没有发到班群。
- 演示 PC 9 组、联网 33 组共 35 个脚本、后端 231 项和契约及恢复检查通过。恢复样本附件数 0。未改数据库结构。仅本地隔离学校和浏览器，未做真实学校投递、真机或外部模型验收。
- 本机 `output/playwright/pc-restoration/PC07-D/index.html` 与同级 `PC07-D-compare.zip`。25 张本组原稿和 1 张关联图，80 张实拍，45 张大图。152 种组合、154 个归档文件校验通过。开工前 518 个局部文件另存，前组 738 张实拍散列未变。下一组为 PC07-E 小铃与授权执行。

## PC07-C · 实验研学与课后同问 · 2026-12-31

**PC07-B 用户已确认。PC07-C 联网 PC 与浏览器回归完成，用户已确认双主题。** [实施与回退](../desktop/restoration/PC07-C/README.md) · [48 张实拍](../desktop/restoration/PC07-C/captures.csv) · [32 组联网检查](../desktop/restoration/PC07-C/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S202～S213 已核。学生课内和侧栏入口各自返回正确位置，工位按服务器余量更新，两人抢最后一席仅一人成功。教师可查名单。另测资源撤权、匿名同问、仅题主反馈、带原题进入小铃、项目与提问失败留稿、教师答复预览及修订。旧抽屉、工具集合及教师旧广场边界保留。
- 构建通过。演示 PC 9 组分两次完成，联网 32 组共 34 个脚本通过。后端 231 项、契约和恢复检查通过，恢复样本附件数为 0。没有数据库结构改动。仅使用隔离测试学校，不含真机、校方实际排期、外部视频实播和真实模型验收。
- 本机 `output/playwright/pc-restoration/PC07-C/index.html` 与同级 `PC07-C-compare.zip`。5 张晴日原稿、48 张实拍、21 张对照大图。图册 78 种组合及压缩包 77 个文件已核验。光序标为跨外观，9 个无独立原稿的状态两侧均为实拍。局部副本 507 个文件，前组 690 张实拍校验未变。已进入 PC07-D 消息中心、班级群与定向通知。

## PC07-B · 学生学情、平时分与教师成绩台账 · 2026-12-31

**PC07-B 联网接入及浏览器检查完成，用户已确认双主题。** [实施、限制与回退](../desktop/restoration/PC07-B/README.md) · [60 张实拍](../desktop/restoration/PC07-B/captures.csv) · [31 组联网结果](../desktop/restoration/PC07-B/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S186～S201 覆盖本人学情、成绩构成、章节与表现、错题与拓展，以及班级分析、个人平时分、试算、暂记、确认、发布、更正和全量导出。学生发布前不可见，更正 88.6 → 90，教师 90 人筛选导出和打印内容、180 人全班 CSV 已核对。
- 本地隔离库检查 231 项通过，契约与恢复验证通过，恢复样本附件 0。演示 PC 9 组、联网分组 31 组共 33 脚本通过。原有核心组、资料组重跑，缩放导致失分题收起的问题已修复并通过旧成绩回归。未测生产环境或真机，未改库表结构。
- 本机 `output/playwright/pc-restoration/PC07-B/index.html` 及同级 `PC07-B-compare.zip`，18 张光序原稿、60 张实拍、30 张大图。晴日标注跨外观，录入与更正用双主题实拍。局部备份 494 个文件，前组 630 张实拍逐一校验未变。已进入 PC07-C 实验研学与课后同问。

## PC07-A · 学生往期小结与教师复盘 · 2026-12-31

**PC07-A 已完成，用户已确认晴日和光序。** [实施与回退](../desktop/restoration/PC07-A/README.md) · [52 张实拍](../desktop/restoration/PC07-A/captures.csv) · [30 组联网结果](../desktop/restoration/PC07-A/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- S175～S185 已接入联网 PC。学生按课程与日期回看、收藏、快答、答疑、课件和巩固。教师手记、同频、快问原文、互动加分、疑问、备课与原课堂跳转通过。按权限先检索后分页，合班隐藏信息不参与计数。学生语文课件封面不会触发已读。学生交卷、教师确认发布、学生从同一小结打开批阅结果已实测。
- 本地演示 PC 9 组通过。联网分组重跑共 30 组 32 个脚本通过，首次并行失败及重试见实施单。联网构建通过，保留原有资源和分块提示。后端 231 项通过，课堂另跑 7 项，接口定义一致。恢复校验通过，源库未变，本轮恢复样本无附件。未接外部 AI，未做真机或实体投影验收。
- 本机 `output/playwright/pc-restoration/PC07-A/index.html` 与同级 `PC07-A-compare.zip` 已核验。14 张原稿、52 张实拍、24 张大图，跨主题和无独立稿已注明。旧组 578 张实拍哈希未变。本组前局部副本在 `output/verification/pc07a/before`，含 484 个文件。当前工作区未提交。
- 用户已确认，继续按 [PC07-B](../desktop/restoration/groups.md) 继续学情、平时分与成绩台账。

## PC06-D · 联网 PC 退回、订正与历史答卷 · 2026-12-31

**PC06-A 至 D 的晴日与光序均已获用户确认。PC07-A 见上。** [实施与回退](../desktop/restoration/PC06-D/README.md) · [44 张实拍](../desktop/restoration/PC06-D/captures.csv) · [29 组检查](../desktop/restoration/PC06-D/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。依据 4-06～09、4-14、5-12～13、8-21、8-26 还原 S168～S174。教师可退回、按题对照、核对附件、确认、独立发布、更正，学生可查看退回原因、订正、回看反馈与各次答卷。待订正单列，确认未发布时隐藏分数和评语。未改后端业务、数据库结构或演示端。
- 隔离学校同一份电路原理作业，教师暂记 88 分退回，学生重交长答和附图。确认 92 分后仍不可见，发布后学生看到分数及授权答案。更正为 91 分后仍可查原发布 92 分，旧退回卷不显示后来开放的答案。其他学生无法打开该卷及附件。另测真正到期后禁止重交、教师延期、保留原答与两次说明。按标题查找原教学班讲义通过，未单独发放校库来源作业。
- 联网构建与分批 29 组、31 份脚本通过。演示构建与 PC 四组、后端 231 项、类型与隔离恢复通过，源库未变，恢复样本无附件。此前 534 张实拍哈希未变。未测真实学校或实体设备，未打包、发布或推送。
- 本机 `output/playwright/pc-restoration/PC06-D/index.html` 有 82 种对照。相邻 `PC06-D-compare.zip` 含 9 张原稿、44 张实拍、18 张大图、图册和清单，共 74 个文件，逐项校验通过。历史初交、发布前与更正用双主题实拍并标注。局部副本和复核日志见 `output/verification/pc06d/`。

## PC06-C · 联网 PC 教师提交名单与批阅 · 2026-12-31

**PC06-C 教师提交名单与批阅的晴日、光序视觉已获用户确认。PC06-A 至 C 均已确认。PC06-D 见上。** [实施与回退](../desktop/restoration/PC06-C/README.md) · [46 张实拍](../desktop/restoration/PC06-C/captures.csv) · [28 组检查](../desktop/restoration/PC06-C/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。依据 4-01～05、4-10～13、8-10～11、8-21、8-27 复原任务列表、提交名单、预览、未交提醒、整卷与评分栏、原卷和采纳范围。L-04～05 单列为早期结构参考。保留按人、逐题分与题评、总评、草稿、旧版记录、初核、退回、确认与独立发布。未改后端、数据库和演示业务。
- 教师整卷调整 79 → 84 后确认并批下一份，未串分或串评语。另一窗口退回、学生重交时，旧窗口保留本页评分并禁止覆盖。长文 91 分与评语回读、未发布隔离、批量遇到并发草稿跳过、名单原题返回、勾选切窗及消息单人催交通过。180 人长标题用浏览器模拟，任意勾选多人只验预览，未连批量 AI 模型。
- 联网构建通过。分批 28 组、30 份浏览器脚本通过。演示构建与 PC 四组通过，后端 231 项、接口类型和隔离恢复校验通过，源库未变，恢复样本无附件。实拍覆盖两主题 13 状态，名单和整卷各六尺寸。前组 488 张实拍哈希未变。
- 本机 `output/playwright/pc-restoration/PC06-C/index.html` 支持 116 种对照。相邻 `PC06-C-compare.zip` 含 15 份参考图、46 张实拍、24 张大图和清单，共 88 个文件，解压逐项校验通过。局部副本和日志见 `output/verification/pc06c/`。未测真实学校和实体设备，未发布或推送。

- 2026-12-31 收到用户确认后，复核本组 46 张实拍的 SHA-256 及离线包 88 个文件的完整性。仅更新视觉结论，原功能测试、模拟范围与设备验收记录保持不变。
- PC06-D 已核对 S168～S174、8 张本组原图及共用的 8-21，9 张原图均与索引哈希一致。同卷联调与视觉对照记录已移至本页 PC06-D。

## PC06-B · 联网 PC 学生作业、长答、拓展与交卷 · 2026-12-31

**PC06-A 用户已确认。PC06-B 功能和双主题实拍完成，用户已确认。PC06-C 见上。** [实施与回退](../desktop/restoration/PC06-B/README.md) · [58 张实拍](../desktop/restoration/PC06-B/captures.csv) · [27 组检查](../desktop/restoration/PC06-B/checks.csv) · [功能清单](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。按 4-15～16、5-05～11、5-14～18、8-12～14、8-28、8-32 复原作业与课程练习、阅读和讲义对照、题卡、长答多图、限时作答、拓展笔记、离线提示、复核与回执。沿用原会话、服务器时限和权限。列表只显示接口提供的状态与提交进度。资料标题可搜索，未引入私有原件。未改后端和数据库。
- 联网构建通过。累计 27 组、29 份浏览器脚本通过。专项覆盖双主题、两页六尺寸、三万字符拓展回读、原答与回执不变、分小问重入、图片取消与失败重试、断网跨布局保稿、漏答定位、交卷丢回包只提交一次、实际到期后申请补交及批准重交。离线稿只保留在当前页面。后端 231 项通过，OpenAPI 与在线类型一致，隔离库恢复验证源库未变，恢复样本无附件。演示构建及 PC 演示四组另测通过。
- 本机 `output/playwright/pc-restoration/PC06-B/index.html` 与 `PC06-B-compare.zip`。19 份定稿、58 张实拍、30 张大图，图册 116 种组合可读。前组 430 张实拍内容不变。局部副本和验证日志在 `output/verification/pc06b/`。未测实体设备和正式考试，未发布或推送。PC06-D 待做。

## PC06-A · 联网 PC 教师命题、组卷与发放 · 2026-12-31

**PC05-D 用户已确认。PC06-A 功能和实拍完成，用户已确认视觉。学生组见上方 PC06-B。** [实施与回退](../desktop/restoration/PC06-A/README.md) · [46 张实拍](../desktop/restoration/PC06-A/captures.csv) · [26 组检查](../desktop/restoration/PC06-A/checks.csv) · [功能清点](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。按 2-01～08、8-15、8-16、8-25 复原双主题，已发长文参考 PC06-C 的 4-12。设置、三栏审题、长文阅读、发放预检、回执和原卷沿用真实权限与数据。回到原资料页保留选择，顶部显示发放结果。生成使用本地模板，题面和标准答案由教师核对。未改后端接口、数据库及正式考试能力。
- 隔离学校实测语文已发原卷、电路原理组卷、三班 5 份去重 4 人、两班四人分班截止、发放丢回包重试和题库换版后冻结原题。模拟生成失败、追加分页、失效班和补交审批重读。测试中编辑切换手机宽度及双窗换肤保稿。已修正旧脚本从独立原题页返回后再刷新名单。
- 联网共 26 组 28 脚本通过，演示另测桌面 4 组通过，后端 231 项通过。OpenAPI 一致，隔离恢复确认权限与源库未改，样本未含附件。本组测试数据库容器已停止。无真实学校、实体设备、外部模型、发布或推送。实体设备验收另计。
- 打开本机 `output/playwright/pc-restoration/PC06-A/index.html`，或解压相邻 `PC06-A-compare.zip`。12 张原稿、46 张实拍、18 张 3056×2240 大图、92 种切换和离线包 79 项已核验。前十组 384 张实拍校验值未变。局部副本及验证日志在 `output/verification/pc06a`。

## PC05-D · 联网 PC 公共投影 · 2026-12-31

**PC05-C 用户已确认。PC05-D 功能与双主题视觉已确认，后续见 PC06-A 教师命题、组卷与发放。** [实施与回退](../desktop/restoration/PC05-D/README.md) · [32 张实拍](../desktop/restoration/PC05-D/captures.csv) · [25 组检查](../desktop/restoration/PC05-D/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。依据共用原稿 3-02、3-07 复原晴日、光序独立投影。只公开口令或经教师核对的题面，不带课程班级、名单、回答和教师操作区。教师本人仍须检查题面文字。实测使用隔离学校口令，图册改用无效示例。教师「快问」、学生与公开屏「快答」。无后端接口及数据库变更。
- 教师、学生及独立窗口验证拦截、保护脚本未启动和迟到、暂停、Esc、关闭重开、换码签到、取消与确认、真实快答、收卷、断网重连、通信停滞超时、下课及撤销任教后清屏。修正大字行框溢出、三行题面折行和插画接缝。两套外观七尺寸通过，500 字另测 1024×640。联网 25 组共 27 个脚本、演示版 4 组分批通过。干净构建后三组重点联测再次通过。
- 后端 231/231、契约及恢复演练通过，源库不变，恢复样本无附件。临时测试库已停。日志在本机 `output/verification/pc05d`。Vite 仍提示主包体积和旧移动端图片路径。未推送、部署或打安卓包。
- 打开本机 `output/playwright/pc-restoration/PC05-D/index.html`。2 张定稿、32 张实拍、4 张大图、60 种对照、离线包 41 项均校验通过。前九组 352 张实拍未变。未使用真实学校、外部模型、手机或实体投影设备。扩展屏与教室实机归 PC08-B。

## PC05-C · 联网 PC 学生小结、教师复盘与下课 · 2026-12-31

**PC05-B、C 用户已确认。本组双主题实拍完成。后续见 PC05-D 公共投影。** [实施与回退](../desktop/restoration/PC05-C/README.md) · [36 张实拍](../desktop/restoration/PC05-C/captures.csv) · [24 组检查](../desktop/restoration/PC05-C/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。学生小结、个人收藏、节奏、自测预填，教师复盘生成、草稿复核、版本冲突和下课确认已接入。保留课堂专用导航及课后入口。统计来自现有接口，草稿仅存于当前身份和标签页内存，刷新会丢失。无后端接口、数据库结构或移动端课堂布局变更。
- 临时学校四个独立浏览器会话及教师额外标签，验证未发布隔离、2000 字编辑、双标签冲突、断网、保存及下课分步失败和成功后回执丢失。重试先核对原课次，写入后不再重复发布或下课。历史模拟 503 后只重读原班记录，师生回看同一课次第 5 版，第二节独立进入巩固组卷。第三节拦截待审补签，批准后仅下课，教师草稿仍在且未发给学生。联网构建、24 组共 26 个浏览器脚本和演示版 4 组分批通过。
- 后端首轮双班签到、次轮周报登录分别出现 500。暂停其他联测后，按原命令独立完成 231/231、接口契约和恢复演练。权限核验通过、源库不变，恢复样本无附件。保留本机 `output/verification/pc05c` 的 full.log、retest.log、isolated.log，间歇错误原因未定。本组临时测试库已停止。构建仍提示包体积及旧移动端资源路径。
- 本机 `output/playwright/pc-restoration/PC05-C/index.html`。5 张定稿、36 张实拍、9 张大图，66 种对照及离线包 53 项校验通过。前八组 316 张实拍未变。未连接真实学校、外部模型、手机或实体投影设备。未推送、部署或打包安卓。历史、消息及小铃工作台完整视觉归 PC07-A、D、E。

## PC05-B · 联网 PC 课堂互动、抢答、教师快问与学生快答 · 2026-12-31

**PC05-A、PC05-B 用户已确认。PC05-B 功能、回归和双主题实拍完成。后续见 PC05-C。** [实施与回退](../desktop/restoration/PC05-B/README.md) · [40 张实拍](../desktop/restoration/PC05-B/captures.csv) · [23 组检查](../desktop/restoration/PC05-B/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。抢答获准、点名与评价、教师编题与收集、学生整栏快答、提问同问、已讲与零反馈已接入。修正点名顺序与评价对象、缺勤禁批、课后只读统计、编辑区受限和短屏按钮越界。学生互动记录仅本人可见，文字快答在收卷后且下课前可评分。答复、署名提问补可选只读时间，匿名提问不附时间。无数据库结构和写入规则变更。
- 临时学校四会话验证举手撤回、审批、随机和指定点名、旧标注、两轮快问、500 字题面与 6000 字回答、跨标签冲突、断线、收卷草稿、加撤分、节奏、匿名与小铃自测返回。另模拟第四份回答翻页。联网版 23 组共 25 个浏览器脚本分批通过，演示版 4 组通过。初次短屏位置检查未过，修改后六尺寸双主题重跑通过。构建、契约、后端 231 项和恢复演练通过，恢复样本无附件，源库未变。临时库已停。Vite 仍提示主包体积偏大。
- 本机 `output/playwright/pc-restoration/PC05-B/index.html`。8 张定稿、40 张联网实拍、12 张对照大图，76 种对照解码和离线包 63 项校验通过。前七组 276 张实拍未变。未连真实学校、外部模型、实体手机或教室投影设备。未推送、部署或打包。完整公共投影归 PC05-D。

## PC05-A · 联网 PC 开课、签到与补签 · 2026-12-31

**PC04-C、PC05-A 用户已确认。PC05-A 的功能和双主题实拍完成。后续见 PC05-B。** [实施和回退](../desktop/restoration/PC05-A/README.md) · [36 张实拍](../desktop/restoration/PC05-A/captures.csv) · [22 组检查](../desktop/restoration/PC05-A/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。教师左侧展示口令与到课进度，右侧名单按姓名、学号与状态检索，支持补签审批和更正。学生四位口令明确提交，错误、待审批、已签与被拒分开显示。课堂侧栏按角色分流，资料、练习、互动、反馈及复盘入口保留。授课讲次改为开课时的同日快照，未改数据库结构和写入协议。
- 临时学校三会话验证人数 0 → 1 → 2、换码、重试、刷新续课、投影预览与暂停、跨页合班上限 20 班，另模拟断线、过期响应、409 和 404。演示版 4 组通过，联网版 22 组共 24 个浏览器脚本分批通过。中断前的失败不计通过，恢复 Docker 后重跑。构建、契约、后端全量 231 项和隔离库恢复演练通过，源库未改变。恢复样本不含附件。已停止本组隔离库。Vite 仍提示主包体积偏大。
- 本机 `output/playwright/pc-restoration/PC05-A/index.html`，同目录 `matched.png` 为同外观原稿对照。4 张原稿、36 张实拍、5 张对照大图，64 种对照解码和离线包 48 项校验通过。之前六组 240 张实拍未变。未使用真实学校、实体手机或教室投影设备，未推送或部署。完整公共投影外观归 PC05-D。

## PC04-C · 联网 PC 师生资料、预览与共享 · 2026-12-30

**PC04-B、PC04-C 用户已确认。PC04-C 已接入、回归和实拍。后续见 PC05-A。** [操作与回退](../desktop/restoration/PC04-C/README.md) · [82 张实拍](../desktop/restoration/PC04-C/captures.csv) · [21 组检查](../desktop/restoration/PC04-C/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。教师个人资料左选右看、按班共享、跨页多选、合并出题、课程分组、上传和分班重试已接入。学生端按打开记录展示最近阅读，支持收藏、授权下载、正文缩放、检索、小铃导读及关联作业。长文、权限、版本和上传用独立页面。课次按开始时间识别，PDF 等按真实补充正文和原件权限展示。缺逐页阅读、页码、引用定位与课件播放。
- 前端构建、接口契约、演示 3 组和联网 21 组共 23 个浏览器脚本分批通过。末次构建复测 core、desktop、materials、papers 和 pc-materials。模拟了上传失败、第二班回执丢失与练习重试，实测同一教师另一标签撤回后旧选择被拒绝、末页清空可返回。Vite 主包体积仍有提示。未改后端、数据库结构和演示资料，未使用真实学校、外部模型或实体设备，未发布。已停本组隔离测试库，保留原本机两库。
- 本机 `output/playwright/pc-restoration/PC04-C/index.html` 与同级 `PC04-C-compare.zip` 含 12 张参考、82 张实拍及 10 张大图。180 种对照解码、离线包 107 项和前五组 158 张实拍校验通过。完整边界与后续验证见本组记录。

## PC04-B · 联网 PC 教学班、班级成员与个人明细 · 2026-12-30

**PC04-A 课程与日程已获用户确认。本组功能和实拍完成，视觉已获用户确认。PC04-C 资料、预览与共享已接续。** [实施与回退](../desktop/restoration/PC04-B/README.md) · [48 张实拍](../desktop/restoration/PC04-B/captures.csv) · [联网检查](../desktop/restoration/PC04-B/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。教师班级主页恢复授课横幅、班级事务与班级数据。晴日只显示 1-02 右侧教室画面，光序沿用历史小铃。保留合班、邀请、授课编辑、研学、资料、作业、批阅、成绩和课堂记录。双栏名单与独立明细按教学班和成员标识定位，行政班独立筛选。已发布成绩和最新课堂加分分开显示。
- 隔离学校测过同名班、两行政班合班、0/1/180 人、跨页选择与返回、五档分布与匹配全集 CSV 导出、台账与私信同人、草稿保护、非任教与只读教师权限。另模拟失权、名单加载失败、编辑冲突与拒绝复制。提醒与定向巩固只生成私信草稿，问小铃不带姓名学号。无后端、数据库结构和演示数据改动。
- 演示独立构建和 3 组回归通过。联网契约、构建、20 组共 22 个浏览器脚本分批通过。最后一次构建复测 pc-members、pc-courses、core、courses 和 messages。Vite 主包仍有体积提示，教室原图约 1.71 MB。已停止本组独立测试库，原本机两个库仍运行。未做生产学校、实体设备、真实模型或实体投影验证，未发布。
- 本机 `output/playwright/pc-restoration/PC04-B/index.html`、同级 `PC04-B-compare.zip`。6 张参考、48 张实拍和 6 张 3056×2240 大图。106 种组合解码通过，压缩包 62 项逐项验证。前四组 110 张截图全部与原清单哈希一致。6-19、8-22、8-23 只作跨阶段参考，PC07-B 的平时分台账与班级分析另验。

## PC04-A · 联网师生「我的课程」与课程日程 · 2026-12-30

**PC03-B 学生首页视觉已获用户确认。本组开发、联网实拍及浏览器回归已完成。用户已确认视觉并同意进入 PC04-B 教学班、成员与详情。** [实施与回退](../desktop/restoration/PC04-A/README.md) · [34 张实拍](../desktop/restoration/PC04-A/captures.csv) · [联网检查](../desktop/restoration/PC04-A/checks.csv) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。学生按 L-01、L-02、5-01、8-05 接入四列两层书架、列表、详情、继续学习与无课页。教师按 1-01 接入全部课程、单科授课安排、双班讲次和各班待批。保留创建、审批、邀请、退课、合班上课、编辑、成员、资料、作业、学情与研学入口。PC04-B、C 承接班级管理和资料内页。未改业务服务、数据库结构与演示数据。
- 虚构学校联测覆盖九门课分页、重修、教师姓名检索、按班搜索后进入整门课并返回、开课与进同一课次、下课等待、最近资料、日期及学期边界、切班后清除旧邀请码。验证待审限制、授课修改、退课取消和重加、重复/已用/过期邀请及携消息草稿取消和确认跨空间选课。过期在独立库通过调整测试邀请的到期时间验证。
- 演示版 desktop-courses、desktop-home、desktop-polish 三组通过。联网契约、构建及 19 组共 21 个浏览器脚本分批通过。末次构建后复跑双首页、桌面框架、课堂与本组专项。另以浏览器模拟目录失败重试与 101 条同名排课，最后一项进入正确教学班。Vite 主包仍有体积提示。仅停止本组临时库，原开发及测试库保留。未验收生产学校、实体机和实体投影，未发布。
- 本机 `output/playwright/pc-restoration/PC04-A/index.html` 和同级 `PC04-A-compare.zip` 含 5 张参考图、34 张实拍和 6 张 3056×2240 对照图。原稿没有单独的光序版本，图册标记为构图参考。日程及教师多科列表双列均为实拍。详情复用历史阅读小铃，书架封面为可变标题重绘，进度以实际已读份数为准。

## PC03-B · 联网学生学习首页 · 2026-12-30

**教师工作台视觉已获用户确认。学生首页开发、实拍与浏览器回归完成，用户已确认视觉并同意进入 PC04-A。** [实施与回退](../desktop/restoration/PC03-B/README.md) · [16 张实拍](../desktop/restoration/PC03-B/captures.csv) · [联网分组](../desktop/restoration/PC03-B/checks.csv) · [PC 计划](../desktop/restoration/README.md) · [功能对照](../desktop/restoration/scope.csv) · [迁移清单](coverage.csv)

- `main / 4446eeb` 本地工作区。学生桌面首页按 H-01 恢复晴日当前课程、右侧日历、下排书架与动态，按 H-02 恢复光序宽主课、日程、下排动态与课程列表。沿用 PC02 左栏和个人中心。保留全部课程、加入、课表、资料、作业、成绩、小结、研学和小铃等入口。未改数据库、后端接口或演示数据。
- 隔离学校验证按日选班、未开课等待、签到、课中浮条回到原课次快答、下课消失、草稿续写、交卷回执、已发布成绩和评语、切外观、退课后重新加入。另模拟跨页同名班、跨周、过期、订正、延期与失败重试。教师「快问」、学生「快答」。
- 演示构建与两组回归、联网构建和契约检查通过。18 组联网浏览器分批通过，共 20 个脚本。末次调整后复测学生与教师首页、桌面、移动端、课堂、互动、资料、研学、消息和小铃。主包仍有 Vite 体积提示。仅停止 PC03-B 独立测试库，保留原开发与测试服务。未测生产学校、真机及实体投影，未打包或发布。
- 本机 `output/playwright/pc-restoration/PC03-B/index.html` 可看三张 3056×2240 对照大图和 64 种组合。12 张课前首页将独立截图页时钟固定到当日北京时间 07:30，另有 4 张日历及课中操作图。离线包 `output/playwright/pc-restoration/PC03-B-compare.zip` 已逐项核验。既有 PC02、PC03-A 实拍保留。课程与日程内页留给 PC04-A。

## PC03-A · 联网教师教学工作台 · 2026-12-30

**教师首页开发、实拍与浏览器回归完成，用户已确认视觉并同意进入 PC03-B。** [实施与回退](../desktop/restoration/PC03-A/README.md) · [16 张实拍](../desktop/restoration/PC03-A/captures.csv) · [联网分组](../desktop/restoration/PC03-A/checks.csv) · [PC 计划](../desktop/restoration/README.md) · [功能对照](../desktop/restoration/scope.csv)。

- `main / 4446eeb` 本地工作区，保留 PC01 和 PC02 的既有改动。教师登录后从首页进入，晴日按 H-03 左授课卡、右近期课表、下方通栏批阅。光序按 H-04 通栏授课、下方左批阅摘要与右课表。资料、题库、创建课程、研学和课程小铃等放在主内容之后。原教师个人中心、学生、教务、手机及投影入口保留。
- 走正式学期、排课与课堂接口。验证双主题班级切换、讲次与教室、开课和续课、合班、两堂并行选回原课次、下课、指定批阅、个人中心返回和失败重试。批阅接口新增可选的 `dashboard:true`，按授权汇总前五项和班级截止，先统计全局待过目。保留旧请求，无数据库迁移。修正连续待审分页导致的提前停止，模拟空班、仅待审、跨两页待审后找到可用班级、跨页选班返回通过。
- 演示版构建及 desktop-home、desktop-polish 通过。联网构建、契约、25 项批阅与成绩接口测试、隔离学校 17 组共 19 个浏览器脚本通过。最后调整分页和宽屏字号后重跑 teacher-home、desktop、grade-batch 通过。仅停止本轮两个独立测试容器，未停原本的开发与测试服务。未在生产学校、实体设备、安卓模拟器或投影硬件验收，未发版。
- 本机 `output/playwright/pc-restoration/PC03-A/index.html` 可切换定稿、历史演示、最初联网和上一轮 PC02。三组大图分别为 teacher.png、teacher-states.png、teacher-changes.png。离线包 `output/playwright/pc-restoration/PC03-A-compare.zip` 已逐项验证。保留 PC02 原始截图。学生正文尚为过渡版，按 H-01、H-02 继续 PC03-B，课堂及批阅内页布局仍按 PC05、PC06 推进。

## PC02 · 师生桌面登录、身份与左栏 · 2026-12-30

**PC02-A、B 开发和浏览器回归完成，视觉待确认。下一组 PC03-A。** [本轮记录和操作去向](../desktop/restoration/PC02/README.md) · [实拍](../desktop/restoration/PC02/captures.csv) · [分组结果](../desktop/restoration/PC02/checks.csv) · [复原计划](../desktop/restoration/README.md) · [实施单](../desktop/restoration/groups.md)。

- 在 main / 4446eeb 工作区完成。联网宽屏师生登录后分别显示教学工作台、学习首页并选中首页。左下角账户菜单进入独立个人中心。保留教务、未选身份、投影与手机路径。左栏、授权搜索、设置、双主题预览、返回和草稿接原业务。修复快速缩放触发延迟后退，保留断线时原返回路径。未更改后端、数据库、安卓包或演示数据。
- 演示版 desktop-home、desktop-polish 通过。联网构建和接口契约通过，独立测试学校分组跑完 16 组，最终调整个人中心后重跑 core 和 desktop 通过。师生双主题各六档首页及五个附加页面，共 44 张实拍。已核对 16 张原图、48 张基线，8 张大图及图册见本机 `output/playwright/pc-restoration/PC02/index.html`。扫码用独立浏览器，未做实体扫码、真机、模拟器或实际投影验收。
- 首页正文是过渡布局。PC03-A 对照 H-03、H-04 接教师切班、开课与续课、近期课表、按班批阅进度，PC03-B 继续学生首页。课堂专门排版和教师快问、学生快答在 PC05 复核，个人与设置深层页留 PC07-F。已有 [PC01 回退点](../desktop/restoration/PC01/recovery.md) 保持不动。

## PC01 · 复原前保全与清点完成 · 2026-12-30

**下一组 PC02-A，登录与身份分流。** [阶段记录](../desktop/restoration/PC01/README.md) · [恢复与回退](../desktop/restoration/PC01/recovery.md) · [操作状态](../desktop/restoration/PC01/states.csv) · [联网数据差异](../desktop/restoration/PC01/data.md) · [实测与影响](../desktop/restoration/PC01/checks.md) · [下一组实施单](../desktop/restoration/groups.md)。

- PC01-A。`main / 4446eeb` 的工作区及外部 PC 资料独立保存到项目外的私有备份目录（快照编号 `20261230-191648`）。恢复到新目录，最终逐文件校验 127,096 + 32,851 份文件，12,401 个目录含 34 个空目录。Git 历史、工作区、暂存内容一致。另以 PostgreSQL 一致性导出开发和测试库，各 88 张表的隔离恢复核对通过。私有快照留本机同一磁盘，勿上传。临时课堂与系统凭据不属恢复范围。
- PC01-B。181 条 F/N 记录及 207 个图号均已对应到各自主组，拆为 285 条操作状态。35 项无直接原图，24 项专项测试依据待补，11 项能力待定，可重叠。确认联网宽屏两端都选中个人中心，学生课堂也显示快问。无参成绩摘要、按班汇总和单班近期任务字段不同，跨班五条和班级截止另核。保留登录、教学班、角色权限、合班、草稿、深链、管理、投影与手机专属路径。
- 恢复演练。两种前端构建、API 与契约、9 个桌面演示模块和联网 core、lessons、activities、grade-batch 四组定向回归通过。另用独立师生会话走完选课、开课、原课次返回、签到同步、换肤保稿、快问快答、收卷及作业详情，核单班、多班、跨校同名、空学期、授课权限及成绩状态。已将涉及的 17 行观察追加到 [coverage.csv](coverage.csv)，保留既有状态。
- 本机 `output/playwright/pc01/index.html` 可查原设计、恢复演示、联网改前和 285 条状态。`teacher.png`、`student.png`、`live.png` 是首页及课堂对照。内部图册 `output/playwright/pc01-review.zip` 共 316 个文件已复核。无业务代码变更，未跑完整联网套件，未做实体双机、实体投影或修复后视觉签收。下一步先读 S001～S023、S024～S040，再改桌面层。教师快问、学生快答，保留晴日和光序各自布局。

## 联网 PC 复原调研 · 2026-12-30

**计划已制定，下一步 PC01-A。** [总计划](../desktop/restoration/README.md) · [8 阶段 25 组实施单](../desktop/restoration/groups.md) · [复核与交付](../desktop/restoration/verification.md) · [原图索引](../desktop/restoration/screens.csv) · [功能和入口](../desktop/restoration/scope.csv)。

在 `main / 4446eeb` 核对 `6525db9`。原 PC 目录 41 个文件和 6 份桌面素材仍一致。第八批评审册收录 173 张旧图和 34 张修订图，207 个图号全部能在原功能表查到。清单分别保留 122 条原功能记录、38 个当前联网页面键与 21 个补充流程。分类和历史结论不代替本轮验收。

独立构建历史版，使用隔离临时学校登录联网师生，复现宽屏首页选中个人中心。记录师生、双主题、六视口的[48 张首页实拍](../desktop/restoration/baseline.csv)。本机 `output/playwright/pc-plan/index.html` 可查两端对照与 207 张原图，浏览器解码成功。离线图册 `output/playwright/pc-baseline-20261230.zip` 共 317 个文件，压缩包校验通过。图册与截图仅留本机，非项目备份。隔离测试容器已停止，未重启用户联测服务。

本轮仅调研与排期，未改业务、未做完整功能回归、视觉签收或实体设备验收，`coverage.csv` 原结论保留。下次先做 PC01-A 私有完整备份及独立恢复校验，再做 PC01-B 逐状态清点。PC02 恢复桌面框架，PC03-A 首先按 H-03、H-04 验教师登录、切班、授课与批阅，PC03-B 再看学生学习首页。手机、教务、投影及既有演示入口分别保护。

## 双机联测反馈 · 2026-12-30 18:45

用户截图显示联网电脑端已识别教师身份，页面标题为「教学首页」，左栏却选中「个人中心」。核对 `scripts/lesson-trial.mjs` 与 `src/online/Account.tsx`，确认联网宽屏首页使用 Profile 和 Dashboard，未沿用演示端 DesktopShell 和 TeacherDesktop 的「教学工作台」。浏览器功能测试未验收两者的视觉一致性。学生宽屏入口共用此分支，亦需对照。当前仅定位问题，未改界面或重启联测。用户可从「我的课程」进入电气 2401 的课程详情开始上课。下一步需对照 PC 定稿，验证联网数据、角色权限、班级选择与开课，双机结果待反馈。

## 本机双机联测准备 · 2026-12-30 18:31

0.12.5（12005）已按用户要求启动一次 75 分钟临时课堂。[主分支检查](https://github.com/mzsjlx/AfterBell/actions/runs/52726382609)三项通过。电脑端两次检查登录入口和两项健康接口均返回 200，三个测试身份已就绪。本地记录在 `output/verification/github-12005/trial-host-1831.json`。仅验证主机，未代替用户登录或签到。下一步按[测试表](../mobile/fusion/测试记录.csv)从 1.1 开始，记录两部手机的实际连接、签到人数、快问与快答。服务到期后需重新启动，以新地址和临时密码为准。

## 团队内测 · 0.12.5（12005）· 2026-12-30

**GitHub 主分支交接。** [合并记录 54bda28](https://github.com/mzsjlx/AfterBell/commit/54bda28f0d5895d2e54bc1c78f112149ffa293cd) 合入 `codex/team-trial-0.12.5`，保留原 `main` 历史。版本定位用 [trial-0.12.5](https://github.com/mzsjlx/AfterBell/tree/trial-0.12.5)。同学从 [README](../../README.md) 选择浏览器演示、联网开发或 [双机联测](android.md)。后端仍处于 P12 内测，移动端 U08.4，未上架。

- **交付范围**　前后端、Android 源码、14 次迁移、虚构名单、回归脚本、晴日与光序和 [41 项 Word 表](../mobile/fusion/铃后-安卓双机测试表-0.12.5.docx)及[备用 CSV](../mobile/fusion/测试记录.csv)。新检出不带原会议资料、工作底稿、数据库、账号、签名和归档。旧提交中的会议文件仍在历史里。维护者单独交付 U08.4 同签名试用包。下文的 output 链接属于本机历史证据。
- **克隆验证**　独立副本已执行 `npm ci`、`api:install`、`android:prepare`、`api:check`，对照归档复核 71 个演示文件和 24 个联网文件逐字节相同。63 个 API 输出中 60 个一致，3 个只有换行差异。开发 API、5174 页面及代理就绪检查均返回 200。5184 回环联测启动并完成退出清理。开发和测试容器使用独立项目及端口，已停用本轮验证容器。
- **功能证据**　122 项清单及 59 个扩展入口保留，6 行补充证据。本地克隆演示端 11 组通过，含师生双主题 80 次设置子页检查。独立克隆后端 229 项通过，恢复检查通过。GitHub 克隆复跑入口、账号、教务、名单导入、双主题移动布局、签到、两轮快问快答与投影。完整回归执行情况见 [GitHub Actions](https://github.com/mzsjlx/AfterBell/actions)。校验明细见本机 `output/verification/github-12005/`。
- **例外与下一步**　第一份仅代码的副本缺名单样例，完整提交已带齐。Windows 并行复测两次出现 Node 进程退出，完整新克隆单独复跑通过，原因未定。保留 U08.4 记录的偶发签到 500 观察项。两部实体机与实际投影设备均待反馈。组织者分发试用包，开启可信热点，按 1.1 起填写并脱敏回传。设备结果另记，不以模拟器或空白表代替。

### 交接复核

- **双主题测试复核**　[第二轮检查](https://github.com/mzsjlx/AfterBell/actions/runs/52723322911)的演示和契约通过，联网步骤定位到 `fusion`。本机原脚本连续 3 次通过，未复现远端的具体失败。发现消息入口异步恢复筛选的过程中，原测试可能重复点击班级群并改变筛选。改成等待消息就绪后明确选中班级群，用电路原理电气 2401 的会话验证草稿，等待封面与短屏滚动区就绪再操作。保留全部检查与失败退出码，提前执行该组，公开诊断仅使用固定步骤名。应用、签名包和标签保持不变。
- **本机记录**　修正后本机 Windows 的 Node 24.15.0 进程曾异常退出。换用 Node 24.22.3 配合 `--no-opt`，独立临时库连续 3 轮通过。记录在维护者本机 `output/verification/github-12005/replay-1.log` 至 `replay-3.log`。两项异常的根因均未确认。远端最终结果以[主分支检查](https://github.com/mzsjlx/AfterBell/actions/workflows/phase-one.yml?query=branch%3Amain)为准。真机与实际投影反馈待补。
- 从 GitHub 按默认命令克隆得到 `main`，`trial-0.12.5` 对应 `30aef5a`。512 个运行、构建和测试输入与复验副本一致。试用包内 APK 摘要、Word 和 CSV 已核对。GitHub Pages 恢复到本次演示构建，1366 与 390 宽度均可打开教师及学生首页。
- [候选分支检查](https://github.com/mzsjlx/AfterBell/actions/runs/52720066165)三项均通过。[版本标签对应的首次主分支检查](https://github.com/mzsjlx/AfterBell/actions/runs/52721459748)在数据库测试和恢复通过后，联网浏览器步骤退出码为 1。公开日志未标明具体子项，原因未定。后续提交仅补充测试诊断和交接说明。应用代码和安装包未变。
- [查看最新主分支检查](https://github.com/mzsjlx/AfterBell/actions/workflows/phase-one.yml?query=branch%3Amain)。联网脚本仍按 15 组执行 17 个浏览器流程，保留失败退出码。失败摘要标注准备、启动、测试脚本或清理阶段，以及单独复测命令。复测前先完成依赖安装和 `npm run android:prepare`。

## U08.4　最终复核与内部交付 · 2026-12-30

**0.12.5（12005）本地归档已完成。用户将实体双机验证交由同学后测。** 两台手机的结果和晴日、光序实机认可仍为空。后端为 P12。本轮未推送 GitHub、部署或上架，历史段落中的下一步与临时地址不代表当前状态。

[交付、限制与恢复](../mobile/fusion/U084.md) · [Word 测试表](../mobile/fusion/铃后-安卓双机测试表-0.12.5.docx) · [分项复核](../../output/verification/u084/acceptance.json) · [同学试用包](../../output/delivery/AfterBell-0.12.5-U084/AfterBell-0.12.5-Trial.zip)

- **归档**　保留工作区现有改动和未跟踪工程文件。源码、两端构建、API、14 次迁移、旧版参考包、签名摘要与核对记录在内部工程包。APK 仍为已验的 12005，未重签。三份 ZIP 分别解压比对。工程包供维护者使用。
- **验证**　112 个原件及双主题实拍索引一致，沿用 58 项通过、54 项已确认差异。新增 [181 项交接表](../mobile/fusion/U084-trace.csv)及 45 行迁移证据。独立目录恢复后 158 个文件逐字节一致。演示 11 组，联网复跑资料、签到和互动，12003 与 12005 解包检查，五类数据恢复 25 项通过。模拟器沿用 U08.3 记录。五轮集中签到均通过，原 500 根因待查。
- **接续**　后续按用户安排准备 GitHub 交接，检查未跟踪文件与排除项。由组织者开临时服务，收回两部手机的机型、系统、主题和测试表。先处理错班、丢稿、重复提交和隐私问题，再决定后续验收。勿将空白测试表当作实机结果。

## U08.3　安卓安装与覆盖升级 · 2026-12-30

**本轮应使用 0.12.5（12005），待两部实体机反馈。** 用户已认可 U08.2。后端仍为 P12，未部署、推送、上架或进入 U08.4。

[安装包](../../output/android/AfterBell-0.12.5-internal.apk) · [摘要与包信息](../../output/android/AfterBell-0.12.5-internal.apk.json) · [实拍](../../output/playwright/u083/index.html) · [分项结果与双机记录](../mobile/fusion/U08.md) · [安卓使用说明](android.md)

- **已做**　同包名、同证书升级，旧包保留。[分项证据](../../output/verification/u083/evidence.json)与 27 项迁移清单补记已更新。沿用晴日与光序，补构建号及版本日志。0.12.4 候选包取消文件选择时会一并关闭上传页。0.12.5 修正事件处理，解包复测保留草稿和原文件，主动退出仍需确认。Windows 联测脚本改为设置和回读当前用户独占的临时文件权限，失败则停止。未改业务、权限接口或数据库结构。
- **已验**　30 个包内文件、6 份样式和 9 份图像对账，Java 52 项通过。解包浏览器实测师生课程、签到人数 0→1→2、断网重试、教师快问、学生快答及归档。独立 Android 15 模拟器从 12003、12004 分别直升 12005，保留初装时间。12004 升级后地址与光序保留，新装默认晴日，师生登录、键盘、系统返回关闭应用信息、连续两次取消选文件保留上传页通过。演示全量见上轮。
- **待验**　电脑热点服务已启并自检。到期后需重开。待两部实体机的机型、系统、主题、升级、课堂与弱网结果。保留 U08.2 偶发签到 500 和本机临时进程退出观察项。后续先补双机记录，再做 U08.4。

## U08.2 记录

**2026-12-30　U08.2 本轮回归完成。** 用户已认可 U08.1。后端仍为 P12，下一步 U08.3。未制安卓包、推送或部署。

[实施单](../mobile/fusion/U08.md) · [实拍图册](../../output/playwright/u082/index.html) · [对照大图](../../output/playwright/u082/fixes.png) · [回归汇总](../../output/verification/u082/final.json) · [迁移清单](coverage.csv)

**已做**　修复联网独立投影按字符数估算导致多行快问裁切、演示端短横屏拓展书写区高度为零。两套主题均复测，保留教师快问、学生快答与原有交互。新增多行投影、演示书写和签到 500 后防重重试测试。未改服务端、权限或数据模型。

**已验**　演示 11/11，同一联网构建 15/15 组共 17 个浏览器脚本。PC 投影 20 项，含两名学生与独立窗口。学生 107 门、教师 108 个教学班，长文最多 11,898 字，模拟离线、换肤、旋转、附件、批阅、会话与跨班隔离。[完整后端复跑](../../output/verification/u082/backend-rerun.log) 229/229，契约、数据库恢复均通过。独立课堂统计 4 项、成绩对账 7 项另计。

**未结风险**　首次两班 70 人并发测试中，重复签到出现一次 HTTP 500。完整复跑和三次独立复测均 70/70、无重复无漏记。尚未确认首次 500 根因，保留首次日志和客户端模拟失败复测。实体设备、真实短信、相机、麦克风、外部模型和升级均未验。

**下一步**　U08.3 制作新签名内测包，核对资源和版本，做全新安装、覆盖升级、两部安卓与教师电脑联测。重点记录集中签到、重复提交、断网恢复、教师人数、横屏输入法及真实投影显示。若再次出现异常，先保留非敏感时间与错误类别再定位。

## U08.1 记录

**2026-12-30　移动端 U08.1 逐屏复核已完成，用户已认可 U08.1。** U07.4 已获认可。后端仍为 P12。未打包、未部署、未推送，实体设备暂缓。

[实施记录](../mobile/fusion/U08.md) · [图册](../../output/playwright/fidelity-eight/index.html) · [课堂大图](../../output/playwright/fidelity-eight/boards/25.png) · [首页修正前后](../../output/playwright/fidelity-eight/fix.png) · [逐屏表](../mobile/fusion/U08-screens.csv) · [功能追溯](../mobile/fusion/U08-functions.csv) · [迁移清单](coverage.csv)

**已做**　核对原稿 001–080、A01–A32，学生 66、教师 38、共用 8。晴日与光序均有对应实拍。58 项通过，54 项记录已核实差异，用户已认可本轮复核。修复晴日学生首页 001、A01、A32 教室被长讲次挤掉的问题。产品只改联网移动端首页样式，课程测试新增双主题五宽度回归。

**已验**　原功能与建议 122 项、新增入口 59 项均已追溯。163 项有浏览器局部操作证据，92–107 共 16 项仅追溯旧版去向，N33 首次连接及 N53 设备生命周期仅核对源码。本机隔离学校 40 份页面记录、848 张图，另有 15 组联网专项。教室位置、课中浮条与底栏、教师快问与学生快答、补签与归档、作业批阅、双端成绩、身份切换与恢复均有实测。[校验明细](../../output/verification/fidelity-eight/final.json)

**下一步**　已完成 U08.2，见本页顶部。实体安卓、真实短信、实体相机、系统权限、真实模型与升级未验。沿用已有 U01 恢复基线和本轮局部快照，勿覆盖当前工作区。

## U07.4 记录

**2026-12-30　移动端 U07.4 异常登录、身份切换、弱网与恢复完成开发和本机联网浏览器验证，用户已认可视觉。** U07.3 已获用户认可。后端仍为 P12，未打新包、未部署。

[实施记录](../mobile/fusion/U07.md) · [原版与当前](../../output/playwright/fidelity-seven-recovery/security-compare.png) · [切校](../../output/playwright/fidelity-seven-recovery/switch-compare.png) · [扫码](../../output/playwright/fidelity-seven-recovery/qr-compare.png) · [偏好](../../output/playwright/fidelity-seven-recovery/prefs-compare.png) · [全部对照](../../output/playwright/fidelity-seven-recovery/index.html) · [迁移清单](coverage.csv)

**已做**　沿用 077–079 与师生原版回放。登录提示、扫码确认与核对、身份卡、设备重连、偏好冲突恢复。修复切换响应丢失时仍显示原校的问题。只重查身份，同一身份保留草稿，已切换或无法核实身份时清除旧页面。保留远端撤销、取消切换、设置放弃与保存。未新增持久化账号数据，未改服务端权限。备份校验 320 个文件。

**已验**　[会话过期](../../output/verification/fidelity-seven-recovery/expiry.json)、[切校](../../output/verification/fidelity-seven-recovery/switch.json)、[扫码](../../output/verification/fidelity-seven-recovery/qr-extra.json)、[偏好冲突](../../output/verification/fidelity-seven-recovery/prefs.json)等 6 组，共 62 条操作记录、168 次宽度检查、98 张本轮实拍。[12 张大图和 66 组交互对照](../../output/verification/fidelity-seven-recovery/gallery-proof.json)，16 组同主题原版，50 组改前实拍。演示 4 组、联网 9 组、后端 37 项、接口契约及[索引审计](../../output/verification/fidelity-seven-recovery/audit.log)通过。见[交接校验](../../output/verification/fidelity-seven-recovery/handoff.log)。

**下一步**　已进入 U08.1，见本页顶部。真实短信、物理相机、实体手机、外部服务与签名升级仍待验。

## U07.3 记录

**2026-12-30　移动端 U07.3 师生我的、个人资料、个性化与账号设置完成开发和本机联网浏览器验证，用户已认可。** 用户已认可 U07.2 小铃。后端 P12 不变，未打新 APK、未用实体设备、未部署。

[实施与验收记录](../mobile/fusion/U07.md) · [师生我的原版与当前](../../output/playwright/fidelity-seven-profile/mine-compare.png) · [设置](../../output/playwright/fidelity-seven-profile/settings-compare.png) · [安全](../../output/playwright/fidelity-seven-profile/security-compare.png) · [完整图册](../../output/playwright/fidelity-seven-profile/index.html) · [迁移清单](coverage.csv)

**已做**　晴日票根与光序居中名片，真实课程、课堂、资料和作业统计，学情或台账、账号和工作区、双主题外观、通知与免打扰、阅读、缓存、学习目标、教师权重、隐私授权、帮助反馈及关于。独立个人资料没有原版单屏稿，按原名片信息和安全组件整合。资料头像使用姓名首字。授权、成绩和设备读取原服务。修正设备数预读阻挡改密、切换身份入口学校名缺失和教务窄屏折行。

**已验**　[98 个状态、196 张实拍](../../output/verification/fidelity-seven-profile/current.json)，[联网专属 14 张](../../output/verification/fidelity-seven-profile/network.json)，两项合计 336 次宽度检查。[原版区域核对](../../output/verification/fidelity-seven-profile/regions.json)、[图册检查](../../output/verification/fidelity-seven-profile/gallery.log)、[功能索引](../../output/verification/fidelity-seven-profile/audit.log)。演示 4 组，联网账号、教务、导航、课程、偏好、消息、小铃、扫码及隐私回归通过。接口契约、账号与偏好等 32 项后端测试通过。已在功能 28、59、69–91、101 补入证据。

**后续**　U07.4 已完成本机验证，见顶部。真实短信、相机与麦克风、实体安卓、升级服务和签名交付仍待验。不要将浏览器模拟计为真机结果。

## U07.2 小铃记录

**2026-12-29　移动端 U07.2 小铃 AI 助手完成开发与本机联网浏览器验证，用户于 2026-12-30 确认视觉。** 用户已认可 U07.1 师生消息中心。后端仍在 P12，未打新 APK、未上真机、未部署。

[实施和验收记录](../mobile/fusion/U07.md) · [学生双学科](../../output/playwright/fidelity-seven-agent/student-compare.png) · [教师首页与学生追问](../../output/playwright/fidelity-seven-agent/teacher-compare.png) · [同数据改前改后](../../output/playwright/fidelity-seven-agent/before-compare.png) · [全部对照](../../output/playwright/fidelity-seven-agent/index.html) · [功能清单](coverage.csv)

**范围**　底栏先展示小铃问候、三条常用提问和直接输入。原版聊天组件接回当前教学班、错题来源与勾选清单。右上书本可切班，更多按钮进入工作台，保留课程查询、资料检索、历史、记忆、审批、下课和私有周报。联网模板仍按服务端实际输出，未接真实外部模型或新语音服务。数据库和权限不变。

**实测**　[改前 9 张](../../output/verification/fidelity-seven-agent/prior.json)、[本轮 66 张及 99 项宽度检查](../../output/verification/fidelity-seven-agent/current.json)。双主题完成错题连续追问、回读原题、工作台返回、记忆隔离、预览修改、定向私信回执、周报授权暂停恢复取消。另验 [听写模拟与无接口提示、取消迟到、跳过和复制](../../output/verification/fidelity-seven-agent/direct.json)。[小铃接口与数据库 44 项](../../output/verification/fidelity-seven-agent/api-final.log)和 8 组联网浏览器检查最终通过。资料组首次 Windows 进程异常，独立复跑通过。[演示 4 组](../../output/verification/fidelity-seven-agent/demo.log)通过。 已补 11 项迁移证据，原有 122 项状态保留。

## U07.1 消息中心记录

**2026-12-29　移动端 U07.1 师生消息中心完成开发和本机浏览器验证，用户随后已认可。** U06 对账后用户同意继续。U07.2 结果见上。后端仍在 P12，本轮未打 APK、未验实体手机、未部署。

[实施和验收记录](../mobile/fusion/U07.md) · [学生对照](../../output/playwright/fidelity-seven-messages/student-compare.png) · [教师对照](../../output/playwright/fidelity-seven-messages/teacher-compare.png) · [通知对照](../../output/playwright/fidelity-seven-messages/notice-compare.png) · [全图册及改前记录](../../output/playwright/fidelity-seven-messages/index.html) · [功能清单](coverage.csv)

**范围**　恢复晴日和光序的学生收件箱、教师会话、私信、群聊、搜索与成员、快捷短语、工具和单班发通知。系统通知仅聚合当前可见的班级通知、课堂通知和作业提醒。支持跨页定位原文、已读同步、清空后安全返回。接口增加可选查询与返回字段，沿用学校、成员、权限和清空边界，未变更数据库结构。PC 与演示保留。

**实测**　[隔离学校联测](../../output/verification/fidelity-seven-messages/current.json)共 45 张当前实拍，12 张改前实拍，36 项宽度检查。另验跨窗口换肤、1800 字草稿和另一会话清空。学生 2 条、教师 4 条未读。取消发通知后群内仍有 2 条，确认后仅选中班级新增 1 条。[接口与数据库 35 项](../../output/verification/fidelity-seven-messages/api-final.log)、[消息](../../output/verification/fidelity-seven-messages/messages-final.log)等 6 组联网浏览器及[演示 3 组](../../output/verification/fidelity-seven-messages/demo.log)最终通过。首次并行运行中消息、成绩进程提前退出，分别重跑通过。11 条功能补入原清单，用户视觉和真机状态分开记录。

**后续**　核对 U07.1 图册后继续 U07.2 对话、来源、记忆、计划预览、授权确认、取消、回执和周报。设置中的通知偏好 078 归 U07.3。

## 先前记录

**2026-12-29　移动端 U06.3 师生跨端逐笔对账完成。** 用户已确认 U06.1 学生组和 U06.2 教师组视觉，U06 归档 12/12。下一组为 U07.1 消息，尚未开工。后端仍在 P12。

[U06 核对表](../mobile/fusion/U06.md) · [成绩更正](../../output/playwright/fidelity-six-reconcile/grades-compare.png) · [课堂复盘与小结](../../output/playwright/fidelity-six-reconcile/recap-compare.png) · [班级名单与历史](../../output/playwright/fidelity-six-reconcile/roster-compare.png) · [功能清单](coverage.csv)

**本次修正**　台账只把当前有效的交卷计入完成数，退回保留原卷，待重交、未交和缺交 0 分分开。补签被拒后课堂与往期小结一致。同频按所有轮次的反馈合并取整，23/40 为 58%。修正已归档单班讲次与个人加分记录顺序。未改计分规则、历史快照、主题样式和数据库结构。

**实测**　[师生联调](../../output/verification/fidelity-six-reconcile/current.json)使用隔离学校，晴日、光序共 39 张实拍和 24 项宽度检查，另有 320 宽补签及退回实拍。考试从 75 改为 71，确认前学生刷新仍为 80.55，确认更正后总评 79.55，13 人均分 86.9 → 86.8。另验 180 人跨页、合班筛选、已发布零分、无记录、退课重选与无权跨班。[接口和数据库 82 项](../../output/verification/fidelity-six-reconcile/api-final.log)、[课堂显示 4 项](../../output/verification/fidelity-six-reconcile/summary-final.log)、9 组联网浏览器与[3 组演示](../../output/verification/fidelity-six-reconcile/demo.log)通过，25 项结果已补入迁移清单。

**边界与下一步**　已发布成绩仍以发布当时的来源为准，后续变化需教师明确更正。未改常驻数据，未测安卓真机、设备打印或另存 PDF，未打包或部署。构建仍有原有分包及演示图片路径提示。接续先读[逐屏要求](../mobile/fusion/fidelity.md)和[八阶段计划](../mobile/fusion/README.md)，从双端会话、通知、未读同步、搜索、消息跳转与失效目标返回开始。

**2026-12-29　移动端 U06.2 教师成绩、统计与复盘已完成开发与本机浏览器验证。** 用户已认可 U06.1。教师组已拍 5/5，U06 已拍 12/12 个归档状态。用户已确认教师组视觉。U06.3 的核对结果见上方。

[U06 实施单](../mobile/fusion/U06.md) · [光序 045–048](../../output/playwright/fidelity-six-teaching/four-compare.png) · [晴日 A24](../../output/playwright/fidelity-six-teaching/sunny-compare.png) · [双主题实拍](../../output/playwright/fidelity-six-teaching/themes-compare.png) · [20 组对照](../../output/playwright/fidelity-six-teaching/index.html) · [功能清单](coverage.csv)

**本轮改动**　改前留存并核验本组 342 个文件。教师班级平时分恢复班签、均分、五档分布和带出勤、加分及总评的名单。点学生看个人平时分，点总评进入原管理流程。保留录入、暂记、发布、调整说明、历史和教学偏好。行政班筛选随名单进入导出。手记和单讲复盘按真实课堂查到课、同频、历次快问、互动与疑问。研学教师解答可预览和修改。

**证据**　[联网实拍](../../output/verification/fidelity-six-teaching/current.json)记录双主题 14 组操作、20 项宽度检查和 6 次面板开关。光序 045 首行 y348，046 面板 y214，晴日 A24 搜索栏 y265。13 人均分 86.9，个人实算 80.55，教师第 5 讲 12/13 到课、3 人次互动、88% 同频。[导出](../../output/verification/fidelity-six-teaching/csv-check.json)核对 6 份文件 32 行。另有合班 4 人按行政班筛选后仅导出 1 人。接口和数据库测试 73 项、联网浏览器 8 组、独立演示 3 组通过。详见实施单。无新迁移，未动常驻学校。

**边界与下一步**　提醒和定向巩固只进可编辑私信，未自动发送或生成单人试卷。复盘用已保存内容与课堂记录，重新分析进小铃，未接真实模型。未做设备端打印、安卓真机、打包和部署。长列表、空态和跨班访问已在 U06.3 补验。

**2026-12-29　移动端 U06.1 学生学情、课堂小结与研学已完成开发和浏览器验证。** 用户已认可 U05.4。U06.1 已拍 7/7 个参考状态，U06 累计 7/12。用户已认可学生组视觉，后端仍为 P12。

[U06 实施单](../mobile/fusion/U06.md) · [原稿与光序](../../output/playwright/fidelity-six-learning/four-compare.png) · [原稿与晴日](../../output/playwright/fidelity-six-learning/research-compare.png) · [错题与拓展](../../output/playwright/fidelity-six-learning/sunny-practice-compare.png) · [28 组对照](../../output/playwright/fidelity-six-learning/index.html)

**已做**　改前留存并校验本轮相关 334 个文件，见 `output/verification/fidelity-six-learning/before/`。总览按本人本次选课显示已发布或更正总评，单科沿用原规则和明细，近期柱图按已交的已发布作业排列。补齐本人出勤、错题与拓展、历史课次的资料、巩固与收藏。研学支持工位预约、项目、同问和反馈。无库表迁移，原演示及 PC 入口保留。

**实测**　[隔离学校实拍与尺寸记录](../../output/verification/fidelity-six-learning/current.json)共 48 张，覆盖 320、390、430 宽度及长标题。实交零分与确认缺交各一份，6/7 已交，作业均分 68.57，总评 76.35。已核对未发布班、换班、换肤、错题和拓展返回、收藏、按月筛选、预约取消及匿名提问保稿。[接口与数据库](../../output/verification/fidelity-six-learning/api-final.log)通过 73 项。联网 7 组与演示 3 组分别记录在实施单。已更新 [coverage.csv](coverage.csv)。

**边界与接续**　A31 的小铃思路由用户点击进入助手，未预填示例或调用真实模型。没有做安卓真机验收、打包或部署，未修改常驻学校。学生组视觉已确认，教师组见上方进度。

**2026-12-29　移动端 U05.4 教师批阅、学生反馈和历史答卷完成联网开发与本机浏览器回归。** 用户已认可 U05.3。本组 10/10 个参考状态有原图和实拍，U05 累计 41/41。第四组视觉已获用户认可，后端仍为 P12。

[U05 实施单](../mobile/fusion/U05.md) · [教师四屏](../../output/playwright/fidelity-five-reviews/four-compare.png) · [学生批改反馈](../../output/playwright/fidelity-five-reviews/feedback-compare.png) · [双主题与历史](../../output/playwright/fidelity-five-reviews/sunny-feedback-compare.png) · [41 组逐屏对照](../../output/playwright/fidelity-five-reviews/index.html) · [迁移清单](coverage.csv) 11、14、54–58、108–110、119、120。

**改动与数据边界**　改前本轮相关文件和构建 324 项已核对，见 `output/verification/fidelity-five-reviews/before/` 与[改前 20 张记录](../../output/verification/fidelity-five-reviews/prior.json)。联网产物 `online-B63YK4wk.js`、`online-Tz4btvsM.css`。教师任务总览、班内复核、连续阅卷，学生批改反馈、错题和历次答卷均使用联网数据。名单预览仅限有权限的教师查询指定任务，确认与发布仍分开。接口和操作见 [P08 补充](grades.md)，无新增数据库迁移。

**实测**　[双主题](../../output/verification/fidelity-five-reviews/current.json)、[预置初审](../../output/verification/fidelity-five-reviews/ai.json)、[成绩更正](../../output/verification/fidelity-five-reviews/extra.json)共 42 张实拍，入口脚本与样式校验值匹配。两次提交的同名图片、原答及反馈按版本隔离，未发布不可见。已测漏评分定位、更正 86 → 85.75 后旧分仍可查。API 契约和 57 项接口测试通过，联网资料、命题交卷、批阅与批量采纳、消息催交、小铃通过。原演示三组回归、PC 作业与手机旧整卷附件独立通过。清单审计 122 项、80 张主图、53 条页面和流程记录、1,217 处源码位置通过。

**尚未验收**　042 和 A22 使用隔离学校预置 AI 初审，真实模型未接。历史答卷没有独立定稿，单列双主题实拍。未做安卓真机、未打包、未部署，未改常驻数据库。已确认第四组，按 [U06.1](../mobile/fusion/README.md) 继续学生学情和研学。

**2026-12-29　移动端 U05.3 学生作业、答题、拓展与交卷完成联网开发和本机浏览器复测。** 用户已认可 U05.2。本组 20/20 个参考状态有原图和实拍，本组视觉已获用户认可。U05 累计 31/41，后端仍为 P12。

[U05 实施记录](../mobile/fusion/U05.md) · [作业](../../output/playwright/fidelity-five-answers/tasks-compare.png) · [光序答题](../../output/playwright/fidelity-five-answers/four-compare.png) · [晴日交卷](../../output/playwright/fidelity-five-answers/sunny-four-compare.png) · [拓展笔记](../../output/playwright/fidelity-five-answers/notes-compare.png) · [小屏](../../output/playwright/fidelity-five-answers/focus-compare.png) · [40 组离线对照](../../output/playwright/fidelity-five-answers/index.html) · [功能清单](coverage.csv) 5、10–15、56、108、118、119。

**本轮**　改前文件与联网构建在 `output/verification/fidelity-five-answers/before/`。本轮 `online-BnN_dAGL.js`、`online-CXcD7scD.css`。作业来源和任务类型分别筛选。作答前显示题型，保留正式开答、倒计时、逐问附件、断线重试、冲突核对和服务端回执。交卷后原答只读。拓展编号与旧笔记兼容，手机和电脑切换时保留当前题号与小问。见 [P07 数据边界](papers.md)。本组没有新增迁移。

**联网与演示**　[双主题实测](../../output/verification/fidelity-five-answers/current.json)各 17 张，[小屏、跨宽与换设备](../../output/verification/fidelity-five-answers/extra.json)另 14 张。语文、电路分别输入 2,733 字符，已验证换肤、独立会话回读、笔记附件与原卷隔离。API 契约、联网构建、后端 57 项、P06/P07/P08/P10 及演示构建和三组演示回归通过。资料测试进程曾异常退出，独立复跑又在解除共享处超时。已清理该次遗留临时测试库，补充等待新版详情与核对班级后完整复测通过。原始图号 A16 归档为光序，原图实际呈晴日，图册按画面匹配并在实施单另列光序。

**未验与接续**　浏览器缩短可视区不代表真机键盘、相册、拍照及后台恢复已通过。未打包、未发布、未改常驻数据库。用户已确认本组。U05.4 见上，含 024、041–044、071、A12、A21–A23。

**2026-12-29　移动端 U05.2 教师命题、组卷与发放已完成联网开发和本机浏览器复测。** 用户已认可 U05.1 资料。U05.2 的 037–040 已有 4/4 对照图，用户已认可视觉。截至第二组，U05 累计 11/41 个参考状态有实测。后端仍为 P12，编号与移动端分开。

[U05 实施记录](../mobile/fusion/U05.md) · [光序定稿与实测](../../output/playwright/fidelity-five-papers/four-compare.png) · [晴日修复前后](../../output/playwright/fidelity-five-papers/sunny-four-compare.png) · [12 组逐屏对照](../../output/playwright/fidelity-five-papers/index.html) · [功能清单](coverage.csv) 42–45、56、111、114、118、119。

**本轮**　`online-Dv8OHWT9.js` 与 `online-eaCbyx-w.css`。移动端沿用原版设置、审题、选班与已发原题布局。接入混合题量、用途标记、默认和各班截止、原卷题图。保留手动命题、逐题编辑、版本、发放预检、最终人工确认及回执重试。PC 和原演示继续使用各自入口。普通出题用本地模板，标准答案需教师核对。考试只标识用途。已发版本仍冻结，无新增已发试卷整批撤回。

**证据**　[两套主题四屏](../../output/verification/fidelity-five-papers/current.json)核对 3 班 101 人、取消不发、确认和名单回读。[小屏与学生收件](../../output/verification/fidelity-five-papers/extra.json)覆盖 320 宽、125% 字号共 15 个状态，另测 2 班 69 人分班改期和学生无提前收到答案。[编辑和版本](../../output/verification/fidelity-five-papers/edit.json)检查新建、调序、取消、二版重开、返回重选班。最初原题返回和保存后返回异常已修复，最终资料、试卷、批阅、小铃 4 组联网回归及 3 组演示通过。接口与恢复 39/39，API 编译、契约、Prisma 和清单检查通过。

**接续位置**　用户已确认 U05.2，U05.3 见上方。后续查 [fidelity.md](../mobile/fusion/fidelity.md) 和 [U05.md](../mobile/fusion/U05.md)。现有环境使用新版 API 前需应用 [20261229000100_paper_settings](../../apps/api/prisma/migrations/20261229000100_paper_settings/migration.sql)。本次只迁移隔离测试库。安卓系统键盘、日期控件、返回与双机验证继续暂缓，未更新 APK、未部署。

## 此前记录 · U05.1 资料

**2026-12-29　移动端 U05.1 资料组已完成联网接入和浏览器复测，用户已认可。** 用户认可上一轮 U04 课堂四屏大图，要求跳过真机继续。U04.3 暂缓，未更新 APK 或替换 0.12.3。后端计划仍在 P12，编号与 UI 分开。[U05 实施记录](../mobile/fusion/U05.md) · [21 组对照](../../output/playwright/fidelity-five-materials/index.html) · [四屏大图](../../output/playwright/fidelity-five-materials/four-compare.png) · [语文、电路三屏](../../output/playwright/fidelity-five-materials/three-compare.png)。

**本轮**　联网构建 `online-D2FHS9D8.js` 与 `online-ByqD2sJr.css`。学生继续学习、已读、收藏、正文与关联作业，教师个人库、分类、课次归档、选材出题、上传和多班授权已接入。按真实读取和收件范围补充资料、试卷查询，已更新契约，无数据库迁移。个人共享文件不推算分班阅读人数。文件类型按服务端支持范围，尚无 PDF 或课件逐页预览。PC 和演示仍保留原入口。

**证据**　U05.1 七张光序定稿、晴日与光序各七组前后对照。320 宽、125% 字号的 8 个状态无横向越界。隔离学校实测上传和分班下发回执丢失后的重试、两名学生授权与单班撤销、课堂两份课件回看。联网课程、资料、试卷、研学四组最终通过，课程曾中断两次，重跑记录见实施单。接口 27/27，演示 3 组，契约通过。见 `output/verification/fidelity-five-materials/` 和[功能清单](coverage.csv)的 4、9、38–41、112、117。

**接续位置**　已进入 U05.2，见上方最新记录。保留 U04 教师「快问」、学生「快答」。

## 此前记录 · U04 课堂回修

**2026-12-29　U04 课堂内页已接入，用户已认可 U03 视觉。** 按最新要求，跳过新安卓测试包，优先修复「我的课程 → 课堂」。[U04 实施单](../mobile/fusion/U04.md) · [16 组对照](../../output/playwright/fidelity-four/index.html) · [四屏原版与本轮](../../output/playwright/fidelity-four/four-compare.png)。教师「签到、互动、快问、复盘」，学生「签到、互动、快答、小结」。右上角课堂工具保留课件、练习、换肤与教师投影。已补手机题面横滑，保留按钮和小问草稿。PC 及演示入口保留。

**证据**　当前联网构建 `online-uRponp-U.js`、`online-Di7iJuXO.css`。12/12 张参考状态和四组修复前后已核对。隔离虚构学校，35 人班级 31→32→33 签到，15→16→17 份回答，17 人抢答队列，手机补签、同课两份课件上传与查看、课后回查、快答修改、收卷后加撤分、反馈和小结。布局检查 115 项。联网浏览器 6 组、演示回归 3 组及课堂与互动后端 26 项通过。证据见 `output/verification/fidelity-four/`、[功能清单](coverage.csv)。主 JS 体积提示保留。没有改动后端服务和常驻数据库。

**接续位置**　先看 U04 原图和本轮实测，按用户反馈核对差异。**U04 视觉与 U04.3 尚待确认**。没有打包或替换 0.12.3，没有新增模拟器或实体双机验收。下一次设备联测核对软键盘、手势、后台恢复和事件顺序。此轮不以设备联测为前置。U05 的整体视觉尚未开始。后端 P12 沿用下方历史记录。

**此前的 U03 第三组记录**　用户已认可第三阶段的视觉。见[第三组实施及验收记录](../mobile/fusion/U03.md#第三组回修)和本机 [16 组对照](../../output/playwright/fidelity-three/index.html)。教师首页进入当前单科，授课日期、讲次、标题、分班待批与去重人数读取授权数据。师生详情同步本讲，成员详情分列教学班与行政班。全部课程、课表、搜索、合班上课、批阅、成绩与换肤保留。

本机开发库已备份，已应用 [20261228000100_teaching_plan](../../apps/api/prisma/migrations/20261228000100_teaching_plan/migration.sql)。只为每个教学班增加下一讲日期、讲次和标题。生产和其他电脑未操作。**其他环境部署新版接口前先应用迁移。** 跨班统计按在读成员去重。授权、并发、日期和批阅等后端 23 项通过。联网手机视口 72 项布局检查、8 组联网回归最终通过，消息进程首次异常，单跑通过。演示桌面课程、移动外观、移动入口 3 组通过。详见 `output/verification/fidelity-three/`。功能证据同步至 [coverage.csv](coverage.csv)。


**2026-12-28 22:37　U03 第二组完成开发与联网浏览器复测，用户随后认可。** 用户已认可第一组。见[第二组记录](../mobile/fusion/U03.md#第二组回修)与本机 `output/playwright/fidelity-two/index.html`。12 组定稿或原版操作图对照、4 组修复前后及 4 组上滑验证。首页按晴日和光序分别排学习动态、批阅进度，课中提示放在封面与快捷区之间。底栏独立占位，个人页退出入口可滚到可见区。未改后端或数据库。

**证据**　`output/verification/fidelity-two/` 内 `home.json` 记录 15 项流程、28 组首页检查与 32 组个人页检查。师生切课、从动态进入作业和批阅后返回、签到同步、两节并行课堂手选与断线恢复已验。教师发快问后，已到学生进入快答，未到学生先签到。最终构建七组联网回归通过，演示三组单列通过。未重打 0.12.3，未新增模拟器或真机验收。**U03 整阶段待继续**，下一组先核对 033 单科日期、讲次、各班待批与本讲标题、教学班和行政班标识。完成整阶段对照和双机后再进入 U04。

**2026-12-28 21:49　U03 第一组已完成开发和浏览器复测，用户随后认可。** [第一组记录](../mobile/fusion/U03.md#第一组回修)覆盖学生「我的课程」A05、A06、013 和 014。晴日恢复双列插画书架，光序恢复单列柔光目录，课表按课程代码保持同色。四组原版与本轮实测在本机 `output/playwright/fidelity-one/index.html`。点击「换课」可查找、加入、切外观或进入指定班级。保留学期时间进度，当前例子同为 98%。未改后端和数据库结构。已安装的 0.12.3 未更新。

本轮临时学校浏览器联测通过 18 项检查，另跑通课程、融合、核心三组联网回归和三个演示回归脚本。证据在 `output/verification/fidelity-one/`。未新增模拟器或实体设备验收。**U03 整阶段仍未通过**，其余 22 个参考状态未计入本次四图验收。后续先处理首页课中浮条与底栏遮挡、033 教师单科日期和讲次、课程标题及班级标识，再核对整阶段与双机。U04 尚未开始，教师「快问」、学生「快答」。

**2026-12-28 移动端还原交接**　继续 U03 前先读[逐屏还原与验收](../mobile/fusion/fidelity.md)。优先用学生「我的课程」A05 晴日双列、A06 光序单列做第一组，保留联网操作。核对列表、课表、首屏和课次后再按计划确认 U03。U04 教师快问、学生快答尚未开工。

**本次仅补充对照工具和文档**　`python docs/mobile/fusion/compare.py` 核对 80 张定稿、32 张原版操作图和对应的 112 张旧包截图，生成本机 `output/playwright/compare-12003.html`。Playwright 解码 224 张图，抽查 A05、A06、A16–A20、A32 并排尺寸和叠图滑杆，记录在 `output/verification/compare-check/verified.txt`。模拟只给 1 张 U03 截图时明确列出缺少的 25 张，错尺寸被拒绝。原图及文件完整性核对不代表视觉通过。未改应用或打包，未新增业务、模拟器或真机验收，功能清单沿用上次结果。

**2026-12-28 看样反馈**　0.12.3 仍停在 U03 视觉回修。静态核对确认「我的课堂」经 `Academics.tsx` 进入 `LessonRoom`，`Interactions.tsx` 的 `LessonTools` 给师生共用五栏，学生也显示「快问」。原版教师「签到、互动、快问、复盘」，学生「签到、互动、快答、小结」。已将用户确认的四栏和 A17–A20 写入 [U04 核对项](../mobile/fusion/README.md#u04--课堂实时联动)。仅核对和补充文档，未改应用、未重打包、未新增联测或真机验收。先按原稿回修 U03，确认后再做 U04。

**2026-12-28 21:10 本机看样**　已用隔离的临时学校打开 0.12.3 师生移动布局，两个 Chrome 窗口均为 400 × 803。学生晴日、教师光序均已登录并显示电路原理·电气 2401，健康检查返回 200，截图在 `output/playwright/ui-12003-live-{student,teacher}.png`。本机联测定于 22:24 自动结束。本次仅预览，未改应用、未新增真机或功能验收，下一步仍为 U03 回修。

**2026-12-28 [移动端融合 U03](../mobile/fusion/U03.md) 已交付 0.12.3（12003），[视觉复核未通过](../mobile/fusion/review-12003.md)。停留在 U03 待回修，U04 课堂内部尚未开始。后端编号仍为 [P12](later-delivery.md)，未公开发行。**

**最新复核**　用户指出课堂四屏与原版不同，已对照 80 张主定稿、32 张原版操作图，并补测 32 组不同状态。主定稿中 10 张主体接近、14 张局部偏差、56 张结构偏离。其中 U03 为 8、9、1，此外补充原图 A05 暴露了晴日单列取代双列书架的问题。下一步先回修首屏遮挡、晴日书架、课表颜色和授课日期与讲次，再请用户双机确认。U04 另对 A17–A20 核对，不能用 049–052 代替。见[逐屏表](../mobile/fusion/review-12003.csv)和本机 `output/playwright/ui-12003-review.html`。

**本轮范围**　原演示和 PC 沿用历史记录。签名包解包后在临时学校完成 26 组联网浏览器核对，另在 Android 15 模拟器实测两次长文编辑与接口回读。实体双机待验。原功能 57 项实际操作、36 项仅查看、29 项未复测，见[分项证据](../mobile/fusion/review-12003-functions.csv)与[迁移清单](coverage.csv)。未改应用与数据库结构，未重新打包。一次中断测试的独立临时库与解包目录因清理被自动审批拦截仍在，详见复核记录。

0.12.1 试用时发现安卓联网首页与原版移动端差异明显。[U02](../mobile/fusion/U02.md) 先恢复首页、消息、小铃、我的及独立返回。U03 把课程、课表、开课、签到、学生动态、教师批阅和成员接到对应班级。手机身份和设置保留在我的，保留 PC、投影、原演示及管理路径。

[八阶段计划](../mobile/fusion/README.md)与[80 屏索引](../mobile/fusion/screens.csv)保留原编号。U03 交付对照为 001–011、013–015、033、036、061–062 共 18 张，059–060 见 U02。课程安排编辑、班级统计和已发布成绩等通过原权限体系读写，未增加数据库迁移。联测仅用临时学校和虚构账号。

12 月 28 日 12:25 的旧联测已过期，核对服务停止后在本机原私有目录内归档过期标记，未删除原有数据库。新联测每次独立生成临时凭据和限时库，详见[双机说明](android.md)。

2026-12-28 北京时间 19:16:23 启动 0.12.3 体验用的独立热点联测，已于 20:31:23 自动关闭。该轮仅绑定本机热点，就绪检查返回 200，19 个静态路径与联网构建逐字节相同。服务日志确认该轮临时库与账号文件已清理，5184 已无监听。见 `output/verification/u03-v3-phone-check.log` 和 `u03-v3-phone-service.log`。实体手机连通和操作仍待用户确认。需要再次体验时用[双机联测](../../scripts/android/双机联测.cmd)选当时的热点网卡重新开启，按[安卓说明](android.md)取新一轮临时密码。

铃后内测 `cn.afterbell.trial`。新版 `output/android/AfterBell-0.12.3-internal.apk` 及 0.12.2、0.12.1 均保存在本机，签名相同。SHA-256 和对照记录见 [U03](../mobile/fusion/U03.md)。[客户端](../../apps/android/AndroidManifest.xml)使用联网版和原生文件桥，支持自有可信热点与调试端口转发。密钥在仓库外。未开放真实学校，P11 外部验收和 P08 教师签核仍保留。

2026-12-28 [第十一阶段演练记录](pilot.md)与[试点范围、停用及恢复](pilot-scope.md)。第 12 次迁移已应用，开发库保留十个测试账号。两班各 35 人的签到、快问、刷新、重试、服务重启及 P10 回退通过。真实学校、实体扫码、真实短信到达、校园认证和外部预发布环境均未验。

2026-12-27 [第十阶段记录](agent.md)。开发库已应用第 11 次迁移。后端 193 项、联网联调 13 组、原演示 11 组全部通过。修复旧取消回执干扰新提问的问题后，重新构建并通过小铃专项复测。小铃默认使用本地模板，模型网关只验证了模拟请求。没有接入真实提供方或学校数据。

2026-12-27 [第九阶段记录](community.md)。开发库已应用第十次迁移，后端 149 项、联网联调 12 组、原演示回归 11 组全部通过。新增 15 张表带数据恢复并重新登录，重放 18 笔请求未重复写入。P08 的[核算样表](grades.md)仅用于本机，08.3 真实授课教师对权重、缺考、迟交、加分和舍入方式的确认仍待完成。

前端的十二个阶段已完成。后端独立编号。本次交付基于 `main` 的 `6525db9` 加本地改动，尚未推送。[联网入口](http://127.0.0.1:5174/)可按身份查看课程、课表、教务、[课堂互动与复盘](activities.md)、[教学资料](materials.md)、[作业练习](papers.md)、[批阅与成绩](grades.md)、[消息、催交、研学与设置](community.md)、[小铃工作台](agent.md)和[隐私与手机确认登录](pilot.md)。首次使用见[本机账号说明](accounts.md)和[教务试用](academics.md)。

## 继续时先看这里

| 项目 | 当前记录 |
| --- | --- |
| 本轮结束位置 | 2026-12-28 [U03 师生首页、课程与证据](../mobile/fusion/U03.md)。本机 `output/playwright/u03-review.html` 包含定稿、12 月 22 日原演示、签名包解包联网测试、开课到签到以及 Android 模拟器截图。[U01 复原基线](../mobile/fusion/U01.md)未改写 |
| 接着做 | 用 0.12.3 验证两部安卓机的首页、课程、系统栏、返回和开课签到。先处理 U03 的具体偏差，用户确认后再按 U04 核对课堂内部。P12 仍保留[双机验收](android.md)、文件、前后台、弱网、推送、相机、扫码、麦克风、iOS 和 12.2–12.4。P11 外部条件仍待补齐 |
| 试点待验 | 11.1 取得首校批准范围、联系人、数据和停用规则，另跟进 P08 真实教师签核。11.2 用获准的同源 HTTPS 站点与测试身份核对短信到达、实体扫码和校方登录。11.3–11.4 按课表复测后再由学校确认是否试用 |
| 上次环境核查 | Windows、Node 24.15.0、PostgreSQL 16.14。开发库执行 `db:up`，已应用 12 次迁移。联网入口 5174 和 API 文档 3100 均返回 200，代理就绪，OpenAPI 0.11.0。Chrome 实测开发站可打开新版须知，未选择同意时不能生成登录码 |
| 演示回归 | U03 的 `npm.cmd run verify:release` 一轮 11 组通过。师生 PC 与手机、投影、晴日与光序、演示数据和原交互均有覆盖。见 `output/verification/u03-demo.log` |
| 本机联网 | U03 同一构建的 17 组联网场景分组复测通过。11 个后端测试文件 84 项通过，契约一致。解包验证通过 52 条安卓规则与 2 个联网场景。独立回环网关三会话开课签到从 0 到 1 再到 2 人。见 `output/verification/u03-verified.txt`。P11 全量后端与 87 表恢复为历史结果，本轮未重跑完整 P11 |
| Android 模拟器 | AfterBell35，Android 15 API 35，720 × 1600，WebView 124.0.6367.219。0.12.1 依次覆盖升级至 0.12.2 和 0.12.3，首次安装时间保持。师生双主题、切课、断线重试、键盘、前后台和返回通过。模拟器学生等待后签到，教师接口从 0 到 1 人。模拟器教师开课、返回再继续仍是同一课次。文件选择器能打开、取消后可再选。见 `output/verification/u03-avd-upgrade.json`、`u03-avd.json` 和 `u03-avd-teacher.json` |
| 真机与业务接入 | P04 电脑与两部安卓手机签到通过。P05–P12 尚未做实体手机验收，安卓模拟器单列。P11 使用独立浏览器会话和模拟短信，覆盖 320、390、1024、1440 像素，晴日、光序。真实学校与渠道未开通。系统推送、外部视频实播、真机振动与声音、实际打印、另一台电脑复现、托管 CI、外部模型及生产部署均未验 |
| 第一场真实联调 | 用户确认跨设备主流程成功且无卡顿。已核对临时库中 1 个 Windows Edge 会话、2 个 Android Chrome 会话，事件顺序为开课、签到、签到，最终 2 人。临时联调入口已关闭并清理 |

## 找到对应的计划

| 要查什么 | 直接打开 |
| --- | --- |
| 全部阶段、先后依赖、分工、首周与尚待确认的业务规则 | [详细总计划](README.md) |
| U01–U08，移动端晴日与光序对齐联网版 | [计划与进度](../mobile/fusion/README.md)、[清点与恢复](../mobile/fusion/U01.md)、[U02 记录](../mobile/fusion/U02.md)、[U03 记录](../mobile/fusion/U03.md)、[联网入口](../mobile/fusion/online.csv) |
| 数据模型、授权、业务约束和小铃的执行与审批 | [架构与数据库设计](design.md) |
| P01–P04，工程、账号、学校课程、跨设备签到 | [首轮实施单](first-delivery.md) |
| 安装、账号与班课试用、证明材料与本地限制 | [本地启动](local-development.md) · [P02 账号联调](accounts.md) · [P03 教务联调](academics.md) · [P04 签到](lessons.md) · [P05 互动](activities.md) · [P06 资料](materials.md) · [P07 练习](papers.md) · [P08 成绩](grades.md) · [P09 消息、研学与设置](community.md) · [P10 小铃工作台](agent.md) · [P11 校内试点](pilot.md) · [P12 安卓内测](android.md) |
| P05–P12，互动、资料、作业、成绩、消息、小铃、试点与发行 | [后续实施单](later-delivery.md) |
| 现有功能迁移与验收，保留原编号和分类 | [122 项功能清单](coverage.csv) |

## 需要延续的产品决定

- 同一个铃后 App 供师生使用，面向多学校和通用学科。一个账号可以加入多个空间，身份根据具体空间、课程和授课范围授权。个人教师可以先创建自己的教学空间。
- 手机以手机号验证为主，保留账号密码。PC 规划手机确认扫码，校园认证按首校条件接入。两所虚构学校的[十个测试身份](first-delivery.md#测试身份)在 P02 初始化，P03 关联班级和课程。
- PC 保留左侧导航，手机保留现有层级和手势，两端继续支持晴日、光序与小铃。原本机演示单独保留，联网时不能预填签到、切换他人身份或静默写入演示数据。
- 小铃能查询、导航、建立和编辑草稿。正式发放等操作须核对范围和确认，经与人工操作相同的权限检查。先验证只读工具，再逐步开放执行能力。
- 工程起点采用 TypeScript、NestJS、PostgreSQL 与 Docker Compose。短信渠道、正式成绩规则、校方认证、AI 数据范围及发行渠道按[待确认清单](README.md#仍需补齐的决定)逐项落实。

## 更新这份交接

开工时对照 `git status` 和近期提交。若代码已领先于记录，先核实实际结果，再修正当前进度。结束时更新页首和表格中的结束位置、验证结果、遗留问题与下一项。把重要变化追加到下表。中断在半个任务时记下已经修改的文件和第一条待验证操作。

| 阶段与任务 | 完成内容或变更原因 | 验证与仍待处理 |
| --- | --- | --- |
| P00 | 确定实施顺序、十个虚构身份与跨校联调范围，核对前端原表 | 122 条逐项对应，11 组演示回归通过 |
| P01 01.1–01.4 | 新增 NestJS API、接口文档、开发库和测试库、首版迁移与角色权限 | `npm run verify:backend` 通过。中断数据库连接时存活检查正常，就绪状态 200 → 503 → 200。应用角色无空间上下文看不到课程，跨校关联被拒绝 |
| P01 01.5–01.7 | 增加独立恢复演练、联网入口、生成的客户端类型和三组持续集成任务 | 恢复后五张表的行数、两条课程关系与权限一致。联网和原演示分别通过。故意引入越权结果或类型偏差时检查均失败。外部复现与托管运行待补，详见[记录](local-development.md#p01-交付记录) |
| P02 账号与空间 | 新增九张表、身份选择与邀请函数、两校十个虚构账号和同源账号接口。接入手机验证码、密码、绑定、改密、找回、会话、注销申请与两套外观 | 临时空库验证新用户从零加入学校、跨校不同身份及撤权。验证码并发只成功一次。远程退出后目标读写均失效，其他设备仍有效。见[后端测试](../../apps/api/test/auth.test.mjs) |
| P02 验收与修复 | 修复移动端双份退出按钮。恢复核对改用等效默认权限并新增列授权核对。使用服务端剩余时间避免刷新页面延长公共设备空闲时间 | 后端 28 项、[联网浏览器](../../tests/online/account.playwright.js)及演示 11 组通过。P03 接入真实班课关系，P04 验收真机，P11 接入正式认证渠道 |
| P03 教务与数据 | 新增十张表和五个函数，区分行政班、学期开课和教学班。学校审核、发放权、换教师、学校邀请、名单预览与原子导入、个人空间建课、选退课和历史快照均已实现 | 同校跨班、异校同学号、空课、合班、重修、退课重选与旧邀请已验。180 人同名班分页共 8 页，无重漏。两份名单示例实测冲突拦截、取消预览和确认导入。样例初始化保留原开发库身份与课程关系 |
| P03 师生入口与验收 | 联网版按身份展示课程、课表、成员及学校管理，小铃两个只读工具共用课程授权。修复跨空间选课回包丢失时的重试与切换学期测试的请求时序 | [教务浏览器](../../tests/online/academics.playwright.js)覆盖五个独立会话，12 张教务截图保存在本机 output/playwright。课次名单快照仅做事务内测试，实际开课与签到待 P04 |
| P04 首堂课堂 | 新增 8 张课次与出勤相关表，开课、长轮询、合班、审批、出勤修正、结束及归档已接入 | [验收证据](lessons.md)含跨校隔离、重启回读、撤销订阅与 70 名虚构学生同时签到。真机只验收开课签到主流程 |
| P05 互动与复盘 | 新增 9 张表，接入举手、点名、多轮快问、答卷版本、评价计分、课堂反馈、按轮次汇总的复盘与个人收藏。复盘按课堂统计生成，未调用外部模型。已收答卷与本人临时草稿分开 | [互动测试](../../apps/api/test/activity.test.mjs)核对四个答卷版本、差额 +2、+3、−5、重启回读和带数据还原。撤权后旧链接不可用。未提交草稿仅在当前账号页面内保留，刷新或退出会清除 |
| P05 投影与验收 | 独立窗口仅展示口令或题面。补上保护脚本失效时的待机检查、服务端撤权和按轮次提问校验。课堂会话到期时重新核对身份 | [浏览器联调](../../tests/online/activities.playwright.js)验证换码、收卷、断线和撤销任教后投影待机。7 张验收截图在本机 output/playwright。尚未在真机验证 P05，课件和任务分别留给 P06、P07 |
| P06 06.1–06.2 | 新增 7 张表，原件按版本存于 PostgreSQL 私有文件表。校验完成后事务内建档，重试复用收据。个人、班级和学校各自授权，下载、检索与选材逐次复核 | [资料测试](../../apps/api/test/material.test.mjs)验证并发重试、超限与失败回滚、版本冲突、退课、换教师、撤销发放权后重新授予不会重发个人资料。试用限 12 MiB 每份、512 MiB 每空间，正式配额和文件扫描待定 |
| P06 06.3–06.4 | 接入师生目录、筛选、跨页选择、班级和课次、换版、下载与小铃授权正文检索。上传的 9 种扩展名均已逐字节下载核对 | [四会话联调](../../tests/online/materials.playwright.js)覆盖两班不同权限和单班解除共享。独立[恢复测试](../../apps/api/test/material-restore.test.mjs)重启 API 后有效原件一致，撤回后详情、旧下载和旧收藏回执均 404。9 张验收图在本机 output/playwright |
| P07 07.1–07.2 | 新增九张表，接入手动命题、资料专题和课后巩固。本地模板生成可编辑题面，教师填标准答案。版本冻结，分班设置截止时间，预检后按有效选课记录整批发放 | [接口测试](../../apps/api/test/paper.test.mjs)验证失权和退选中止、同一版本重试只发一次。跨班 7 份对应 4 人，同一人交两份保留两张回执，已交人数为 1 |
| P07 07.3–07.4 | 正式答案、逐题图片、小问和拓展分开保存。修复并发重试误清草稿及交卷确认期间另一设备改写的问题。断线待同步内容只在当前页，离开提示。服务端核定时间与补交 | [联网测试](../../tests/online/papers.playwright.js)覆盖存储已满、503、离开保护、丢包查回执和版本冲突。[独立恢复](../../apps/api/test/paper-restore.test.mjs)核对正式答卷、图片与权限。专用 JSON 解析不影响登录，临时网关已允许答题图片预览。见[第七阶段记录](papers.md) |
| P08 08.1–08.2 | [按尝试复核](../../apps/api/test/grade-review.test.mjs)，78 分退回，保留原答与图片，95 分重交确认。过期可说明原因延期。核对版本、授权与请求号，开放答案时不向学生下发评分标准 | [批阅联调](../../tests/online/grades.playwright.js)验证回包丢失重试只记一次，换账号后原成绩不可见。[批量联调](../../tests/online/grade-batch.playwright.js)验证另一会话保存 22 分草稿后只确认 1 份、跳过 1 份。外部 AI 未接入 |
| P08 08.3–08.4 | [台账与规则](../../apps/api/test/grade-ledger.test.mjs)保留来源、原规则、更正原因与操作人。样表 89.65，考试更正样例 90.15，作业更正样例 91.40。补充章节、知识点、失分题与对应学生明细 | 每页 24 人，CSV 和打印接口各返回筛选的 180 人。[非空恢复](../../apps/api/test/grade-restore.test.mjs)核实六表、图片、可见范围、偏好和幂等。实测与限制见[第八阶段记录](grades.md)。正式校方规则待确认 |
| P09 09.1–09.2 | [消息及催交](../../apps/api/test/mail.test.mjs)接入私信、班级通知、小组、个人已读与清空。预览 3 人时 1 人交卷，拒绝旧确认，重新确认仅私信 2 人。首页只取提醒计数 | [师生联调](../../tests/online/messages.playwright.js)验证回包丢失后重发仅一条、换号隔离、跨会话退课自动撤去旧群和草稿、未获发布权的教师仍可普通聊天。补齐课堂笔记筛选。首轮旧进程未加载修复，重新构建并完整复跑 12 组通过 |
| P09 09.3 | [实验与同问](../../apps/api/test/research.test.mjs)两人并发抢最后一席只成功一次，重复取消、重约、退课和时段冲突已验。课次结束后才可发起课后答疑，匿名不向师生展示作者 | [四会话联调](../../tests/online/research.playwright.js)核对作者反馈、补位和 320 像素预约排版。修正资源请求路径，学生可读 V1 附件。撤回后未刷新旧页重开返回 404。外链使用虚构地址 |
| P09 09.4 | [账号偏好与帮助](../../apps/api/test/preference.test.mjs)覆盖跨午夜、夏令时、版本冲突、帮助评价去重以及反馈受理与回复。个人设备和公共设备分开处理 | [设置联调](../../tests/online/preferences.playwright.js)清理两个静态资源，保留作业草稿、聊天和待传附件。[非空恢复](../../apps/api/test/community-restore.test.mjs)核对 15 张新表、18 笔请求重放、撤权后旧入口与源库不变。边界见[第九阶段记录](community.md) |
| P09 收尾 | 2026-12-27 复核运行日志。后端、联网、原演示分别见本机 `output/verification/` 中的 `p09-backend-final.log`、`p09-online-final.log`、`p09-release-full.log`。还原摘要在同目录 `restore.json` | 三项退出码均为 0。复查 5174、3100、10 次开发库迁移与测试容器，未遗留临时联调数据库。已核对 122 行功能编号、原始分类、文档链接和本地 Compose 配置。尚未提交或推送 |
| P10 10.1–10.2 | [工具与记忆](../../apps/api/src/agent-service.ts)按角色和空间登记，新增六张表。单个来源按班级和版本复核。生成不占用数据库事务，回写时核对授权、任务及记忆版本。学生可对照已发布错题和个人清单，批改建议不写成绩 | [任务测试](../../apps/api/test/agent-runs.test.mjs)覆盖学生代签、代交拒绝、并发限额、取消和关闭生成后的手动出题。[来源测试](../../apps/api/test/agent-source.test.mjs)覆盖退课、撤权和改分。[网关测试](../../apps/api/test/agent-model.test.mjs)使用模拟请求 |
| P10 10.3 | [审批测试](../../apps/api/test/agent-approval.test.mjs)核对改题后的版本、两班人数和各自截止时间。私信、通知与作业发放均按确认范围执行。修正合班教师暂时失去权限后旧预览仍可能通过的问题 | [下课测试](../../apps/api/test/agent-finish.test.mjs)六项通过。合班任一班撤权后恢复也要重新预览。重新构建后全量后端通过，早先旧进程的失败记录未计为通过 |
| P10 10.4 | [周报](../../apps/api/test/agent-weekly.test.mjs)逐班授权，仅教师本人可见。验证暂停、恢复、取消、额度、到期、撤权与失败不扣次 | [独立恢复](../../apps/api/test/agent-restore.test.mjs)核对六张非空表、身份和授权，重新登录后重放五笔请求，无额外通知、草稿、周报或扣次。仅在副本撤权，源库不变 |
| P10 收尾 | 2026-12-27 [浏览器实测](../../tests/online/agent.playwright.js)从合班下课到改题后两班发放，预览 3 人和 1 人，回包丢失后查回执。另测单人私信、通知、周报、记忆、历史与清单。模拟剪贴板核对完整回答，延迟旧取消回执时新提问正常，3 次请求后剩余 27 次 | 完整后端、联网、原演示分别见本机 `output/verification/` 内 `p10-backend-final.log`、`p10-online-final.log`、`p10-demo.log`。修复后专项见 `p10-controls-final.log`，标准恢复见 `restore.json`。早期中断及测试脚本报错未作为通过依据。已核对原表 122 条、文档链接、Compose 和工作流 YAML。未提交或推送 |
| P11 11.1 | [隐私与协议](../../apps/api/test/privacy.test.mjs)按账号保存接受的版本，学情同步按空间、成员及角色默认关闭。开启后仅本人可查，撤回不影响原始签到。旧版不追认新版 | [浏览器](../../tests/online/privacy.playwright.js)核对两端同步、撤回、协议与版本。截图在 `output/playwright/p11-privacy-*.png`。真实条款、留存与处理人待校方确认 |
| P11 11.2 | [手机确认](../../apps/api/test/qr-login.test.mjs)两分钟有效，绑定原电脑和手机会话，双端确认后一次领取。修正公共电脑的后台轮询续期。短信中继默认关闭 | [扫码联调](../../tests/online/qr.playwright.js)转交内存中的扫码链接，验证拒绝、重新扫码和远程撤销。[认证专项](../../apps/api/test/pilot-access.test.mjs)验证跨校号码冲突、超时、失败回滚及已确认扫码遇到学校停用。未发送真实短信 |
| P11 11.3 | [两个 35 人班](../../apps/api/test/pilot-load.test.mjs)最高 72 条活跃 HTTP 连接。独立专项首次请求 P95 签到 1195 毫秒、答题 1073.5 毫秒，无丢失、重复和串班。重启后 2 条消息、70 条作答、1 份草稿和交卷回执无误 | [回退实测](../../apps/api/test/pilot-rollback.test.mjs)从 P10 非空库升级。旧页面读新交卷回执，旧 API 保留新成绩与停用状态，切回 P11 后记录一致。P10 构建保存在 `output/verification/p11-baseline`，未加入仓库 |
| P11 11.4 | [虚构试点](pilot-scope.md)暂停一校，撤销 3 个会话、停止 1 项周报，另一校可用。副本恢复后保留暂停及授权撤回记录，恢复原校后旧会话、旧审批和原登录码仍不可用 | 本次仅本机隔离环境，未取得真实学校试点条件。试点清单含处理职责、问题记录、复测和停止扩大条件。按范围补测实际渠道后再决定开放 |
| P11 收尾 | 2026-12-28 本机 `output/verification/` 中的 `p11-backend-final.log`、`p11-online.log`、`p11-release.log`、`p11-rollback-final.log` 对应命令均以 0 退出。独立专项和补测见 `p11-pilot.log`、`p11-access-final.log`。已核对 122 条功能编号、文档链接、旧迁移、Compose 和工作流 YAML | 完整回归的负载与恢复见 `p11-load.json`、`restore.json`。独立专项见 `p11-load-standalone.json`，启停与回退分别见 `p11-suspension.json`、`p11-rollback.json`。恢复后源库未变，临时场景库已清理，专用演练容器已停止，开发服务保留 |
| P12 12.1 · 0.12.1 | 2026-12-28 [Android 说明](android.md)。首包在 Windows 解压时能读到资源，安卓因 ZIP 路径含反斜杠而白屏。改用 jar 写入标准路径，增加原始条目检查，修复后覆盖安装。当时的内测包 821477 字节，签名 v2、v3 与对齐验证通过，校验值见本机 `output/android/AfterBell-0.12.1-internal.apk.json` | 构建与验收日志位于 `output/verification/`，最终包见 `p12-build-final.log`、`p12-apk-final.log` 和 `p12-avd.json`。`p12-trial.log` 记录回环口的启动和停止，首页 200、就绪 ok，临时库与账号文件清理完成。包、签名和测试记录均未上传 |
| P12 模拟器收尾 · 0.12.1 | 学生 `npm.cmd run verify:android:emulator` 与教师 `npm.cmd run verify:android:emulator -- --teacher` 均退出 0。两份报告与当时的 APK 的 SHA-256 一致，`9dfaf9b97f14cc91935afc6e34b123a253d39ac8ef836d40ad8bb24ef9bd8637`。重新构建后按新报告核对 | 模拟器已关闭，临时账号文件、5184 监听和模拟器端口转发已清理，开发站 5174 仍就绪。热点路径为模拟器主机别名，未用实体手机。文件只验到系统选择器打开和取消，实机读写与拒绝授权未验 |
| U01 备份与页面清点 | 2026-12-28 在项目同级私有目录 <code>铃后-UI融合-U01备份-20261228-125601</code> 保存工作区、原图册、验收图、APK 和两库。已独立恢复、逐项校验，未更改应用或源库。详见[复原记录](../mobile/fusion/U01.md) | 清点 80 张图、122 条原表、32 个联网页面键和 21 组补充流程。44 条原表没有直接定稿。静态核对 1,010 处定位，对照页查找和跳转已验。演示、联网、模拟器和实体设备本轮均未重新验收，下一项 U02 |
| U02 统一导航和双主题基础 | 2026-12-28 [实施与验收](../mobile/fusion/U02.md)。联网师生手机四入口、切课和个性化、独立返回与滚动恢复、换肤保稿和可能切空间的选课确认。122 条业务编号和状态不变，现行 1,051 处与原快照 1,010 处定位均通过 | 演示 11 组通过。联网首轮 16 组通过，后续 Windows 进程有三次异常中断，已清理对应临时库和会话，最终分组复跑 16 组通过。证据见 <code>output/verification/u02-verified.txt</code>。课堂签到师生同步，双主题及 059–060 已浏览器对照。模拟器、真机未重测，0.12.1 未变，U03 继续 |
| U03 师生首页与课程空间 | 2026-12-28 [对照与实测](../mobile/fusion/U03.md)。交付 0.12.3（12003），与 0.12.1、0.12.2 同签名，可覆盖更新。18 张定稿，4 组同课对照，22 组图册。122 项功能的编号和状态不变，12 项追加证据。1,088 处现行定位与 1,010 处 U01 定位通过。 | 演示 11 组，联网 17 组，后端专项 84 项。Windows 中断和资料预取误匹配已分别复测通过。模拟器双主题、开课与继续、学生等待和签到通过。未替用户确认实体手机。当前停留 U03，收到体验反馈后再进入 U04。 |
