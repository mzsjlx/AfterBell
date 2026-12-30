# 铃后后端设计草案

[实施顺序](README.md) · [首轮任务与账号](first-delivery.md) · [逐项验收](coverage.csv)

## 应用如何接入

第一版保留现有 React 工程与构建路径。[apps/api](../../apps/api/package.json) 使用 NestJS 和 TypeScript。初期只需 PostgreSQL、一个 API 进程和前端。用 Prisma 管理数据模型与迁移，涉及行级访问策略、复合外键及部分索引的 SQL 也纳入同一条迁移历史。每个阶段按需创建表。P01 实际部署范围见[本地运行与核对](local-development.md)，下图还包含后续阶段。

```mermaid
flowchart TB
  UI["手机与 PC · 学生与教师"] --> Data["按功能划分的数据访问层"]
  Data -->|演示构建| Local["现有本机样例和 IndexedDB"]
  Data -->|联网构建| API["HTTP API 与实时连接"]
  API --> Auth["会话、空间、课程和具体操作授权"]
  API --> Agent["小铃任务、工具与确认"]
  Agent --> Auth
  Auth --> Domain["课程、课堂、资料、作业、成绩、消息与研学"]
  Domain --> DB[("PostgreSQL")]
  Domain --> Files["私有文件存储"]
  DB --> Events["已提交事件与后台任务"]
  Events --> Clients["鉴权后推送给订阅端"]
  Events --> Worker["模型调用、定时任务与文件处理"]
  Worker --> Auth
```

- 演示构建保留 `#student`、`#teacher`、`/mobile` 及独立投影。联网构建中网址只负责定位，身份由服务端确认。支持个人空间、学校空间和同一人多个有效身份。
- 按领域替换数据访问。先接账号、课程、课堂，后接资料、答卷等。依赖未接入时明确标为未开放。演示数据留在原浏览器，禁止整份上传、静默合并或双写到正式库。
- 数据库保存已经确认的事实。一次业务变更及其待投递事件在同一事务提交。实时消息携带对象 ID 与版本，断线或版本不连续时重新取本人可见的快照。通知投递失败可以重试，重复投递不重复计分。
- P06 本机版用 PostgreSQL 的 `bytea` 独立存放私有原件。后续根据容量和备份成本评估独立对象存储。跨实例广播或后台任务量需要时再评估 Redis 和 BullMQ。知识库先用有来源、有权限的正文，检索质量经评估后再决定是否引入向量索引。

## 现有代码中需要拆开的数据

| 现状及证据 | 联网时采用的边界 |
| --- | --- |
| [App.tsx](../../src/App.tsx) 通过地址判断角色，本地保存整份状态，开课会选中匹配班级的学生 | 每个会话独立，学生 ID 来自当前成员关系。开课不改变他人身份，在线环境不补模拟签到、投票或回答 |
| [types.ts](../../src/types.ts) 的学生档案只有一个班级，应用只有一个当前课堂 | 行政班、教学班、选课和课次拆开。用户按权限查询自己正在参与的课堂 |
| [任务与答卷](../../src/services/taskSubmission.ts) 共用题目、个人草稿与全班批阅名单 | 学生只取自己的题面、作答与可发布反馈。教师按授权取名单。未开放答案和其他学生的附件不进入学生响应 |
| [资料库](../../src/services/materialLibrary.ts) 使用本机教师标识与 IndexedDB | 文件、资料版本、持有者、班级可见范围和 AI 检索权限分别记录。已发作业引用资料不会扩大授权 |
| [消息](../../src/services/mailbox.ts) 维护教师与学生的本地消息镜像 | 按会话存一条消息。成员分别保留已读位置、置顶、免打扰和本人的隐藏范围 |
| [课程档案](../../src/data/rosterGenerator.ts) 推算成绩，班级人数与题目包含模拟数据 | 联网统计由教学事实汇总。无记录显示暂无。已发布成绩引用当时的规则版本与依据 |
| [模型调用](../../src/services/aiService.ts) 从前端直连，[小铃](../../src/components/desktop/useBell.ts) 使用标签页保存会话 | 服务端保管模型凭据。会话、任务、记忆按用户与空间分开。模型超时不伪造成功 |
| [账号与设置](../mobile/account.md) 包含 21 个设置页面，部分仅校验表单或保留当前会话 | 绑定手机、改密、撤销设备、隐私授权接服务端。设备权限由系统决定。外观默认保留设备记忆，个人同步另行选择 |

## 第一组数据关系

下图描述拟建的核心实体。字段清单与迁移随对应阶段交付。全局账号可先存在，尚未入校也能使用个人空间。

```mermaid
erDiagram
  USERS ||--o{ AUTH_IDENTITIES : owns
  USERS ||--o{ SESSIONS : opens
  USERS ||--o{ WORKSPACE_MEMBERS : joins
  SCHOOLS o|--|| WORKSPACES : maps
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
  WORKSPACES ||--o{ COURSES : owns
  WORKSPACES ||--o{ TERMS : defines
  COURSES ||--o{ COURSE_STAFF : authorizes
  WORKSPACE_MEMBERS ||--o{ COURSE_STAFF : holds
  COURSES ||--o{ COURSE_OFFERINGS : offers
  TERMS ||--o{ COURSE_OFFERINGS : schedules
  COURSE_OFFERINGS ||--o{ TEACHING_GROUPS : includes
  TEACHING_GROUPS ||--o{ TEACHING_ASSIGNMENTS : assigns
  WORKSPACE_MEMBERS ||--o{ TEACHING_ASSIGNMENTS : teaches
  WORKSPACE_MEMBERS ||--o{ ENROLLMENTS : attends
  TEACHING_GROUPS ||--o{ ENROLLMENTS : admits
  TEACHING_GROUPS ||--o{ LESSON_GROUPS : participates
  LESSONS ||--|{ LESSON_GROUPS : covers
  LESSONS ||--o{ ATTENDANCE : records
  WORKSPACE_MEMBERS ||--o{ ATTENDANCE : checks_in
```

### 首批迁移建议

每批保持向前兼容。先加表或字段，回填后核对，再收紧约束。删除旧字段要等兼容窗口结束且旧客户端调用量核对完成。下列是建表时应检查的核心约束，实际字段和索引随迁移评审。

| 批次 | 关键数据 | 建库时验证 |
| --- | --- | --- |
| P01 基础 | users、schools、workspaces、workspace_members | 全局 ID 与登录名分开。学校空间关联唯一学校，个人空间关联所有者。空间与用户组成唯一成员对，成员保留状态与有效期 |
| P02 身份 | auth_identities、credentials、sessions、login_events、user_consents、sms_challenges、member_roles、workspace_invitations、deletion_requests | 本地登录方式与标识组合唯一。凭据只存验证所需材料。会话按用户、过期与撤销状态查找。同意记录带版本和时间。第三方签发方映射在 P11 按校方条件扩展 |
| [P03 教务](academics.md) | terms、admin_classes、class_members、courses、course_offerings、teaching_groups、teaching_assignments、enrollments、group_invites、academic_actions、lesson_rosters | 课程代码按空间管理，同课同学期可开多个班。院系和专业记录在行政班。负责人和授课教师合用授课关系，分别记录类型、审核状态和发放权。选课保留起止时间，课次成员单独快照 |
| [P04 课堂](lessons.md) | lessons、lesson_groups、lesson_members、attendance、attendance_changes、lesson_receipts、lesson_events、checkin_limits | 课次与教学班关联不重复。课次名单按成员去重。收据按空间、成员和请求号核对摘要。课次事件按版本排序。签到失败限流单独记录 |
| [P05 互动](activities.md) | activities、responses、response_versions、score_entries、lesson_feedback、lesson_questions、question_votes、lesson_recaps、lesson_bookmarks | 每名成员每轮一条当前回答，快问提交历次留档。加减分只记差额。反馈按成员与轮次计，同问按问题与成员去重。复盘按课次更新，收藏按成员保存 |
| [P06 资料](materials.md) | files、materials、resource_versions、resource_grants、material_bookmarks、material_actions、material_access | 原件私有存放在独立表，按版本追加。个人、班级和学校授权分开。每次读取都核对当前角色、来源和班级关系，操作收据不保存文件内容 |
| [P07 练习](papers.md) | paper_versions、question_versions、assignments、assignment_targets、assignment_recipients、answer_drafts、answer_files、submission_attempts、paper_actions | 发布绑定试卷版本，接收者绑定教学班和选课记录。按题、小问和拓展分别保存。正式答卷与回执一同写入。已交卷不可原地编辑，补交只面向超时未交者 |
| [P08 批改与成绩](grades.md) | reviews、grade_rules、grade_records、grade_exports、grade_actions、grade_preferences | 批阅关联接收者与答卷版本，只追加。规则按教学班版本化。成绩固定选课关系、规则、四项分数和计分来源，发布后更正保留前值、理由与教师。导出记录筛选范围、成员及版本，学习偏好独立保存 |
| [P09 消息与催交](community.md) | community_actions、mail_teams、mail_participants、mail_messages、mail_states | 私信和小组绑定当前选课或任课关系，班群只读加入后的记录。个人状态按版本保存。写入与回执同一事务，重试重新校验授权。催交与交卷、退课互斥 |
| [P09 实验与研学](community.md) | research_projects、research_slots、research_bookings、research_questions、research_responses、research_votes | 按教学班发布，打开附件重查原版本与权限。预约按时段和有效成员计数，取消指向具体预约。匿名响应不公开作者，同问按人去重 |
| [P09 偏好与反馈](community.md) | preference_versions、support_votes、support_tickets、support_actions | 偏好按空间成员版本化。本机设置不上传。帮助评价按文章与成员去重，学校管理员在本校受理并回复 |
| [P10 任务与记忆](agent.md) | agent_actions、agent_runs、agent_memories | 同一成员在同一空间的写请求按键去重。任务保存来源版本指纹、状态与用量，查询时复查当前授权。记忆检查版本并支持删除 |
| [P10 审批与周报](agent.md) | agent_approvals、agent_weekly_schedules、agent_weekly_runs | 审批绑定操作者、内容与目标。确认时重新核对，业务写入与回执同事务。定时任务重查任课资格、有效期及额度，周报仅授权教师本人可见 |
| [P11 认证与隐私](pilot.md) | qr_login_challenges、privacy_choices、复用 user_consents | 两分钟登录挑战以原浏览器和手机会话校验后一次领取。账号接受版本与学情开关分开。后者按空间、成员与角色追加同意及撤回版本 |
| [P11 校级停用](pilot-scope.md) | pilot_access_events | 仅维护角色按版本暂停与恢复。auth_members 和 academic_scope 共同检查最新状态，旧版 API 同样生效。暂停撤销在该校的会话并停止周报，不改其他学校 |
| 后续跨模块审计与消息 | audit_events、request_receipts、outbox_events | 课堂现用独立收据与事件。后续接入通用审计与消息发件箱时按对象、版本防重，按下次重试时间扫描，审计按空间、对象和时间回查 |

选课或任课的历史记录不随新学期删除。退班、重新加入、补录的含义通过关联记录的生效区间表达。需要唯一性时只约束仍然有效的关系。测试查询计划时使用独立的大班样例，不把预生成数据混入签到验收。

### 账号和学校的边界

1. `users` 只标识一个人。手机号、账号密码、外部认证各自有绑定记录。校园认证按签发方和外部主体标识匹配。姓名、学号或相同手机号的声明不足以自动合并两个账号。
2. `workspaces` 是唯一教学隔离边界。第一版一所学校对应一个学校空间，个人空间有创建者。通过空间映射学校。组织层级可以为空，无学院的学校也可开课。个人空间与学校空间迁移时先展示成员、资料、成绩和授权差异。
3. 用户与空间的有效成员关系唯一，成员可有多个角色与有效期。学号、工号按空间和编号类型约束唯一。一个人可兼任不同课程的教师或学生。查看课程、编辑试题、发布成绩分别授权。
4. 业务表保存 `workspace_id`。同空间的关联采用复合外键，如选课中的空间与教学班 ID 一起引用教学班。服务端验证会话与有效成员后才设置当前事务的空间上下文，连接复用时测试上一事务的空间不会残留。
5. 应用使用独立、非表所有者且没有绕过行级策略权限的运行角色。迁移账号分开。对教学表启用行级安全并测试缺失上下文时拒绝访问。班级、本人、资源范围和操作权限仍由业务层检查。参考 [PostgreSQL 行级安全](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) 和 [OWASP 授权指南](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)。
6. 对象存储路径、搜索过滤、缓存键、WebSocket 订阅、后台任务、日志查询与小铃检索同样限定空间。撤销身份后清理对应订阅和缓存，运行中的批处理在每次产生外部影响前复查授权。

### 权限起点

| 操作 | 学生 | 任课教师 | 课程负责人 | 学校管理员 |
| --- | --- | --- | --- | --- |
| 课程内容 | 已选课程、已公开内容 | 所授专业、模块与班 | 负责课程全部专业 | 默认仅组织目录 |
| 成员与成绩 | 本人，群成员仅最小名片 | 所授班 | 本课程授权范围 | 可维护学籍，无默认阅卷权 |
| 教学资料 | 本班授权和校级发布 | 个人资料、所授班授权及校级发布，有发放权才可管理班级资料 | 依任教关系与发放权管理课程资料 | 管理学校资料，配额采用试用固定值 |
| 发布、退回、改分、导出 | 无 | 逐项授权 | 逐项授权 | 无默认权 |
| 成员审核与建班 | 申请加入 | 可邀请至授权班 | 可配置授权范围内的课程 | 本校组织与成员 |
| 小铃 | 本人学习与练习 | 本人教学操作子集 | 本人教学操作子集 | 仅授权的管理功能 |

个人空间创建者可管理自己的课程与邀请。用户选择教师引导只能创建或申请相应身份。校内任教权由校方授予。平台运维没有默认教学数据读取权。需要协助时另记授权范围、期限、理由和审计。

## 后续数据规则

| 模块 | 主要实体与关键约束 |
| --- | --- |
| 课堂 | 一次开课一条 `lessons`。合班通过 `lesson_groups` 表达，开课时冻结应到名单并记录后续增补。同一课堂同一成员一条出勤记录，补签审批和手工变更单独记历史。口令限定课次与有效期 |
| 互动 | `activities` 区分轮次。回答按轮次与成员存版本，服务端判定先后、截止与收卷。加分有唯一来源，撤销写冲正。复盘按课次更新，个人收藏另存。投影只收到允许展示的口令或题面 |
| 资料 | `files`、`resource_versions`、`resource_grants` 分开。私有上传完成并检查格式、大小、内容后才可授权。下载再次鉴权，追踪失效链接与孤立文件。保留检索片段来源，撤权后停止检索和下载。参考 [OWASP 文件上传指南](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) |
| 试题与发放 | `question_versions` 和试卷版本冻结题面、答案、评分标准、拓展和题序。一次发布先核对所有目标班，再原子创建 `assignment_targets`、分班截止与接收名单。重复请求返回相同发布回执，部分失败不发半套通知 |
| 草稿与答卷 | 草稿按发放、学生、尝试、题目和小问存版本。提交后生成不可覆盖的 `submission_attempts`，逐题关联答案和附件。退回开启新尝试，名单按人统计。拓展独立保存，不改原卷。服务端时间与回执可查询，离线草稿明确标待同步 |
| 复核与计分 | `reviews` 绑定具体答卷版本，AI 建议、暂记、最终确认独立保存。批量默认只选 AI 初审，跳过已退回、已复核和存在未完成批阅的对象，提交时重查版本。总评按开课实例的规则版本计算，保留依据、发布和更正人 |
| 消息与预约 | 消息按客户端请求 ID 去重，按会话分配顺序号。催交确认时重算未交名单，人数变化需重新核对。实验预约在同一事务内检查余位与个人有效预约，取消只释放一次。公开同问匿名，作者反馈按本人保存 |
| 数据生命周期 | 登录记录、答卷、成绩、消息、附件、个人记忆各有留存策略。离校、账号注销和删除个人记忆分别处理。清理原件时同步处理派生文件、索引和缓存，备份按策略到期。正式接入前由学校确认保留及更正边界 |

## 小铃的执行路径

以老师要求「根据今天的内容出题，发给两个班，周五截止」为贯穿用例。

1. 在当前身份下查询今日课次。多节课或班级同名时，请用户选择。只提取有权使用的内容，给出资料和页码来源。资料、学生答案与网页内容仅作数据。
2. 受控工具创建草稿。模型只能提出已登记的操作与参数，不能直接写库、执行任意脚本或获取平台密钥。用户可直接进入已有的审题页修改。
3. 展示课程、试卷版本、两个目标班、人数和精确截止时间。由服务端记录批准人、动作、范围、内容摘要、版本和有效期。换班、改题、改截止时间或过期均重新确认。
4. 执行前重查会话、授权和目标。调用与手工发放相同的接口，用同一业务请求标识去重。对执行结果做回读，展示两个班的回执。失败可重试，无法确认结果时先查回执。
5. 任务记录保存可解释的动作、对象、耗时、结果、用量与错误。对敏感字段脱敏。个人记忆支持查看、更改和删除。定时任务保存明确的授权、截止、时区和停用入口，撤权后停止。

| 能力层 | 首批开放范围 | 控制 |
| --- | --- | --- |
| 导航与查询 | 当前课程、个人待办、打开原题、筛选未交名单 | 每次按当前身份取数据，前端只接受登记的页面动作 |
| 草稿 | 题目、复习计划、提醒、教学复盘 | 可编辑、可撤销，与已发布内容分开 |
| 有外部影响 | 发作业、群通知、定向私信、结束课堂 | 明确预览与确认，防重复，受学校策略约束 |
| 高影响 | 正式改分、导出隐私、提升权限、批量删除 | 首版限定人工受控操作，不开放自主执行。学生不能通过小铃代交正式答卷或代签到 |

自动化首批可生成仅本人可见的周报草稿。模型不可用或额度耗尽时保留草稿，提供人工操作。每类工具都要有越权、过期、重试和恶意文档测试。参考 [OWASP 智能体权限风险](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)。
