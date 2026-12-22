# 铃后 AfterBell · 移动课堂

学生和教师共用一套移动端应用。打开根地址默认进入学生端，电脑浏览器中也显示手机布局。在「我的 → 设置」切换身份，在「我的 → 个性化」选择晴日或光序。

## 本地运行

安装 Node.js 22 或 24，在项目目录中运行以下命令。

```sh
npm ci
npm run dev
```

打开终端显示的地址。默认端口为 5173，若已被占用，以终端显示的端口为准。

| 入口 | 本机地址 |
| --- | --- |
| 学生端 | [学生首页](http://localhost:5173/#student/mobile) |
| 教师端 | [教师首页](http://localhost:5173/#teacher/mobile) |
| 研学实践 | [实验工坊与同问广场](http://localhost:5173/#student/mobile/research) |

## 体验课堂

1. 在同一浏览器下打开学生端和教师端两个标签页，使用相同的主机名和端口。
2. 在教师端选择班级并开始上课，在学生端输入教师端显示的四位口令。
3. 试用举手抢答、教师加分、随堂快问和快答。下课后查看课堂复盘和学生小结。

项目包含演示课程和模拟记录。业务数据保存在浏览器中，同一来源和浏览器配置下的标签页可以联动。不同电脑或手机的本地数据相互独立。切换身份用于演示，未提供多用户认证。

## 构建与检查

```sh
npm run build
npm run preview
```

[移动端说明与测试](docs/mobile/README.md) · [学生功能](docs/mobile/student.md) · [教师功能](docs/mobile/teacher.md) · [消息、设置和小铃](docs/mobile/account.md)

静态托管使用构建生成的 `dist` 目录。仓库提供了 [GitHub Pages 构建流程](.github/workflows/deploy-pages.yml)。
