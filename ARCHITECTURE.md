# 开发说明

## 技术架构

本项目使用 Vite 管理前端模块和静态资源，使用 reveal.js 提供幻灯片导航、fragment、演讲者备注、搜索和 PDF 导出。项目另有本地 Reveal 插件提供缩略图、源文件名和墨迹绘制。所有幻灯片页面拆分在 `slides/`，由 `js/main.js` 在初始化 reveal.js 前按三位数字文件名排序并装入页面。

```text
.
├── index.html                 # 只包含 reveal.js 页面外壳
├── slides/                    # 每个 HTML 文件对应一页幻灯片
├── doc/                       # 可选的同名页面制作说明
├── css/
│   ├── custom.css             # 唯一样式入口，只维护有序 @import
│   ├── foundation/            # 设计变量、基础样式、Reveal 覆盖
│   ├── layouts/               # 可复用的页面级布局
│   └── components/            # 引用、tooltip、侧栏等组件
├── js/
│   ├── main.js                # 页面加载、Reveal 配置和模块装配
│   ├── shared-content.js      # 跨页面共享的结构化内容
│   ├── content-fillers.js     # 共享内容填充器和注册入口
│   ├── branch-navigation.js   # 通用分支式页面导航
│   ├── camera-keyboard-controls.js # Three.js WASD/QE 相机平移
│   ├── three-viewer.js        # 通用 Three.js 示例
│   ├── local-math.js          # 本地 KaTeX 数学公式渲染
│   ├── citations.js           # BibTeX 引用和悬浮信息
│   ├── definition-tooltips.js # 通用术语 tooltip
│   ├── ink.js                 # 按页墨迹绘制与 localStorage 缓存
│   ├── thumbnail-sidebar.js   # 缩略图侧栏 Reveal 插件
│   └── source-filename.js     # 当前页源文件名标签
├── resource/
│   └── references.bib         # BibTeX 数据库；也可存放运行时静态资产
├── scripts/
│   └── manage_slides.py       # 幻灯片增删、移动和编号工具
├── vite.config.js
├── package.json
├── README.md
└── AGENTS.md
```

`import.meta.glob("../slides/*.html", { eager: true, query: "?raw" })` 将页面作为字符串导入。加载器要求每个文件必须且只能包含一个顶层 `<section>`，填充共享内容并写入 `data-source-filename` 后才初始化 Reveal。需要保持稳定 URL、由运行时读取的文件放在 `resource/`；Vite 将该目录作为 `publicDir` 复制到构建根目录。

## 安装和运行

```bash
npm install
npm start
```

默认预览地址为 <http://localhost:8000>，只监听 `127.0.0.1`。如果端口已被占用，Vite 会自动选择下一个可用端口，应以终端显示的地址为准。生产构建和构建结果预览：

```bash
npm run build
npm run preview
```

构建结果写入 `dist/`。制作过程中如需临时预览，应根据 `AGENTS.md` 使用 8001–8010 端口，并在检查完成后关闭服务，例如：

```bash
npm start -- --port 8001 --strictPort
```

## 管理页面顺序

页面统一使用 `PPP-name.html` 格式。第一位可用于区分 part，后两位表示 part 内位置。可选制作说明必须使用相同编号和名称：

```text
slides/203-result.html
doc/203-result.md
```

页面物理顺序、页码、搜索顺序和 PDF 顺序均由文件名决定。使用 `scripts/manage_slides.py` 管理编号，实际操作前先用 `--dry-run` 检查计划。

### 添加页面

在 `101` 后增加页面，并同时创建制作说明：

```bash
python scripts/manage_slides.py \
  --mode add \
  --pos 101 \
  --name new-slide \
  --with-doc \
  --dry-run
```

确认后移除 `--dry-run`。同一 part 中后续页面会顺延。使用 `--new-part` 会在当前位置所属 part 后新建 part，并把更后的 part 整体加一。新文件为空，需要补充唯一的顶层 `<section>`。

### 删除页面

```bash
python scripts/manage_slides.py --mode delete --pos 202 --dry-run
```

删除操作同时删除可能存在的同名制作说明，并收拢当前 part 的后续编号。

### 移动页面

将 `103` 移到 `201` 后：

```bash
python scripts/manage_slides.py --mode move --pos 103 --to 201 --dry-run
```

工具会同步移动同名制作说明，并在临时文件中分阶段改名，避免文件互换时覆盖。所有模式都会检查三位编号、重复位置、孤立的编号 Markdown、目标冲突和编号溢出。

### 自定义页面跳转顺序

需要在主讲路径旁保留可选详情时，使用稳定标记而不是页码：

```html
<section data-branch-route="analysis">
  <button data-branch-detail-link="assumptions">Open detail</button>
</section>

<section
  data-branch-detail="assumptions"
  data-branch-parent="analysis"
></section>

<section data-branch-continuation="analysis"></section>
```

`js/branch-navigation.js` 在初始化时按 route ID 建图并验证配置：

- 主页面普通向前导航跳过相邻详情，直接进入 continuation；
- 点击带 `data-branch-detail-link` 的按钮进入对应详情；
- 从详情普通向前或向后导航都返回主页面；
- 从 continuation 普通向后导航也返回主页面；
- 非相邻的 URL 哈希和搜索跳转不被重写；缩略图侧栏的直接跳转始终放行。

另一组分支应使用新的 route ID。模块只重写当前分支内的相邻导航，不改变其他页面的 Reveal 行为。

## 编写页面

每个 `slides/*.html` 必须且只能包含一个顶层 `<section>`：

```html
<section class="layout-section">
  <header class="content-header">
    <p>Experiment Design</p>
  </header>
  <div class="content-rule" aria-hidden="true"></div>

  <div class="section-copy">
    <h2>One claim per slide</h2>
    <p>Keep supporting detail in the speaker notes.</p>
  </div>

  <aside class="notes">Explain the decision behind the experiment.</aside>
</section>
```

面向观众的文字使用英文。项目以 `1280 × 720` 为基准画布；正文、图表标签和流程节点建议不小于 `16px`。内容过多时优先删减、拆页或调整图示，不继续压缩字号。

通过字符串插入的 HTML 不会执行其中的内联 `<script>`。页面专用逻辑应写入独立 ES module，由 `js/main.js` 静态导入或在目标页面首次可见时动态导入。

## 填充跨页面共享内容

重复内容集中定义在 `js/shared-content.js`，渲染函数注册在 `js/content-fillers.js`。基础目录页只需要：

```html
<section class="layout-agenda" data-fill="agenda"></section>
```

分节目录使用稳定 item ID 指定高亮项：

```html
<section
  class="layout-agenda"
  data-fill="agenda"
  data-active-item="evidence"
></section>
```

`slides/106-agenda-highlight.html` 展示了高亮效果：初始显示完整目录，第一次向前导航时其他条目变淡、当前条目出现描边和阴影，再次向前才离开页面。当前项由 `custom fragment` 实现，因此缩略图会展示最终状态，PDF 也能正常输出。填充器保留页面已有的 `<aside class="notes">`。

新增共享内容类型：

1. 在 `shared-content.js` 增加结构化数据；
2. 在 `content-fillers.js` 实现 DOM 填充函数；
3. 使用 `registerContentFiller(name, filler)` 注册；
4. 在页面或子元素添加同名 `data-fill`。

缺少数据、填充器或不存在的 `data-active-item` 会在页面加载时抛出错误。

## 数学公式

`js/local-math.js` 使用 npm 中的 KaTeX 和 auto-render，在构建时打包 JavaScript、CSS 和字体，不需要运行时访问 CDN。`slides/105-math.html` 同时展示行内公式、展示公式和 fragment：

```html
<p>The posterior \(p(\theta \mid \mathcal{D})\) carries uncertainty.</p>
<div>
  \[
    p(y \mid x) = \int p(y \mid x, \theta)p(\theta)d\theta
  \]
</div>
```

也支持 `$...$` 和 `$$...$$`。`pre`、`code`、`script` 等元素默认跳过，避免代码示例被误渲染。可在 `js/main.js` 的 `localMath` 配置中覆盖 auto-render 选项。

## 引用论文

引用集中维护在 `resource/references.bib`。页面通过 `data-cite` 使用一个或多个 BibTeX key：

```html
<cite data-cite="hakim2011reveal"></cite>
<cite data-cite="hakim2011reveal,cabello2010three"></cite>
<cite data-cite="cabello2010three" data-cite-label="Three.js"></cite>
```

`js/citations.js` 按引用首次出现的页面顺序生成编号。鼠标悬浮或键盘聚焦时显示作者、标题、venue、年份及 DOI/URL。未知 key、无法加载的数据库或解析错误会直接终止初始化，避免无声展示错误引用。示例见 `slides/103-evidence.html`。

## 添加悬浮定义

简短术语说明使用纯文本 `data-tooltip`：

```html
<span data-tooltip="Values on this page are illustrative.">example score</span>
```

`js/definition-tooltips.js` 自动加入键盘焦点、悬浮层定位和 `Esc` 关闭。Tooltip 只用于解释页面上已有术语，不能承载主要论点。论文元数据应继续使用引用组件。

## 模板设计与样式

模板采用 16:9 白色画布、Office 蓝主色、浅蓝辅助背景和少量灰色信息。全局色彩与正文标题栏高度位于 `css/foundation/tokens.css`。HTML 中不要手写页码；页码由 Reveal 统一生成。

| 布局类 | 用途 |
| --- | --- |
| `layout-title` | 标题页 |
| `layout-agenda` | 目录与分节目录 |
| `layout-section` | 章节页和正文基础 |
| `content-body` 组合布局 | 图示、数据、公式 |
| `layout-viewer` | 全幅交互 3D 页面 |
| `layout-branch*` | 分支导航页面 |
| `layout-closing` | 结束页 |

`css/custom.css` 是唯一项目样式入口，只维护 `@import`。新增规则按职责放置：

- `foundation/`：设计变量、全局排版、Reveal 控件和打印覆盖；
- `layouts/`：多页复用的页面布局；
- `components/`：可跨布局使用的组件；
- 如一组连续页面需要独立主题，可新建 `topics/`，并用页面根类限定作用域。

避免在单页 HTML 中堆积行内定位规则。固定格式的图表、工具栏和网格应明确设置尺寸或 grid tracks，防止 fragment、加载状态或标签导致布局跳动。

## 添加交互页面

复杂交互应把语义结构和实现逻辑分开：

```html
<section class="layout-section" data-demo-slide>
  <div data-demo-viewport></div>
</section>
```

模块只查询自己的稳定 `data-*` 标记，并在 `ready`、`slidechanged` 或目标页首次可见时初始化。持续动画需要在离页和 `document.hidden` 时暂停；弹层或自定义键盘操作需要处理焦点、`Esc` 和 Reveal 快捷键冲突。需要 Vite 生成哈希名称的资产通过 `import` 引入，需要稳定路径的运行时资产放在 `resource/`。

### 通用 3D Viewer

`js/three-viewer.js` 提供不依赖外部资产的通用 Three.js Viewer，包含几何体、点云、灯光、阴影、OrbitControls、ResizeObserver、加载/错误状态及按页面可见性渲染。模块在首次进入目标页面时动态加载，使其他页面不承担 Three.js 首屏体积。

交互方式：

- 鼠标拖动旋转，滚轮缩放，右键拖动平移；
- `W/S` 沿当前视线的水平投影前后移动；
- `A/D` 左右移动；
- `Q/E` 沿世界 Y 轴下降/上升；
- `Reset view` 恢复初始相机，`Point cloud` 切换点云可见性。

`CameraKeyboardControls` 同时移动 camera 和 OrbitControls target，以保持观察方向。它只在查看器可见时于 capture 阶段拦截 `WASDQE`，因此 `A` 不会触发 Reveal 自动播放，其他移动键也不会泄漏到幻灯片快捷键。离开查看器后控制器不再拦截按键；`S` 在整套幻灯片中保持保留状态，演讲者视图统一使用 `M`。

替换为真实资产时，可将 GLTF、PLY、图片或 HDR 放在 `resource/`，或直接通过 ES module import。保留 resize、错误状态、资源释放和按可见性暂停逻辑。

## 缩略图侧栏

`js/thumbnail-sidebar.js` 从 Reveal 初始化后的 DOM 生成竖向缩略图列表，支持滚轮、点击、键盘焦点和自动滚动到当前页。缩略图副本移除 ID 和交互属性、展开所有 fragment、禁用媒体播放，避免复制真实组件状态。

```js
thumbnailSidebar: { enabled: true }
```

启用时，左侧按钮和 `Esc` 打开/关闭侧栏，并关闭 Reveal 原生 overview；设为 `false` 后插件不创建 UI，也不改变原生 overview。

## 源文件名标签

`js/source-filename.js` 在当前页右上角显示对应 `slides/*.html` 文件名，切页时移动同一个标签，不进入缩略图副本，打印时自动隐藏：

```js
sourceFilename: { enabled: true }
```

发布前如不需要定位提示，可设为 `false`。

## 墨迹绘制

Reveal.js 6.0.1 核心及其官方插件没有内置墨迹绘制。本项目使用 `js/ink.js` 实现与现有键盘和页面生命周期一致的轻量 Reveal 插件。

按 `P` 开启或关闭墨迹模式；开启后底部工具栏提供画笔、橡皮擦、红蓝黑三色、回退和清屏。墨迹按 `data-source-filename` 隔离到每页，坐标归一化后写入浏览器 `localStorage`，刷新、缩放或切页后仍可恢复，不产生网络请求。清屏也是一项可回退操作，墨迹模式下还可用 `Ctrl/Cmd + Z` 回退。

```js
ink: { enabled: true, storageKey: "reveal-template:ink:v1" }
```

可通过同一配置设置 `penWidth` 和 `eraserWidth`。`P` 原本是 Reveal 的上一页快捷键；启用插件后由墨迹功能占用，仍可使用左方向键或 `Page Up` 返回上一页。墨迹画布和工具栏不会进入 PDF 输出。需要禁用时将 `enabled` 设为 `false`。

## reveal.js 功能

`js/main.js` 当前启用以下能力：

| 功能 | 使用方式 | 实现 |
| --- | --- | --- |
| 页面导航与 fragment | 方向键、空格、屏幕箭头 | Reveal 内置 |
| URL 哈希与历史 | 地址栏 `#/N` | Reveal 配置 |
| 自定义分支导航 | 稳定 `data-branch-*` 标记 | `js/branch-navigation.js` |
| 数学公式 | `\(...\)`、`\[...\]` | `js/local-math.js` |
| 演讲者视图 | `M` | `aside.notes` 与 Notes 插件 |
| 墨迹绘制 | `P`，工具栏；`Ctrl/Cmd + Z` 回退 | `js/ink.js` |
| 全文搜索 | `Ctrl/Cmd + Shift + F` | Search 插件 |
| 局部缩放 | `Ctrl + click`，`Esc` 退出 | Zoom 插件 |
| 全屏 | `F` 或浏览器全屏 | Reveal 内置 |
| 缩略图跳转 | 左侧按钮或 `Esc` | ThumbnailSidebar |
| 引用与 tooltip | 悬浮或键盘聚焦 | `js/citations.js` 与 `js/definition-tooltips.js` |
| 进度和页码 | 页面底部 | Reveal 配置 |

当前没有加载语法高亮插件。需要代码高亮时，从 `reveal.js/plugin/highlight` 导入插件和所需主题 CSS，再加入 `plugins`；普通 `<pre><code>` 仍可直接显示代码。

## 导出 PDF

启动开发服务器后打开：

```text
http://localhost:8000/?print-pdf
```

在浏览器打印对话框中选择横向布局、关闭页边距和页眉页脚、启用背景图形，再保存为 PDF。`pdfSeparateFragments: false` 会在同一 PDF 页面展示 fragment 最终状态；打印样式会隐藏交互控件、侧栏入口、源文件名标签和墨迹。
