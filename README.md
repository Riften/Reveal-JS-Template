# Reveal.js Research Slides Workspace

基于 Reveal.js 的幻灯片制作 Work Space。

你可以将本项目直接作为初始的模板，用来制作新的幻灯片。

## Quick start

Requirements: Node.js, npm, Python 3.10+.

初次获取该项目后需要通过以下指令安装 Node.js 依赖。

```bash
npm install
```

如果要预览幻灯片

```bash
npm start
```

然后在浏览器打开终端显示的地址即可预览幻灯片。预览服务器默认使用 <http://localhost:8000> 并只监听本机地址；如果端口已被占用，Vite 会自动选择下一个可用端口。修改页面或样式后，Vite 会自动刷新浏览器。

如果要暴露到外部网络

```bash
npm start -- --host 0.0.0.0 --port 8000
```

## 快捷键

| Action | Control |
| --- | --- |
| Navigate | Arrow keys, space, or on-screen arrows |
| Slide thumbnails | Left-edge button or `Esc` |
| Speaker view | `M` |
| Search | `Ctrl/Cmd+Shift+F` |
| Zoom | `Ctrl` + click |
| Fullscreen | `F` or the browser fullscreen command |
| 3D movement | `W/A/S/D` and `Q/E` on the viewer slide |

示例页面演示了标题、目录与分节高亮、fragment、speaker notes、BibTeX citation、tooltip、本地 KaTeX 公式、可交互 Three.js 场景和自定义分支导航。具体入口和接入方式见 [ARCHITECTURE.md](ARCHITECTURE.md)。

## 开发说明

项目结构、独立分页方式、模板约定、交互模块接入和常用编辑流程见 [ARCHITECTURE.md](ARCHITECTURE.md)。
