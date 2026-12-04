# 墨隐 Inkwell · AI 小说工坊

> 为长篇中文小说做的 AI 共写工作台。
> 左边管「要写什么」，中间只管「写」，右边管「人和词，还有文风」。

一个本地运行的单页应用：前端 React + Vite，后端 Express，数据全部落在你自己机器上。
模型走任何 **OpenAI 兼容**接口（DeepSeek 官方、DeepSeek Harness 本地网关、Ollama、vLLM、one-api、LM Studio 都行）。

![浅色界面](docs/screenshot-light.png)

---

## 目录

- [它解决什么问题](#它解决什么问题)
- [界面与功能](#界面与功能)
- [小说 Skill](#小说-skill)
- [面板折叠](#面板折叠)
- [快速开始](#快速开始)
- [桌面启动器](#桌面启动器)
- [接入模型](#接入模型)
- [数据存在哪](#数据存在哪)
- [快捷键](#快捷键)
- [设计说明](#设计说明)
- [目录结构](#目录结构)
- [推送到 GitHub](#推送到-github)
- [路线图](#路线图)

---

## 它解决什么问题

| 长篇写作的老问题 | 墨隐的做法 |
| --- | --- |
| 写到三十章，AI 忘了主角断过哪只手 | **记忆大纲**：人物、地点、物品、设定、伏笔分类存放，每次续写都注入 |
| AI 自动「提取记忆」时胡编 | **提取 → 人工批改 → 植入**：AI 只列候选，你逐条改完再点「植入完成」，由 AI 合并去重 |
| 续写跑题、写到别的地方去了 | **下章要领**作为最高优先级指令，压过一切自由发挥 |
| 前后人设崩、地点对不上 | **故事地图 + 人物性格卡**，随提示一起送给模型 |
| 写完才发现跟前面打架 | **衔接检查**：拿正文和档案逐项对一遍，给出连贯度评分、矛盾点和改法 |
| 想不出词，句子写得干 | **词句助手**：给语境，AI 给成语/书面词/口语说法，点一下就插进光标处 |
| 每次都要把文风要求重打一遍 | **小说 Skill**：贴一段你满意的文字 → AI 蒸馏成写作规则 → 存成可开关的 Skill，续写时自动生效 |
| 稿子散落各处 | 草稿自动存本地，一键写出 `正文/`，也能导出 Word / EPUB |

## 界面与功能

```
┌───────────────────────────────────────────────────────────────────────┐
│ 墨隐 书名 副标题    [模型] [CPU][GPU][MEM 实时读数]  [检索][主题][右栏][导出][设置] │
├──────────────┬───────────────────────────────────┬────────────────────┤
│ 下章要领      │ 工具条：字数/保存/目标字数/体检/续写  │  故事地图（可收起） │
│ （大输入框）   │                                   │   地点方位 + 人物卡 │
│──────────────│          ┌─────────────────┐        │────────────────────│
│ 记忆大纲      │          │  第 N 章         │        │  对话 ｜ 贴         │
│  主旨 / 检索   │          │  章节标题        │        │   求词 / 贴文风     │
│  分类条目列表  │          │  ─────────────  │        │────────────────────│
│──────────────│          │  正文（纸面排版） │        │  小说 Skill         │
│ 章节 / 统计    │          └─────────────────┘        │   可开关的写作规则   │
│  上一章/下一章 │  [提取记忆]               [保存到正文] │                    │
└──────────────┴───────────────────────────────────┴────────────────────┘
```

每一块卡片顶部都是一枚**标签**：点它就把这块收起来，只留标签停在原地，空出来的高度让给同栏其它卡片。

**左栏**

- **下章要领** — 这一章必须发生的事。续写时作为最高优先级指令；也可以点「AI 补全」，让模型根据记忆和上文拟一版。
- **记忆大纲** — 顶上一行是作品主旨（点一下就能改）；下面按人物 / 地点 / 物品 / 设定 / 伏笔 / 事件 / 关系分类，可检索、置顶、编辑。
- **章节** — 列表、新建、删除、上下移动排序、上一章 / 下一章；标题栏的柱状图标打开**写作统计**。

**中栏**

- 顶部工具条：字数、保存状态、目标字数、本次写作提示、**体检**、**续写**（流式，可随时停止）、**润色选中**。
- 纸面正文：宋体 / 黑体 / 楷体三套，首行缩进、两端对齐、字号行距可调，宽度按阅读舒适度锁在 752px。
- 底部左：**提取记忆** → 候选条目 → 人工批改 → **植入完成（AI 合并）**。
- 底部右：**保存到正文**，写入 `正文/NNN_章节名.md`。

**右栏**

- **故事地图**：地点按坐标摆在图上，点开能改方位和特征；下面是人物性格卡（写行为倾向，不写形容词堆砌）。
- **对话 / 贴**：两个页签共用一块面板。`对话` 是词句助手（输入想表达的意思，拿到 6 条候选，点词插词、点句插句）；`贴` 是文风蒸馏（见下节）。
- **小说 Skill**：可开关的写作规则列表，默认收起成一枚标签，点开才展开。

**顶栏工具**

- **全文检索**（`Ctrl/⌘ + Shift + F`）：跨章搜词，带上下文高亮，点结果直接跳到那一章。
- **导出**：`正文/` 逐章 Markdown、**DOCX**（宋体小四、首行缩进、按章分页）、**EPUB**（带封面与目录，能直接进阅读器）。

### 衔接检查长什么样

![衔接检查](docs/screenshot-check.png)

给这一章打连贯度分数，列出「严重 / 提醒 / 建议」三级问题，每条都指原文、说矛盾、给改法。
检查项：人物身份与性格、地点方位、时间顺序、物品归属、世界观规则、因果逻辑。

### 写作统计

![写作统计](docs/screenshot-stats.png)

总字数 / 章数 / 平均 / 最长，各章字数柱状图，最近 14 天日更曲线（从你第一次保存开始累积）。

## 小说 Skill

![小说 Skill](docs/screenshot-skill.png)

长篇写久了，真正难交代的其实是「文风」：这一本要冷白描，下一本要话本腔，每次开写都得重新讲一遍。
Skill 就是把这类要求变成一条**可以随时开关的写作规则**，存进项目，续写时自动拼进提示词。

### 三种来源

| 来源 | 怎么做 | 适合 |
| --- | --- | --- |
| **贴**（蒸馏） | 右下角 `对话` 旁边切到 `贴`，贴一段你满意的段落，或直接写「我想要冷一点的白描，短句多，不写心理活动」→ 点 **提炼出 Skill** | 手里有范文，说不太清规则 |
| **GitHub 导入** | `小说 Skill → 添加` → 填仓库地址 → **读取** → 确认后保存 | 想复用别人写好的 skill（`SKILL.md` 约定） |
| **手写** | `小说 Skill → 添加` → 自己写名字、简介、规则正文 | 规则很短，一句话说得清 |

蒸馏出来的 Skill 会**自动加入列表并勾选上**，下一次续写立刻生效；同时右下角的 Skill 面板会自己展开，让你看见它写了什么、随时改。

### GitHub 地址怎么填

导入走的是 raw 文件，程序会自动换算，下面几种写法都认：

```
https://github.com/<owner>/<repo>                        → main/SKILL.md
https://github.com/<owner>/<repo>/blob/main/style.md     → raw.githubusercontent.com/.../style.md
https://raw.githubusercontent.com/<owner>/<repo>/main/x.md → 原样读取
```

私有仓库不支持（不带 token 取不到 raw）。单文件上限 300KB，超时 12 秒；YAML frontmatter 里的 `name` / `description` 会被自动读出来填进表单。

> 国内网络拉 raw.githubusercontent.com 基本要过代理，程序会自己认系统代理（见[接入模型](#接入模型)）。如果还是超时，说明代理没被认出来 —— 在启动前设 `HTTPS_PROXY=http://127.0.0.1:7890` 再开一次。

### 规则怎么写才有用

- **写动作，别写形容词**。「少用『仿佛』『不禁』」比「语言要优美」有用一百倍。
- **一条一句**，用 `-` 列出来。AI 更容易逐条遵守。
- **别写剧情**。Skill 是「怎么写」，剧情归记忆大纲和章节要领管。
- 生效上限：**最多 5 条、每条 700 字**（按勾选顺序取），再多会挤掉正文上下文。

Skill 存在 `data/project.json` 的 `skills` 字段里，跟着项目走；换一本书就是另一套 Skill。

## 面板折叠

左右两栏的每块卡片，头部都是一枚标签。点一下收起，标签留在原地当书签；同栏其它卡片把空出来的高度**分掉**（`flex-grow` 按权重分），不留空洞。

- 收起状态记在浏览器 `localStorage`，下次打开还是你摆的样子。
- 收起不是卸载：内容仍在 DOM 里，展开时输入框内容、滚动位置、光标都还在。
- 首次打开只放重要的几块：左栏 `下章要领 / 记忆大纲 / 章节`，右栏 `故事地图 / 对话`；`小说 Skill` 默认收起，用到时再点开。

![面板折叠](docs/screenshot-collapse.png)

## 快速开始

需要 Node.js ≥ 20。

```bash
git clone https://github.com/<your-name>/inkwell-novel-studio.git
cd inkwell-novel-studio
npm install

# 开发模式（前端 5178，后端 8788，自动代理）
npm run dev
# 打开 http://127.0.0.1:5178

# 生产模式（单进程同时托管前端与接口）
npm run build
npm start
# 打开 http://127.0.0.1:8788
```

第一次打开是空项目。想先看成品长什么样：**设置 → 载入示例**，会载入《雾港手记》三章样本（会覆盖当前数据）。

> 端口被占用时：`PORT=8899 npm start` 换端口；前端开发模式下代理地址可用环境变量 `INKWELL_API` 覆盖。

## 桌面启动器

Windows 上不想每次敲命令，双击就行：

| 文件 | 作用 |
| --- | --- |
| `启动墨隐.cmd` | 检查依赖 → 构建（首次）→ 起服务 → 自动开浏览器。窗口关掉即停服务 |
| `停止墨隐.cmd` | 按端口杀掉后台服务 |
| `tools/install-shortcut.ps1` | 在桌面创建带图标的「墨隐 Inkwell」快捷方式 |

```powershell
# 在项目目录执行一次，桌面上就会出现图标
powershell -ExecutionPolicy Bypass -File tools\install-shortcut.ps1
```

快捷方式指向 `tools/launch.ps1`，逻辑都在那里：

- 服务已在跑 → 直接开浏览器，不重复启动
- 缺 `node_modules` → 自动 `npm install`
- 缺 `dist` → 自动 `npm run build`
- 启动后打印地址；关窗口即停

> 图标是 `assets/inkwell.ico`（`tools/make-icon.py` 用 Pillow 画的，改配色重跑一次即可）。

## 接入模型

打开右上角 **设置 → 模型接入**，三选一：

| 预设 | Base URL | 模型名 | 说明 |
| --- | --- | --- | --- |
| DeepSeek 官方 | `https://api.deepseek.com/v1` | `deepseek-chat` | 到 platform.deepseek.com 申请 Key |
| DeepSeek Harness 网关 | `http://127.0.0.1:55460/v1` | `deepseek-chat` | 本地 harness 暴露的 OpenAI 兼容端口，按你的实际端口改 |
| 自定义 | `http://127.0.0.1:11434/v1` | 任意 | Ollama / vLLM / one-api / LM Studio |

- **API Key 只存在浏览器 localStorage**，不写进仓库、不上传。
- 想给团队或服务器部署：把 Key 写进 `.env`（参考 `.env.example`），服务端会在前端没填时兜底。
- 点「测试连接」会拉一次 `/models`，拉不到就退回一次极小的对话，用来验证地址与 Key。

**机器挂着代理？** 服务启动时会自己找一遍代理：`HTTPS_PROXY` / `HTTP_PROXY` 环境变量 → Windows 系统代理（注册表里那项）→ macOS `scutil --proxy`。找到就接管所有出网请求，GitHub 拉 skill 和模型请求都走它；`127.0.0.1`、局域网地址、`NO_PROXY` 里的域名一律直连。设置 → 模型接入 底下会写一行「出网走本机代理 127.0.0.1:7890」，没有就是直连。

**没有 Key 也想试跑？** 仓库自带一个假模型：

```bash
node tools/mock-model.mjs          # 监听 127.0.0.1:8790/v1
```

然后在设置里把 Base URL 填 `http://127.0.0.1:8790/v1`、Key 随便填，就能看到完整的流式续写、记忆提取、衔接检查流程。

## 数据存在哪

| 路径 | 内容 |
| --- | --- |
| `data/project.json` | 书名、主旨、下章要领、记忆大纲、故事地图、小说 Skill、章节索引 |
| `data/chapters/<id>.json` | 单章草稿（正文 + 标题 + 时间） |
| `正文/NNN_章节名.md` | 点「保存到正文」后写出的成稿 |
| `导出/书名.docx`、`导出/书名.epub` | 从顶栏「导出」生成的 Word / 电子书 |

`data/`、`正文/`、`导出/` 都在 `.gitignore` 里 —— 稿子是你的，不该跟着代码走。想备份就单独给这几个目录建仓库。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl / ⌘ + Enter` | 让 AI 续写当前章节 |
| `Ctrl / ⌘ + S` | 保存到正文目录 |
| `Ctrl / ⌘ + Shift + F` | 全文检索 |
| `Ctrl / ⌘ + Enter`（词句助手内） | 求词 |
| `Esc` | 关闭弹窗 |

## 设计说明

- **默认浅色**：新装用户打开就是暖纸白底，深色要自己切。主题与字号、行距、字体这些**排版偏好存在浏览器 localStorage**，不进项目数据 —— 换书、换项目都不会被别人的设置覆盖。
- **色板**：暖纸 `#F4EFE4` / 赤陶 `#BF5F3C` / 墨青 `#2F6B62` / 赭金 `#A67C2E`，深色模式一套独立通道值。整套色值、圆角、字距、间距均为本项目自定，不复制任何既有产品的视觉资产。
- **排版**：正文按中文长文的阅读习惯处理 —— 首行缩进两字、两端对齐、行距 2.0、每段不超过一屏宽，追求「像在读书，不像在填表」。
- **动效**：只有三处 —— 弹窗淡入、AI 续写时的光标呼吸、卡片 hover。其余一律不动。
- **无障碍**：所有图标按钮都带 `title`，正文与表单在深色模式下对比度均 ≥ 4.5:1。

## 目录结构

```
inkwell-novel-studio/
├─ server/
│  ├─ index.ts        Express 入口、REST 路由、静态托管
│  ├─ ai.ts           OpenAI 兼容代理（SSE 转发、连通性测试）
│  ├─ store.ts        章节 / 项目文件读写、正文导出
│  ├─ skills.ts       GitHub skill 拉取、地址换算、frontmatter 解析
│  ├─ net.ts          系统代理识别，接管 fetch 出网（本机地址直连）
│  ├─ export.ts       DOCX / EPUB 生成、全文检索
│  ├─ system.ts       CPU / 内存 / NVIDIA GPU 实时读数
│  ├─ demo.ts         示例项目《雾港手记》
│  ├─ paths.ts        路径与目录常量
│  └─ types.ts        服务端类型
├─ src/
│  ├─ App.tsx         三栏布局与全局弹窗
│  ├─ components/
│  │  ├─ TopBar.tsx         品牌、书名、模型、系统读数、检索与导出
│  │  ├─ LeftRail.tsx       下章要领 / 记忆大纲 / 章节
│  │  ├─ CenterStage.tsx    工具条、纸面、底部操作
│  │  ├─ ProseEditor.tsx    contentEditable 正文编辑器（段落、流式追加、光标插入）
│  │  ├─ RightRail.tsx      故事地图 / 对话·贴 / 小说 Skill
│  │  ├─ Panel.tsx          可折叠卡片（标签式头部 + flex 挤压）
│  │  ├─ SkillPanels.tsx    贴（文风蒸馏）/ Skill 列表 / Skill 编辑器
│  │  ├─ SettingsModal.tsx  模型、排版、作品与文件
│  │  ├─ MemoryModals.tsx   提取 → 批改 → 植入；条目编辑
│  │  ├─ InsightModals.tsx  衔接检查 / 写作统计 / 全文检索
│  │  ├─ AtlasModal.tsx     地点 / 人物编辑
│  │  └─ ui.tsx             弹窗、仪表、开关、字段等原子组件
│  ├─ lib/
│  │  ├─ api.ts       接口封装、SSE 客户端、宽松 JSON 解析
│  │  ├─ prompts.ts   续写 / 提取 / 合并 / 词句 / 要领 / 润色 / 体检 / 蒸馏 / Skill 提示词
│  │  ├─ store.ts     zustand 状态与自动保存
│  │  ├─ stats.ts     日更快照
│  │  └─ types.ts     共享类型
│  └─ styles/index.css  设计令牌与正文排版
├─ tools/
│  ├─ launch.ps1           启动器主体（桌面快捷方式指向它）
│  ├─ stop.ps1             停止服务
│  ├─ install-shortcut.ps1 创建桌面快捷方式（IShellLinkW，中文路径安全）
│  ├─ make-icon.py         生成 assets/inkwell.ico
│  └─ mock-model.mjs       本地假模型，无 Key 也能跑通全流程
├─ assets/            应用图标
├─ docs/              README 截图
├─ 启动墨隐.cmd / 停止墨隐.cmd
└─ 正文/ 导出/        （运行时生成，已 gitignore）
```

## 推送到 GitHub

### 方式一：网页上传（不用命令行）

1. 打开 <https://github.com/new>，Repository name 填 `inkwell-novel-studio`，选 **Public**，**不要**勾 Add README / .gitignore / license，点 **Create repository**。
2. 在新仓库页点 **uploading an existing file**（或 Add file → Upload files）。
3. 把本地 `inkwell-upload/` 里的**所有内容**拖进上传框（这个目录已经剔除了 `node_modules`、`dist`、`data`、`正文`、`导出`，只剩 50 来个源文件）。
4. 等进度条走完，底部 Commit changes 填 `init: 墨隐 Inkwell`，点 **Commit changes**。
5. 想改简介：仓库页右上 **⚙ About** → Description 粘贴文案 → 再加 Topics：`novel` `writing` `ai` `deepseek` `react` `vite` `express` → Save changes。

以后改动：同样 Add file → Upload files，拖入改动过的文件即可覆盖（GitHub 会生成新 commit）。

> 拖拽时如果少了 `.gitignore`、`.gitattributes` 这类点文件，先在资源管理器里打开「显示隐藏的项目」再拖。

### 方式二：命令行

```bash
cd ai-novel-studio
git init
git add .
git commit -m "feat: 墨隐 Inkwell v1.0 — AI 小说共写工作台"
git branch -M main
git remote add origin https://github.com/<your-name>/inkwell-novel-studio.git
git push -u origin main
```

SSH：`git remote add origin git@github.com:<your-name>/inkwell-novel-studio.git`

推送前自查：

- `git status` 里不该出现 `data/`、`正文/`、`导出/`、`.env`（`.gitignore` 已拦）。
- `npm run build` 能过，`dist/` 不进仓库。
- 两个 `.cmd` 是纯 ASCII 外壳，中文都在 `.ps1` 里（UTF-8 BOM），换机器不会乱码。

## 路线图

- [x] 衔接检查（人物 / 地点 / 时间 / 设定 / 逻辑）
- [x] 导出 `.docx` / `.epub`
- [x] 写作统计（各章字数、日更曲线）
- [x] 全文检索、章节上下移动
- [x] Windows 桌面启动器与图标
- [x] 小说 Skill：贴文蒸馏 / GitHub 导入 / 逐条开关
- [x] 卡片标签折叠，收起后空间让给同栏其它面板
- [x] 自动识别系统代理，GitHub 导入与模型请求都能出网
- [ ] 多项目切换（一个工作台放多本书）
- [ ] 拖拽排序、卷 / 分卷
- [ ] 记忆大纲按关键词做本地向量检索，长书不爆上下文
- [ ] 续写后自动跑一次体检，把问题标在正文旁边

## License

MIT © Inkwell contributors
