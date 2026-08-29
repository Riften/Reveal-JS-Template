import Reveal from "reveal.js";
import Notes from "reveal.js/plugin/notes";
import Search from "reveal.js/plugin/search";
import Zoom from "reveal.js/plugin/zoom";

import { setupBranchNavigation } from "./branch-navigation.js";
import { setupCitations } from "./citations.js";
import { fillSharedContent } from "./content-fillers.js";
import { setupDefinitionTooltips } from "./definition-tooltips.js";
import Ink from "./ink.js";
import LocalMath from "./local-math.js";
import SourceFilename from "./source-filename.js";
import ThumbnailSidebar from "./thumbnail-sidebar.js";

import "reveal.js/reset.css";
import "reveal.js/reveal.css";
import "../css/custom.css";

const slideFiles = import.meta.glob("../slides/*.html", {
  eager: true,
  query: "?raw",
  import: "default",
});

const slideContainer = document.querySelector(".slides");
const orderedSlides = Object.entries(slideFiles).sort(([left], [right]) =>
  left.localeCompare(right, "en", { numeric: true }),
);

if (orderedSlides.length === 0) {
  throw new Error("No slides were found in slides/*.html.");
}

for (const [path, markup] of orderedSlides) {
  const template = document.createElement("template");
  template.innerHTML = markup.trim();

  const elements = [...template.content.children];
  const slide = elements[0];
  if (elements.length !== 1 || slide?.tagName !== "SECTION") {
    throw new Error(`${path} must contain exactly one top-level <section>.`);
  }

  slide.dataset.source = path;
  slide.dataset.sourceFilename = path.split("/").at(-1);
  fillSharedContent(slide);
  slideContainer.append(slide);
}

const citationController = await setupCitations();
const definitionTooltipController = setupDefinitionTooltips();

const deck = new Reveal({
  width: 1280,
  height: 720,
  margin: 0,
  scrollActivationWidth: null,
  controls: true,
  controlsTutorial: false,
  progress: true,
  slideNumber: "c/t",
  hash: true,
  history: true,
  center: false,
  transition: "slide",
  backgroundTransition: "fade",
  pdfSeparateFragments: false,
  thumbnailSidebar: { enabled: true },
  sourceFilename: { enabled: true },
  ink: { enabled: true, storageKey: "reveal-template:ink:v1" },
  localMath: {},
  zoomKey: "ctrl",
  zoomLevel: 2,
  plugins: [
    LocalMath(),
    Notes,
    Search,
    Zoom,
    ThumbnailSidebar(),
    SourceFilename(),
    Ink(),
  ],
});

await deck.initialize();
setupBranchNavigation(deck);

// Reserve S for 3D movement and use M for speaker notes throughout the deck.
const notesPlugin = deck.getPlugin("notes");
deck.removeKeyBinding(83);
deck.addKeyBinding(
  { keyCode: 77, key: "M", description: "Speaker notes view" },
  () => notesPlugin?.open(),
);

let viewerLoad = null;
const viewerSlide = slideContainer.querySelector("[data-three-viewer-slide]");

function loadViewerWhenVisible() {
  if (deck.getCurrentSlide() !== viewerSlide || viewerLoad) return;

  viewerLoad = import("./three-viewer.js")
    .then(({ setupThreeViewer }) => setupThreeViewer(deck, viewerSlide))
    .catch((error) => {
      viewerLoad = null;
      console.error("Unable to initialize the 3D viewer:", error);
      const loading = viewerSlide?.querySelector("[data-viewer-loading]");
      const message = viewerSlide?.querySelector("[data-viewer-error]");
      if (loading) loading.hidden = true;
      if (message) message.hidden = false;
    });
}

deck.on("slidechanged", loadViewerWhenVisible);
deck.on("slidechanged", () => {
  citationController?.hide();
  definitionTooltipController?.hide();
});
loadViewerWhenVisible();

export { deck };
