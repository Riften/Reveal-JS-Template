const STORAGE_VERSION = 1;
const DEFAULT_STORAGE_KEY = "reveal-ink:v1";
const DEFAULT_COLORS = ["#c9514b", "#4472c4", "#111111"];
const MIN_POINT_DISTANCE = 0.0006;

function isEnabled(config) {
  if (typeof config === "object" && config !== null) return config.enabled !== false;
  return config === true;
}

function createElement(tagName, className, attributes = {}) {
  const element = document.createElement(tagName);
  element.className = className;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function normalizePoint(point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return {
    x: clamp(point.x, 0, 1),
    y: clamp(point.y, 0, 1),
  };
}

function normalizeAction(action) {
  if (action?.tool === "clear") return { tool: "clear" };
  if (action?.tool !== "pen" && action?.tool !== "eraser") return null;

  const points = Array.isArray(action.points)
    ? action.points.map(normalizePoint).filter(Boolean)
    : [];
  if (points.length === 0) return null;

  const width = Number(action.width);
  return {
    tool: action.tool,
    color: typeof action.color === "string" ? action.color : DEFAULT_COLORS[0],
    width: Number.isFinite(width) && width > 0 ? width : 5,
    points,
  };
}

function readDrawings(storageKey) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey));
    if (stored?.version !== STORAGE_VERSION || typeof stored.slides !== "object") {
      return new Map();
    }

    const drawings = new Map();
    for (const [slideKey, actions] of Object.entries(stored.slides)) {
      if (!Array.isArray(actions)) continue;
      const normalized = actions.map(normalizeAction).filter(Boolean);
      if (normalized.length > 0) drawings.set(slideKey, normalized);
    }
    return drawings;
  } catch (error) {
    console.warn("Unable to read cached ink drawings:", error);
    return new Map();
  }
}

function hasVisibleInk(actions) {
  let lastClear = -1;
  for (let index = actions.length - 1; index >= 0; index -= 1) {
    if (actions[index].tool !== "clear") continue;
    lastClear = index;
    break;
  }
  return actions.slice(lastClear + 1).some((action) => action.tool !== "clear");
}

class InkController {
  constructor(deck, config) {
    this.deck = deck;
    this.config = {
      storageKey: typeof config.storageKey === "string" && config.storageKey
        ? config.storageKey
        : DEFAULT_STORAGE_KEY,
      penWidth: Number.isFinite(config.penWidth) && config.penWidth > 0 ? config.penWidth : 5,
      eraserWidth: Number.isFinite(config.eraserWidth) && config.eraserWidth > 0
        ? config.eraserWidth
        : 32,
    };
    this.active = false;
    this.tool = "pen";
    this.color = DEFAULT_COLORS[0];
    this.canvases = new Map();
    this.drawings = readDrawings(this.config.storageKey);
    this.handleSlideChanged = this.handleSlideChanged.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handleDocumentKeydown = this.handleDocumentKeydown.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerEnd = this.handlePointerEnd.bind(this);
  }

  init() {
    this.deck.addKeyBinding(
      { keyCode: 80, key: "P", description: "Toggle ink drawing" },
      (event) => {
        if (!event?.repeat) this.toggle();
      },
    );
    this.deck.on("ready", () => this.mount());
  }

  mount() {
    this.revealElement = this.deck.getRevealElement();
    this.createToolbar();
    this.ensureCanvas(this.deck.getCurrentSlide());
    this.deck.on("slidechanged", this.handleSlideChanged);
    this.deck.on("resize", this.handleResize);
    document.addEventListener("keydown", this.handleDocumentKeydown, true);
    this.updateControls();
  }

  createToolbar() {
    this.toolbar = createElement("div", "ink-toolbar", {
      role: "toolbar",
      "aria-label": "Ink tools",
      hidden: "",
    });

    const toolGroup = createElement("div", "ink-tool-group", {
      role: "group",
      "aria-label": "Drawing tools",
    });
    this.penButton = this.createToolButton("pen", "Pen", "ink-icon-pen");
    this.eraserButton = this.createToolButton("eraser", "Eraser", "ink-icon-eraser");
    toolGroup.append(this.penButton, this.eraserButton);

    const colorGroup = createElement("div", "ink-color-group", {
      role: "group",
      "aria-label": "Pen colors",
    });
    this.colorButtons = DEFAULT_COLORS.map((color, index) => {
      const names = ["Red", "Blue", "Black"];
      const button = createElement("button", "ink-color-button", {
        type: "button",
        title: `${names[index]} pen`,
        "aria-label": `${names[index]} pen`,
        "aria-pressed": "false",
      });
      const swatch = createElement("span", "ink-color-swatch", { "aria-hidden": "true" });
      swatch.style.backgroundColor = color;
      button.append(swatch);
      button.addEventListener("click", () => {
        this.color = color;
        this.setTool("pen");
      });
      colorGroup.append(button);
      return { button, color };
    });

    this.undoButton = this.createCommandButton("Undo", "ink-icon-undo", () => this.undo());
    this.clearButton = this.createCommandButton("Clear slide", "ink-icon-clear", () => this.clear());
    this.closeButton = this.createCommandButton("Close ink mode (P)", "ink-icon-close", () => {
      this.setActive(false);
    });

    this.status = createElement("span", "ink-status", {
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "true",
    });
    this.toolbar.append(
      toolGroup,
      colorGroup,
      createElement("span", "ink-toolbar-divider", { "aria-hidden": "true" }),
      this.undoButton,
      this.clearButton,
      createElement("span", "ink-toolbar-divider", { "aria-hidden": "true" }),
      this.closeButton,
      this.status,
    );
    this.toolbar.addEventListener("pointerdown", (event) => event.stopPropagation());
    this.toolbar.addEventListener("click", (event) => event.stopPropagation());
    this.toolbar.addEventListener("keydown", (event) => {
      if (["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "End", "Home", " "].includes(event.key)) {
        event.stopPropagation();
      }
    });
    this.revealElement.append(this.toolbar);
  }

  createToolButton(tool, label, iconClass) {
    const button = createElement("button", "ink-tool-button", {
      type: "button",
      title: label,
      "aria-label": label,
      "aria-pressed": "false",
    });
    button.append(
      createElement("span", `ink-control-icon ${iconClass}`, { "aria-hidden": "true" }),
      Object.assign(createElement("span", "ink-control-label"), { textContent: label }),
    );
    button.addEventListener("click", () => this.setTool(tool));
    return button;
  }

  createCommandButton(label, iconClass, action) {
    const button = createElement("button", "ink-command-button", {
      type: "button",
      title: label,
      "aria-label": label,
    });
    button.append(createElement("span", `ink-command-icon ${iconClass}`, {
      "aria-hidden": "true",
    }));
    button.addEventListener("click", action);
    return button;
  }

  getSlideKey(slide) {
    if (!slide) return null;
    if (slide.dataset.sourceFilename) return slide.dataset.sourceFilename;
    const { h = 0, v = 0 } = this.deck.getIndices(slide);
    return `${h}/${v}`;
  }

  getActions(slide, create = false) {
    const slideKey = this.getSlideKey(slide);
    if (!slideKey) return [];
    if (create && !this.drawings.has(slideKey)) this.drawings.set(slideKey, []);
    return this.drawings.get(slideKey) ?? [];
  }

  ensureCanvas(slide) {
    if (!slide) return null;
    if (this.canvases.has(slide)) return this.canvases.get(slide);

    const canvas = createElement("canvas", "ink-canvas", {
      "aria-hidden": "true",
      "data-ink-layer": "",
      "data-ink-tool": this.tool,
    });
    canvas.addEventListener("pointerdown", this.handlePointerDown);
    canvas.addEventListener("pointermove", this.handlePointerMove);
    canvas.addEventListener("pointerup", this.handlePointerEnd);
    canvas.addEventListener("pointercancel", this.handlePointerEnd);
    canvas.addEventListener("click", (event) => event.stopPropagation());
    slide.append(canvas);
    this.canvases.set(slide, canvas);
    this.resizeCanvas(canvas);
    this.renderSlide(slide);
    return canvas;
  }

  resizeCanvas(canvas) {
    const { width, height } = this.deck.getComputedSlideSize();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const bitmapWidth = Math.round(width * pixelRatio);
    const bitmapHeight = Math.round(height * pixelRatio);
    if (canvas.width === bitmapWidth && canvas.height === bitmapHeight) return;
    canvas.width = bitmapWidth;
    canvas.height = bitmapHeight;
    canvas.dataset.logicalWidth = String(width);
    canvas.dataset.logicalHeight = String(height);
    canvas.getContext("2d").setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  renderSlide(slide) {
    const canvas = this.canvases.get(slide);
    if (!canvas) return;
    const context = canvas.getContext("2d");
    const width = Number(canvas.dataset.logicalWidth);
    const height = Number(canvas.dataset.logicalHeight);
    context.clearRect(0, 0, width, height);

    for (const action of this.getActions(slide)) {
      if (action.tool === "clear") context.clearRect(0, 0, width, height);
      else this.drawStroke(context, action, width, height);
    }
  }

  drawStroke(context, stroke, width, height) {
    const points = stroke.points;
    if (points.length === 0) return;

    context.save();
    context.globalCompositeOperation = stroke.tool === "eraser"
      ? "destination-out"
      : "source-over";
    context.strokeStyle = stroke.color;
    context.fillStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();

    if (points.length === 1) {
      context.arc(points[0].x * width, points[0].y * height, stroke.width / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(points[0].x * width, points[0].y * height);
      for (const point of points.slice(1)) context.lineTo(point.x * width, point.y * height);
      context.stroke();
    }
    context.restore();
  }

  pointFromEvent(event, canvas) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: Math.round(clamp((event.clientX - bounds.left) / bounds.width, 0, 1) * 10000) / 10000,
      y: Math.round(clamp((event.clientY - bounds.top) / bounds.height, 0, 1) * 10000) / 10000,
    };
  }

  appendPoint(event) {
    const point = this.pointFromEvent(event, this.activeCanvas);
    const previous = this.activeStroke.points.at(-1);
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < MIN_POINT_DISTANCE) {
      return;
    }
    this.activeStroke.points.push(point);

    const context = this.activeCanvas.getContext("2d");
    const width = Number(this.activeCanvas.dataset.logicalWidth);
    const height = Number(this.activeCanvas.dataset.logicalHeight);
    this.drawStroke(context, { ...this.activeStroke, points: [previous, point].filter(Boolean) }, width, height);
  }

  handlePointerDown(event) {
    if (!this.active || this.activePointerId !== undefined) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    this.activePointerId = event.pointerId;
    this.activeCanvas = event.currentTarget;
    this.activeCanvas.setPointerCapture(event.pointerId);
    this.activeStroke = {
      tool: this.tool,
      color: this.color,
      width: this.tool === "eraser" ? this.config.eraserWidth : this.config.penWidth,
      points: [],
    };
    this.appendPoint(event);
  }

  handlePointerMove(event) {
    if (event.pointerId !== this.activePointerId || !this.activeStroke) return;
    event.preventDefault();
    event.stopPropagation();
    const samples = event.getCoalescedEvents?.() ?? [event];
    for (const sample of samples) this.appendPoint(sample);
  }

  handlePointerEnd(event) {
    if (event.pointerId !== this.activePointerId || !this.activeStroke) return;
    event.preventDefault();
    event.stopPropagation();
    this.appendPoint(event);

    const slide = this.activeCanvas.closest("section");
    if (this.activeStroke.points.length > 0) {
      this.getActions(slide, true).push(this.activeStroke);
      this.save();
    }
    if (this.activeCanvas.hasPointerCapture(event.pointerId)) {
      this.activeCanvas.releasePointerCapture(event.pointerId);
    }
    this.activePointerId = undefined;
    this.activeCanvas = null;
    this.activeStroke = null;
    this.renderSlide(slide);
    this.updateControls();
  }

  finishActiveStroke() {
    if (!this.activeStroke || !this.activeCanvas) return;
    const pointerId = this.activePointerId;
    const slide = this.activeCanvas.closest("section");
    if (this.activeStroke.points.length > 0) {
      this.getActions(slide, true).push(this.activeStroke);
      this.save();
    }
    if (pointerId !== undefined && this.activeCanvas.hasPointerCapture(pointerId)) {
      this.activeCanvas.releasePointerCapture(pointerId);
    }
    this.activePointerId = undefined;
    this.activeCanvas = null;
    this.activeStroke = null;
    this.renderSlide(slide);
  }

  save() {
    try {
      const slides = Object.fromEntries(
        [...this.drawings].filter(([, actions]) => actions.length > 0),
      );
      window.localStorage.setItem(
        this.config.storageKey,
        JSON.stringify({ version: STORAGE_VERSION, slides }),
      );
      this.status.textContent = "";
    } catch (error) {
      this.status.textContent = "Unable to save ink";
      console.warn("Unable to cache ink drawings:", error);
    }
  }

  setTool(tool) {
    if (tool !== "pen" && tool !== "eraser") return;
    this.tool = tool;
    for (const canvas of this.canvases.values()) canvas.dataset.inkTool = tool;
    this.updateControls();
  }

  setActive(active) {
    if (!this.toolbar || this.active === active) return;
    this.finishActiveStroke();
    this.active = active;
    this.toolbar.hidden = !active;
    this.revealElement.classList.toggle("ink-active", active);
    if (active) this.ensureCanvas(this.deck.getCurrentSlide());
    this.updateControls();
  }

  toggle() {
    this.setActive(!this.active);
  }

  undo() {
    this.finishActiveStroke();
    const slide = this.deck.getCurrentSlide();
    const actions = this.getActions(slide);
    if (actions.length === 0) return;
    actions.pop();
    if (actions.length === 0) this.drawings.delete(this.getSlideKey(slide));
    this.save();
    this.renderSlide(slide);
    this.updateControls();
  }

  clear() {
    this.finishActiveStroke();
    const slide = this.deck.getCurrentSlide();
    const actions = this.getActions(slide, true);
    if (!hasVisibleInk(actions)) return;
    actions.push({ tool: "clear" });
    this.save();
    this.renderSlide(slide);
    this.updateControls();
  }

  updateControls() {
    if (!this.toolbar) return;
    this.penButton.setAttribute("aria-pressed", String(this.tool === "pen"));
    this.eraserButton.setAttribute("aria-pressed", String(this.tool === "eraser"));
    for (const { button, color } of this.colorButtons) {
      button.setAttribute("aria-pressed", String(this.tool === "pen" && this.color === color));
    }

    const actions = this.getActions(this.deck.getCurrentSlide());
    this.undoButton.disabled = actions.length === 0;
    this.clearButton.disabled = !hasVisibleInk(actions);
  }

  handleSlideChanged() {
    this.finishActiveStroke();
    this.ensureCanvas(this.deck.getCurrentSlide());
    this.updateControls();
  }

  handleResize() {
    for (const [slide, canvas] of this.canvases) {
      this.resizeCanvas(canvas);
      this.renderSlide(slide);
    }
  }

  handleDocumentKeydown(event) {
    if (
      !this.active
      || event.shiftKey
      || event.key.toLowerCase() !== "z"
      || !(event.ctrlKey || event.metaKey)
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.undo();
  }

  destroy() {
    this.finishActiveStroke();
    this.deck.removeKeyBinding(80);
    this.deck.off("slidechanged", this.handleSlideChanged);
    this.deck.off("resize", this.handleResize);
    document.removeEventListener("keydown", this.handleDocumentKeydown, true);
    this.revealElement?.classList.remove("ink-active");
    this.toolbar?.remove();
    for (const canvas of this.canvases.values()) canvas.remove();
    this.canvases.clear();
  }
}

export default function Ink() {
  let controller = null;
  return {
    id: "ink",
    init(deck) {
      const config = deck.getConfig().ink;
      if (!isEnabled(config)) return;
      controller = new InkController(deck, config);
      controller.init();
    },
    toggle() {
      controller?.toggle();
    },
    undo() {
      controller?.undo();
    },
    clear() {
      controller?.clear();
    },
    destroy() {
      controller?.destroy();
      controller = null;
    },
  };
}
