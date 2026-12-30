# 铃后 P01–P11 · 本地启动与验收

联网入口支持账号、空间、学校教务、课程与课表、[课堂](activities.md)、[教学资料](materials.md)、[练习与交卷](papers.md)和[批阅与成绩](grades.md)。原演示站保留师生界面和本机数据。本地开发使用 `db:seed` 初始化十个虚构账号和两所学校的班课，详见[账号联调](accounts.md)和[教务联调](academics.md)。升级旧环境先执行 `npm run api:install` 安装锁定的依赖，执行 `db:up` 后重新运行 `db:seed` 即可补齐课程。它不会重置已有密码、重新授权或恢复已退课程。

## 第一次启动

使用 Node.js 24 或 22.13 以上的 22.x、npm 和带 Compose 的 Docker 引擎。运行浏览器回归还需安装 Chrome。以下命令都从项目根目录执行。Windows PowerShell 若限制脚本执行，可直接将 `npm` 写成 `npm.cmd`。

先启动 Docker Desktop 或本机使用的 Docker 服务，在第一个终端执行以下命令。

```sh
docker info
docker compose version
npm ci
npm run api:install
npm run db:up
npm run db:seed
npm run api:dev
```

等 API 启动后，在第二个终端运行以下命令。

```sh
npm run dev:online
```

| 地址 | 应看到的结果 |
| --- | --- |
| [联网入口](http://127.0.0.1:5174/) | 未登录时选择手机号或密码。已有会话时按当前身份展示课程、教务管理或空间选择。服务不可用时可重试 |
| [存活检查](http://127.0.0.1:3100/health/live) | API 能响应就返回 200 和请求编号 |
| [就绪检查](http://127.0.0.1:3100/health/ready) | 使用受限运行身份，核实成员表权限与行级安全。就绪返回 200，未就绪返回 503 |
| [接口文档](http://127.0.0.1:3100/docs) · [OpenAPI JSON](http://127.0.0.1:3100/openapi.json) | 运行检查、账号、空间和教务操作的请求与响应 |

默认只监听本机。联网页面使用同源代理访问健康检查、账号和教务接口。若 5174 被占用，应在启动 API 前将后端进程的 `AFTERBELL_ORIGIN` 改为与前端完全相同的回环来源，包含端口且无末尾斜线。用 Ctrl+C 停止两个终端，再运行 `npm run db:stop` 停止本项目的开发库与测试库，保留数据卷。下次启动时重跑 `db:up`、`api:dev`、`dev:online`。后端源码修改后重启 `api:dev` 重新编译。

原有演示仍可单独使用 `npm ci`、`npm run dev`，访问 [学生端](http://localhost:5173/#student) 或 [教师端](http://localhost:5173/#teacher)。只运行演示不需要 Docker 和后端依赖。GitHub Pages 工作流使用演示产物 `dist`，联网产物位于 `dist-online`。

## 目录和配置

| 用途 | 归属 |
| --- | --- |
| React 与 Vite | 根 [package.json](../../package.json) 和 [前端锁文件](../../package-lock.json)。独立联网入口在 [src/online](../../src/online/main.tsx) |
| Node 服务 | [apps/api](../../apps/api/package.json) 使用自己的 [依赖锁文件](../../apps/api/package-lock.json) 和 tsconfig。主要版本为 NestJS 11.2.15、pg 8.23.1、Prisma 7.10.1 和 TypeScript 5.9.3 |
| PostgreSQL 16 | [Compose](../../compose.yaml) 分开开发与测试容器、网络、密码和数据卷。本机映射为 `127.0.0.1:55432` 的 `afterbell_dev` 与 `127.0.0.1:55433` 的 `afterbell_test` |
| 数据库角色 | [roles.sql](../../infra/postgres/roles.sql) 仅在空卷初始化时执行。迁移角色维护表，应用角色执行受限操作，只读核查角色用于本地验收。应用不使用数据库管理员 |
| 数据模型 | [schema.prisma](../../apps/api/prisma/schema.prisma) 与 [迁移目录](../../apps/api/prisma/migrations)。P01 五张基础表，P02 新增九张账号相关表，P03 十张教务表，P04 八张课堂表，P05 九张互动表，P06 七张资料表，P07 九张练习与答卷表，P08 六张批阅、成绩与偏好表，P09 十五张消息、研学、偏好与受理表，P10 六张小铃任务、记忆、回执、审批与周报表，P11 三张扫码、学情选择与学校启停记录表，共 87 张业务表。测试库包含 P01 两个无凭据成员及 P02 十个固定身份 |

通常无需手写环境变量。数据库启动脚本在用户主目录的 `.afterbell/afterbell-local` 下生成本机随机凭据，通过 Compose 文件挂载提供给数据库。不要将凭据和备份上传到仓库或发送给其他同学。保留已有卷时也要保留对应的凭据。若出现授权失败，先核对项目名、端口与凭据位置，避免直接删除数据卷。[Docker Compose 文件凭据说明](https://docs.docker.com/compose/how-tos/use-secrets/)

端口冲突时，可参考 [环境样例](../../.env.example) 在根目录的本地 `.env` 中设置 `AFTERBELL_DEV_PORT` 和 `AFTERBELL_TEST_PORT`，取两个不同的空闲端口。若同机运行另一个副本，也在两个终端中设置相同且唯一的 `AFTERBELL_PROJECT`，例如 `afterbell-team2`，配合不同端口隔离数据和凭据。

本机启动脚本按指定目标构造连接，忽略外部传入的数据库 URL。直接启动编译后的 API 时需要注入 `DATABASE_URL`，使用 `afterbell_app` 角色。默认 API 端口 3100，与前端代理一致。[小铃生成方式](agent.md)默认使用本地模板，无需任何外部模型配置。测试与迁移脚本分别使用应用、核查、迁移三种角色，按目标生成地址。

## 复测

先完成依赖安装。前三项请按顺序执行，联网浏览器测试会连接第二项创建的测试库。

| 命令 | 验证内容 |
| --- | --- |
| `npm run db:up` | 启动开发库、检查模型、应用已提交迁移、查看版本，不插入演示学生 |
| `npm run verify:backend` | 创建或复用独立测试库，迁移两次，比较数据库和模型，初始化两校数据，执行数据库与 HTTP 测试、接口一致性检查、独立恢复 |
| `npm run verify:online` | 在测试容器另建空库并执行迁移，验证断线恢复、注册、设置、身份与会话、课程课表、审核、名单、选退课、小铃、[跨会话签到](lessons.md)、[课堂互动与投影](activities.md)、[资料上传与撤回](materials.md)、[命题发放与交卷](papers.md)、[批阅与台账、批量复核](grades.md)、[消息、催交、研学与设置](community.md)、[小铃审批与私有周报](agent.md)和[手机确认登录与隐私](pilot.md)，结束后移除临时库。四种宽度截图保存到 `output/playwright` |
| `npm run verify:release` | 独立运行原有 11 组演示回归。首次运行会获取项目固定版本的 Playwright CLI |
| `npm run api:check` | 构建 API，比较 OpenAPI 和前端生成类型。无需数据库。接口有意变更时运行 `npm run api:contract` 并核对两个生成文件 |
| `npm run db:test` | 单独运行迁移、数据隔离与故障恢复测试。只有测试库会被加入虚构数据 |
| `npm run verify:pilot` | [虚构学校专项演练](pilot.md)，独立 Compose 项目，55543 测试端口。核对扫码、隐私、学校停用、两班并发、重启和数据恢复 |
| `npm run verify:rollback` | 仅使用已保存的 P10 构建与迁移，验证升级、旧版页面和 API 回退。归档路径见[试点说明](pilot.md) |
| `npm run db:restore-check` | 从已经通过 `db:test` 的测试库导出，恢复到唯一临时数据库，核对完成后移除本次临时库。保留原库和备份 |

恢复脚本只处理本地测试库，在同一测试容器中创建独立数据库。它比较迁移名与校验值、表数据量、跨表关系、所有者、权限和实际可见范围，再次检查源库。备份保留在用户主目录下的 `.afterbell/<项目名>/backups`，成功报告写到 `output/verification/restore.json`。当前演练不覆盖整台主机丢失、对象存储和异地恢复。[PostgreSQL 备份说明](https://www.postgresql.org/docs/16/app-pgdump.html)

新增表结构须新建版本化迁移。已执行的 SQL 保持不变。测试库会比较 Prisma 模型和真实数据库，行级策略、角色和复合约束另有实际读写断言。P01 的上下文由测试显式提供。P02 必须先验证会话和有效成员关系，再由后端在事务内设置用户和空间，禁止从客户端直接采信。P03 的 `POST /academic/{action}` 同样使用服务端会话，教务写入需提交防重复请求标识。[Prisma 迁移流程](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/development-and-production) · [PostgreSQL 行级策略](https://www.postgresql.org/docs/16/ddl-rowsecurity.html)

## P01 交付记录

基线为 `main` 的 `6525db9` 加本地改动。已核对当前仓库和可见分支，未发现既有的后端迁移目录。团队未提供的独立仓库不在本次核查范围。

| 任务 | 本地实测 | 检查依据 |
| --- | --- | --- |
| 01.1 | 另建干净源码副本，重新安装两份锁文件，独立端口与空卷启动，前端可在后端依赖安装前单独构建 | Windows、Node 24.15.0、npm 11.12.1。另一位同学在其他电脑复现仍待记录 |
| 01.2 | 两个数据库重启后均保留记录。在一次性副本中单独重建测试卷，开发库的核对记录仍在 | PostgreSQL 16.14，开发库和测试库分别绑定回环地址 |
| 01.3 | 缺配置、错误日志、请求编号、文档、连接超时及连接恢复均通过。中断测试连接后就绪状态 200 → 503 → 200，存活检查仍为 200 | [HTTP 测试](../../apps/api/test/http.test.mjs) |
| 01.4 | 模型无差异。重复应用无待执行迁移。两校同码课程、成员有效期、事务复用、跨校外键及读写权限检查通过 | [数据库测试](../../apps/api/test/db.test.mjs)。数据库与 HTTP 共 13 项通过，0 项跳过 |
| 01.5 | 导出 23,264 字节，首次恢复并核对耗时 2,754 毫秒，交付前复测 2,252 毫秒。五张表各 2 行，2 条完整课程关系，权限一致，源库未变。独立副本也通过 | [恢复脚本](../../apps/api/scripts/restore-check.mjs)，时间只对应这批虚构数据 |
| 01.6 | 320、390、1024、1440 像素宽度下通过，断线后可重试，未访问原演示存储。P01 当时仅有未登录状态 | [联网用例](../../tests/online/entry.playwright.js)，浏览器模拟尺寸，未做真机验收 |
| 01.7 | 本地分开验证接口、数据库、联网构建和演示版。在一次性副本中混入跨校结果或改错生成类型，两项检查均按预期退出 1 | [检查工作流](../../.github/workflows/phase-one.yml)。尚未推送或在 GitHub 托管环境运行 |

本轮改动后重新执行 `npm.cmd run verify:release`，原演示版全部 11 组通过，退出码为 0。覆盖 PC 和手机的师生流程、晴日和光序、拓展长文切题和换肤后恢复。该命令使用浏览器演示数据，联网入口由 `npm.cmd run verify:online` 单独检查。
