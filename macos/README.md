# macOS 分发壳（MVP）

组装 **未签名** 的 `Feature Hub.app` / DMG：捆绑 Python 起本地 server，**AppKit + WKWebView** 独立窗口加载 UI。

## 决策

| 项 | 取值 |
| --- | --- |
| 壳 | AppKit + WKWebView（`launcher/Sources/FeatureHub`） |
| Python | 捆绑 python-build-standalone |
| 架构 | 跟本机构建机（`uname -m`） |
| 签名 | 不做；右键 → 打开 / `xattr -cr` |

## 目录

```text
macos/
├── Info.plist
├── launcher/
│   └── Sources/FeatureHub/
│       ├── main.swift           # NSApplication + WKWebView 窗口
│       └── ServerProcess.swift  # 启停捆绑 Python server
├── resources/
│   ├── AppIcon.icns             # Dock / Finder 图标
│   ├── AppIcon-1024.png         # 母版
│   ├── generate-app-icon.swift  # 重绘母版
│   └── build-icns.sh            # PNG → icns
├── scripts/
│   ├── package.sh               # 一键：icon → Python → .app → DMG
│   ├── bundle-python.sh
│   ├── build-app.sh
│   └── build-dmg.sh
├── .cache/                      # gitignore
└── dist/                        # gitignore
```

运行时（可写，不在 `.app` 内）：

- `~/Library/Application Support/FeatureHub/hub.config.json`
- `~/Library/Application Support/FeatureHub/data/`
- `~/.feature-hub/logs/server.log` — 捆绑 Python server 输出
- `~/.feature-hub/logs/shell.log` — 壳启动 / 错误 / Settings 等

排障：`tail -f ~/.feature-hub/logs/shell.log ~/.feature-hub/logs/server.log`

开发 Web/API 仍用仓库根：`./start-feature-hub.sh`（浏览器；server 同样追加到 `~/.feature-hub/logs/server.log`）。

## 工具链（首次必做）

需要 **完整 Xcode**（仅 Command Line Tools 常与 SDK 版本错配，无法 `import AppKit`）：

```bash
# App Store / developer.apple.com 安装 Xcode 后：
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept   # 若提示
xcodebuild -runFirstLaunch

swiftc -version
xcrun --show-sdk-path             # 应指向 Xcode.app 内 SDK
```

自检（应无报错）：

```bash
echo 'import AppKit' | swiftc -typecheck -sdk "$(xcrun --show-sdk-path)" -framework AppKit -
```

## 一键打包（推荐）

从仓库根：

```bash
./macos/scripts/package.sh
```

流水线顺序：

1. 重绘 `AppIcon-1024.png` → `AppIcon.icns`
2. 捆绑 Python（`.cache` 已有则跳过下载）
3. `swiftc` 编译壳并组装 `Feature Hub.app`
4. 打 DMG

常用选项：

```bash
./macos/scripts/package.sh --skip-icon   # 不重绘图标，沿用现有 .icns
./macos/scripts/package.sh --no-dmg      # 只出 .app
./macos/scripts/package.sh --help
```

### 产物

- `macos/dist/Feature Hub.app`
- `macos/dist/FeatureHub-<version>-macos-<arch>.dmg`

### 验收

1. 停掉占用 `9527` 的开发服务（若有）。
2. `xattr -cr "macos/dist/Feature Hub.app"`
3. `open "macos/dist/Feature Hub.app"`（或右键 → 打开）。
4. 应出现 **独立窗口**（WKWebView，不是系统浏览器）。
5. 关闭窗口后 server 应退出（端口释放）。
6. 失败看：`~/.feature-hub/logs/shell.log` 与 `~/.feature-hub/logs/server.log`

## 分步（与一键等价）

在仓库根执行；任一步失败可单独重跑。

### 1) 图标

规范：画布 **1024**，砖 **824×824**（边距 **100**），**r=185.4 continuous**。

```bash
cd macos/resources
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer \
  "$DEVELOPER_DIR/Toolchains/XcodeDefault.xctoolchain/usr/bin/swift" \
  generate-app-icon.swift "$(pwd)"
./build-icns.sh
cd ../..
```

### 2) 捆绑 Python

```bash
./macos/scripts/bundle-python.sh
```

404 时到 [python-build-standalone releases](https://github.com/astral-sh/python-build-standalone/releases) 核对后：

```bash
FEATURE_HUB_PBS_TAG=… FEATURE_HUB_PY_VERSION=… ./macos/scripts/bundle-python.sh
```

### 3) 组装 `.app`

```bash
./macos/scripts/build-app.sh
```

### 4) 打 DMG

```bash
./macos/scripts/build-dmg.sh
```

仅重编壳（Python / 图标已就绪）：

```bash
./macos/scripts/build-app.sh
# 或
./macos/scripts/package.sh --skip-icon --no-dmg
```

## 仓库内保留什么

提交：源码、脚本、`AppIcon.icns` / `AppIcon-1024.png`、`Info.plist`、本 README。  
不提交（本地可删）：`.cache/`、`dist/`、`.DS_Store`。

## 壳菜单（已实现）

Application 菜单：`About Feature Hub`、`Settings…`（⌘,）、`Quit Feature Hub`（⌘Q）。  
Settings 打开 Web 设置弹层（`window.FeatureHubSettings.open`），目前仅可改 `workspace`；其余路径见 `~/Library/Application Support/FeatureHub/hub.config.json`。  
Window：`Enter Full Screen`（⌃⌘F）；绿灯亦可进系统全屏。

## 非目标（后续）

- codesign / notarize  
- universal 双架构  
- 菜单栏常驻  
