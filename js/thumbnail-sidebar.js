const NAVIGATION_ORIGIN = "thumbnail-sidebar";
const NAVIGATION_KEYS = new Set([
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "End",
  "Home",
  "PageDown",
  "PageUp",
  " ",
]);

function isEnabled(config) {
  if (typeof config === "object" && config !== null) return config.enabled !== false;
  return config === true;
}

function getSlideTitle(slide, index) {
  const heading = slide.querySelector("h1, h2, .content-header p, .overline");
  const title = heading?.textContent.replace(/\s+/g, " ").trim();
  return title || `Slide ${index + 1}`;
}

function preparePreviewSlide(slide) {
  const preview = slide.cloneNode(true);
  preview.classList.remove("past", "present", "future");
  preview.classList.add("thumbnail-sidebar-slide");
  preview.removeAttribute("aria-hidden");
  preview.removeAttribute("hidden");
  preview.removeAttribute("style");
  for (const element of [preview, ...preview.querySelectorAll("*")]) {
    element.removeAttribute("id");
    element.removeAttribute("tabindex");
    element.removeAttribute("autofocus");
  }
  for (const fragment of preview.querySelectorAll(".fragment")) {
    fragment.classList.add("visible");
    fragment.classList.remove("current-fragment");
  }
  for (const media of preview.querySelectorAll("audio, video")) {
    media.removeAttribute("autoplay");
    media.removeAttribute("controls");
    media.pause?.();
  }
  preview.inert = true;
  preview.setAttribute("aria-hidden", "true");
  return preview;
}

function createElement(tagName, className, attributes = {}) {
  const element = document.createElement(tagName);
  element.className = className;
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

class ThumbnailSidebarController {
  constructor(deck) {
    this.deck = deck;
    this.isOpen = false;
    this.items = new Map();
    this.previewFrames = [];
    this.previousFocus = null;
    this.handleDocumentKeydown = this.handleDocumentKeydown.bind(this);
    this.syncActiveItem = this.syncActiveItem.bind(this);
    this.updatePreviewScales = this.updatePreviewScales.bind(this);
  }

  init() {
    this.deck.configure({ overview: false });
    this.deck.addKeyBinding(
      { keyCode: 27, key: "ESC", description: "Toggle slide thumbnails" },
      () => this.toggle(),
    );
    this.deck.on("ready", () => this.mount());
  }

  mount() {
    const revealElement = this.deck.getRevealElement();
    const slideSize = this.deck.getComputedSlideSize();
    this.trigger = createElement("button", "thumbnail-sidebar-trigger", {
      type: "button",
      title: "Browse slides",
      "aria-label": "Browse slides",
      "aria-controls": "thumbnail-sidebar",
      "aria-expanded": "false",
    });
    this.trigger.append(createElement("span", "thumbnail-sidebar-trigger-icon", {
      "aria-hidden": "true",
    }));
    this.shell = createElement("div", "thumbnail-sidebar-shell", { hidden: "" });
    const backdrop = createElement("button", "thumbnail-sidebar-backdrop", {
      type: "button",
      tabindex: "-1",
      "aria-label": "Close slide browser",
    });
    this.panel = createElement("aside", "thumbnail-sidebar-panel", {
      id: "thumbnail-sidebar",
      role: "dialog",
      "aria-label": "Slide browser",
      "aria-modal": "true",
    });
    const header = createElement("header", "thumbnail-sidebar-header");
    const heading = document.createElement("h2");
    heading.textContent = "Slides";
    this.closeButton = createElement("button", "thumbnail-sidebar-close", {
      type: "button",
      title: "Close",
      "aria-label": "Close slide browser",
    });
    this.closeButton.textContent = "X";
    this.list = createElement("div", "thumbnail-sidebar-list", {
      role: "list",
      tabindex: "-1",
    });

    for (const [index, slide] of this.deck.getSlides().entries()) {
      const indices = this.deck.getIndices(slide);
      const item = createElement("button", "thumbnail-sidebar-item", {
        type: "button",
        role: "listitem",
        "aria-label": `Go to slide ${index + 1}: ${getSlideTitle(slide, index)}`,
      });
      const frame = createElement("span", "thumbnail-sidebar-preview");
      const previewSlide = preparePreviewSlide(slide);
      const caption = createElement("span", "thumbnail-sidebar-caption");
      const number = createElement("span", "thumbnail-sidebar-number");
      const title = createElement("span", "thumbnail-sidebar-title");
      frame.style.aspectRatio = `${slideSize.width} / ${slideSize.height}`;
      previewSlide.style.width = `${slideSize.width}px`;
      previewSlide.style.height = `${slideSize.height}px`;
      number.textContent = String(index + 1).padStart(2, "0");
      title.textContent = getSlideTitle(slide, index);
      frame.append(previewSlide);
      caption.append(number, title);
      item.append(frame, caption);
      item.addEventListener("click", () => {
        this.deck.slide(indices.h, indices.v, undefined, NAVIGATION_ORIGIN);
        this.close({ restoreFocus: false });
        this.deck.getRevealElement().focus?.({ preventScroll: true });
      });
      this.items.set(slide, item);
      this.previewFrames.push({ frame, previewSlide, slideSize });
      this.list.append(item);
    }

    header.append(heading, this.closeButton);
    this.panel.append(header, this.list);
    this.shell.append(backdrop, this.panel);
    revealElement.append(this.trigger, this.shell);
    this.trigger.addEventListener("click", () => this.open());
    this.trigger.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    });
    backdrop.addEventListener("click", () => this.close());
    this.closeButton.addEventListener("click", () => this.close());
    document.addEventListener("keydown", this.handleDocumentKeydown, true);
    this.deck.on("slidechanged", this.syncActiveItem);
    this.resizeObserver = new ResizeObserver(this.updatePreviewScales);
    this.resizeObserver.observe(this.list);
    this.syncActiveItem();
    this.updatePreviewScales();
  }

  updatePreviewScales() {
    for (const { frame, previewSlide, slideSize } of this.previewFrames) {
      previewSlide.style.transform = `scale(${frame.clientWidth / slideSize.width})`;
    }
  }

  syncActiveItem() {
    const currentSlide = this.deck.getCurrentSlide();
    for (const [slide, item] of this.items) {
      const active = slide === currentSlide;
      item.classList.toggle("is-current", active);
      active ? item.setAttribute("aria-current", "page") : item.removeAttribute("aria-current");
    }
  }

  scrollToCurrentItem() {
    const item = this.items.get(this.deck.getCurrentSlide());
    if (!item) return;
    const itemBounds = item.getBoundingClientRect();
    const listBounds = this.list.getBoundingClientRect();
    const target = this.list.scrollTop + itemBounds.top - listBounds.top
      - (this.list.clientHeight - item.offsetHeight) / 2;
    this.list.scrollTop = Math.max(0, Math.min(target, this.list.scrollHeight - this.list.clientHeight));
    item.focus({ preventScroll: true });
  }

  open() {
    if (this.isOpen || !this.shell) return;
    this.isOpen = true;
    this.previousFocus = document.activeElement;
    this.syncActiveItem();
    this.shell.hidden = false;
    this.trigger.setAttribute("aria-expanded", "true");
    this.deck.getRevealElement().classList.add("thumbnail-sidebar-open");
    requestAnimationFrame(() => {
      this.updatePreviewScales();
      this.scrollToCurrentItem();
    });
  }

  close({ restoreFocus = true } = {}) {
    if (!this.isOpen || !this.shell) return;
    this.isOpen = false;
    this.shell.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
    this.deck.getRevealElement().classList.remove("thumbnail-sidebar-open");
    if (restoreFocus) {
      const focusTarget = this.previousFocus?.isConnected ? this.previousFocus : this.trigger;
      focusTarget.focus?.({ preventScroll: true });
    }
    this.previousFocus = null;
  }

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  focusAdjacentItem(direction) {
    const items = [...this.items.values()];
    const currentIndex = items.indexOf(document.activeElement);
    if (currentIndex < 0) return;
    const targetIndex = Math.max(0, Math.min(currentIndex + direction, items.length - 1));
    items[targetIndex].focus();
  }

  handleDocumentKeydown(event) {
    if (!this.isOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
      return;
    }
    if (event.key === "Tab") {
      const focusable = [this.closeButton, ...this.items.values()];
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        event.stopImmediatePropagation();
        focusable.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        focusable[0]?.focus();
      }
      return;
    }
    if (!NAVIGATION_KEYS.has(event.key)) return;
    event.stopImmediatePropagation();
    if (event.key === " " && event.target.matches("button")) {
      event.preventDefault();
      event.target.click();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      this.focusAdjacentItem(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.focusAdjacentItem(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      [...this.items.values()][0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      [...this.items.values()].at(-1)?.focus();
    }
  }

  destroy() {
    document.removeEventListener("keydown", this.handleDocumentKeydown, true);
    this.resizeObserver?.disconnect();
    this.trigger?.remove();
    this.shell?.remove();
  }
}

export default function ThumbnailSidebar() {
  let controller = null;
  return {
    id: "thumbnail-sidebar",
    init(deck) {
      if (!isEnabled(deck.getConfig().thumbnailSidebar)) return;
      controller = new ThumbnailSidebarController(deck);
      controller.init();
    },
    destroy() {
      controller?.destroy();
      controller = null;
    },
  };
}
