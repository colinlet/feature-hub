# Feature Hub

**Do the work with AI. Keep what works.**  
**用 AI 把事做完，把方法留下。**

## Why it matters

1. **模型会错** — 单步再准，步骤一多也容易整单失败  
2. **错了就贵** — 真正贵的不是一次调用，而是反复重做才交付出去  
3. **宜分步、可重试** — 切成 task，坏一段修一段，别整单推倒  
4. **人定标准** — 什么叫完成、什么方法值得留下，只能人来定，再沉淀回去  

## Architecture

```text
┌─────────────────────────────────────────────────────────────┐
│ ① 流水线                                                      │
│    需求  ──►  task-n  ──►  交付                               │
└───────────────────────────┬─────────────────────────────────┘
                            │ 上下文 / 能力
┌───────────────────────────▼─────────────────────────────────┐
│ ② 支撑层                                                      │
│    领域知识  │  工具箱（skills / rules / scripts）  │  代码仓   │
└─────────────────────────────────────────────────────────────┘
```

| 仓库（建议） | 作用 |
| --- | --- |
| `feature-hub`（本仓） | 产品壳：Web UI + 本地 HTTP 服务 |
| `knowledge`（如 `~/knowledge`） | 领域知识物料 |
| `toolbox`（如 `~/toolbox`） | 工具箱物料 |

## Requirements

- **Python 3.10+**（仅标准库，无需 pip 依赖）
- macOS / Linux（启动脚本为 bash；Windows 可自行用 `python3 server/hub_server.py`）
- 可选：已安装 Grok Build CLI（Shell Command: Install `grok-build` in PATH），用于「用 Grok Build 打开」；也兼容 Cursor CLI / 旧配置 `cursorBin`

## Quick start

```bash
git clone <this-repo> feature-hub
cd feature-hub

# 1) 生成本机配置（不要提交 hub.config.json）
cp hub.config.example.json hub.config.json

# 2) 编辑路径：workspace 必须已存在；其余路径可先手改 hub.config.json
#    默认约定：
#      workspace → ~/workspace（也可在 Web / App 设置里改）
#      knowledge → ~/knowledge
#      tools     → ~/toolbox
#      repoRoots → []（本地仓库候选池；手改配置）
#    knowledge / tools 目录可稍后创建或 clone 物料仓后再挂
mkdir -p ~/workspace ~/knowledge ~/toolbox

# 3) 启动（默认 http://127.0.0.1:9527 ）
./start-feature-hub.sh

# 4) 可选：重建任务索引
./build-feature-hub.sh
```

指定配置文件：

```bash
./start-feature-hub.sh /path/to/hub.config.json
```

### Demo workspace（可选）

仓库内附带最小示例任务目录，可把 `hub.config.json` 的 `workspace` 临时指到：

```text
examples/demo-workspace
```

其中包含一个示例 task，便于验证列表与阅读流程。

## Configuration

| 字段 | 说明 |
| --- | --- |
| `workspace` | task 根目录（**必须已存在**；可在 Web / App **设置**里改） |
| `knowledge` | 领域知识根目录（手改配置；模板 presets 可覆盖） |
| `tools` | 工具箱根目录（手改配置） |
| `repoRoots` | 本地代码仓候选路径列表（可选；手改配置；「编辑 Workspace」候选池） |
| `taskPattern` | task 目录名正则，默认 `^\d{2}-.+`（如 `01-接入支付`） |
| `host` / `port` | 服务监听地址，默认 `127.0.0.1:9527` |

任务目录约定：`编号-名称`（两位数编号）。每个 task 根下有 **`task.json`** 元数据：

```json
{ "status": "active", "template": "feature" }
```

- `status`：`active` \| `done` \| `deleted`（软删：目录保留，默认列表隐藏）  
- `template`：创建时选用的模板 id（可选；旧任务可能没有）  

已废弃独立 `archive/` 目录：进行中/已完成都住在 `workspace/`，用状态字段区分。

新建 task **必须选择模板**（`templates/*.json`），创建时按 presets 初始化：

1. `knowledge`：在 task 根下建立 `<include> → <root>/<include>` 软链（扁平，无外层 `knowledge/` 目录）  
2. `toolbox` / `repository`：写入 `main.code-workspace` 的 folders（任务根 → toolbox → repository）  
3. 写入 `task.json`（`status: active`，`template: <id>`）  
4. 源路径不存在时跳过并返回 `warnings`，不阻断创建  

从旧版 `archive/` 迁移：

```bash
python3 scripts/migrate-archive-to-task-json.py
./build-feature-hub.sh
```

Web / App **设置**目前只支持修改 `workspace`；`knowledge` / `tools` / `repoRoots` 请直接编辑 `hub.config.json`（改完需重启服务）。

### Task templates

| 文件 | 说明 |
| --- | --- |
| `templates/feature.json` | 功能迭代（artifact: code） |
| `templates/video.json` | 视频制作（artifact: video） |

模板字段：`id` / `label` / `description` / `artifact` / `presets.knowledge` / `presets.toolbox` / `presets.repository`。

## Security

- 默认只监听 **`127.0.0.1`（本机）**。服务**没有登录鉴权**，能按配置读写你指定的本地目录。
- **不要**把 `host` 改成 `0.0.0.0` 或暴露到公网 / 不可信局域网。
- `hub.config.json` 含本机路径，已加入 `.gitignore`；请使用 `hub.config.example.json` 作为模板分享。

## Usage tips

- 首页：筛选全部 / 进行中 / 已完成，按模板新建 task，刷新索引  
- 任务根：编辑 Workspace folders、用 Grok Build 打开（`grok-build --classic`）  
- 阅读：Markdown 目录、代码/JSON 预览；顶栏语言切换（中/EN）  
- 「用 Grok Build 打开」会自动探测 `Grok Build.app`；也可设 `grokBuildBin`（兼容旧 `cursorBin`）
- `.html` 在浏览列表显示「↗ 预览」，新标签打开 `/preview/...`（相对 JSON/CSS/JS 可加载）

## Layout

```text
hub.config.example.json   # 配置模板
hub.config.json           # 本机配置（不提交）
templates/                # 新建 task 模板（presets）
server/                   # Python HTTP API + 静态资源服务
web/                      # 前端
examples/demo-workspace/  # 最小示例 workspace
```

## License

MIT — see [LICENSE](./LICENSE).
