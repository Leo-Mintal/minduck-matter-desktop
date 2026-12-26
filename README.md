# Minduck Matter Desktop

Minduck 的 macOS 客户端把对话和浏览器放在同一扇窗口里。你可以在左侧安排任务，在右侧查看网页操作，也可以通过桌宠了解任务进度。

Electron 从本地加载打包好的界面，登录、对话和任务请求发往配置的服务端。业务界面在 `minduck-matter-web-prod` 仓库维护。这个仓库负责窗口、浏览器、桌宠、系统权限和安装包。

## 选对工作目录

Matter 和 Pilot 共用 Web 源码，各自维护客户端配置和安装包。在桌面项目根目录执行 `node -p "require('./package.json').name"` 可以确认当前产品。

| 项目 | Matter | Pilot |
| --- | --- | --- |
| 包名 | `minduck-matter-desktop` | `minduck-pilot-desktop` |
| 开发目录 | 主仓或 Matter 工作树 | 独立的 Pilot 工作树 |
| 默认服务 | [matter.minduck.com](https://matter.minduck.com) | 连接 VPN 后访问 Pilot 服务 |
| 客户端更新 | 正式版支持应用内更新 | 单独分发新版安装包 |
| 打包输出 | Matter 主仓的 `release/` | Pilot 工作树的 `release/` |

## 第一次启动

准备一台 Apple Silicon Mac，安装 Xcode Command Line Tools、Node.js 24 和 pnpm 10.13.1。将 Web 仓库和桌面主仓放在同一父目录，然后从桌面主仓或 Pilot 工作树根目录执行以下命令。

```bash
# 如果 Web 仓库放在其他位置，将下面的路径换成实际的绝对路径。
desktop_root="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
export MINDUCK_WEB_SOURCE="$desktop_root/../minduck-matter-web-prod"
export MINDUCK_NODE_HEADERS="$(node -p 'require("path").resolve(process.execPath, "../../include/node")')"

pnpm --dir "$MINDUCK_WEB_SOURCE" install --frozen-lockfile
pnpm install --frozen-lockfile
pnpm start
```

启动脚本先校验桌宠资源、编译 macOS 激活模块，再依次执行 Web 仓库的 `build` 和 `build:desktop-shell`。构建结果写入 `web-dist/` 后，Electron 会打开客户端。修改 Web 源码后，退出客户端再运行 `pnpm start` 即可查看改动。

### 连接本地后端

如果后端已在本机 8080 端口运行，可以只为这次启动切换服务地址。

```bash
MINDUCK_MATTER_ORIGIN=http://localhost:8080 pnpm start
```

填写服务根地址，省略 `/api`、查询参数和片段。有效的环境变量优先于客户端设置。移除该变量并重启即可恢复设置中的地址。

HTTP 仅支持 `localhost`、`127.0.0.1`、`[::1]` 和私有 IPv4 地址（`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`），可指定端口。HTTP 不加密，请仅在可信网络中使用。公网地址和其他域名均需 HTTPS。

## 修改与验证

| 功能 | 代码入口 | 验证命令 |
| --- | --- | --- |
| 窗口、菜单和内置浏览器 | [主进程](src/main.cjs) · [浏览器宿主](src/electronBrowserHost.cjs) | `pnpm run test:browser-chrome` |
| 前端构建和本地资源加载 | [Web 构建](scripts/build-web.cjs) · [资源加载](src/bundledFrontend.cjs) | `pnpm run build:web` 后运行 `pnpm run test:bundled-frontend` |
| 启动激活 | [激活流程](src/desktop-access/) | `pnpm run test:desktop-access` |
| 本机文件和命令执行 | [本机执行模块](src/local-exec/) | `pnpm run test:local-exec` |
| 桌宠行为和形象 | [桌宠集成](minduck-matter-coopanion/src/) · [运行时说明](minduck-matter-coopanion/README.md) | `pnpm run check:companion` 后运行 `pnpm run test:companion` |

运行 `pnpm test` 执行全套 Node.js 测试。排查并行测试问题时，可用 `node --test --test-concurrency=1 scripts/*.test.cjs` 逐个文件重跑。涉及窗口的检查需要可用的 macOS 图形会话，建议先完成一次本地启动。

## 打包 macOS 客户端

[打包脚本](scripts/package-macos.sh) 默认从 Web 远端拉取最新 `dev`，在临时目录重新构建前端，再生成 arm64 DMG 和 ZIP。打包机需要能读取 Web 远端，并配置好 Developer ID 签名和 Apple 公证。证书和密钥保存在本机钥匙串或构建环境中。

**测试包**保留当前版本号。给这次构建取一个名称，方便区分同版本的多个安装包。

```bash
MINDUCK_MACOS_TEST_BUILD_NAME=browser-check pnpm dist:mac
```

**正式包**先把 [package.json](package.json) 中的版本号提高到线上版本之上，将更新说明写入 [CHANGELOG.md](CHANGELOG.md) 对应版本，再执行 `pnpm dist:mac`。打包完成后仍需单独分发。

| 产物 | 位置 |
| --- | --- |
| 上例生成的测试包 | `release/<版本>/tests/browser-check/` |
| 正式包 | `release/<版本>/` |
| 正式包的更新清单与校验记录 | `release/<版本>/metadata/` |

## 常见问题

**找不到 Web 项目怎么办？**

检查 `MINDUCK_WEB_SOURCE` 指向的目录是否包含 `package.json` 和已安装的依赖。打包时，脚本会从该仓库读取 `origin`，也可以用 `MINDUCK_WEB_REMOTE` 指定远端。

**编译时找不到 `node_api.h` 怎么办？**

确认 `MINDUCK_NODE_HEADERS` 指向包含该文件的目录。切换 Node.js 版本后，重新执行启动示例中设置该变量的命令。

**为什么本地能看到改动，安装包里却没有？**

本地启动读取指定的 Web 工作目录，打包默认读取远端 `dev`。对照打包日志中的 Web 提交号，确认改动已合入。

**macOS 拒绝访问文件后，在哪里调整权限？**

在「系统设置 → 隐私与安全性 → 文件与文件夹」中找到对应客户端，按任务需要开启目录访问权限。
