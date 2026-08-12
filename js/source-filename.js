function isEnabled(config) {
  if (typeof config === "object" && config !== null) return config.enabled !== false;
  return config === true;
}

class SourceFilenameController {
  constructor(deck) {
    this.deck = deck;
    this.sync = this.sync.bind(this);
  }

  init() {
    this.label = document.createElement("span");
    this.label.className = "source-filename";
    this.label.setAttribute("aria-hidden", "true");
    this.deck.on("ready", this.sync);
    this.deck.on("slidechanged", this.sync);
    this.sync();
  }

  sync() {
    const currentSlide = this.deck.getCurrentSlide();
    const filename = currentSlide?.dataset.sourceFilename;
    if (!currentSlide || !filename) {
      this.label.remove();
      return;
    }
    this.label.textContent = filename;
    currentSlide.append(this.label);
  }

  destroy() {
    this.deck.off("ready", this.sync);
    this.deck.off("slidechanged", this.sync);
    this.label?.remove();
  }
}

export default function SourceFilename() {
  let controller = null;
  return {
    id: "source-filename",
    init(deck) {
      if (!isEnabled(deck.getConfig().sourceFilename)) return;
      controller = new SourceFilenameController(deck);
      controller.init();
    },
    destroy() {
      controller?.destroy();
      controller = null;
    },
  };
}
