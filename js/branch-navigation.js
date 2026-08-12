const ROUTE_SELECTOR = "[data-branch-route]";
const DETAIL_SELECTOR = "[data-branch-detail][data-branch-parent]";
const CONTINUATION_SELECTOR = "[data-branch-continuation]";
const DETAIL_LINK_SELECTOR = "[data-branch-detail-link]";
const DIRECT_NAVIGATION_ORIGINS = new Set(["branch-navigation", "thumbnail-sidebar"]);

function navigateTo(deck, slide, origin = "branch-navigation") {
  const { h, v } = deck.getIndices(slide);
  deck.slide(h, v, undefined, origin);
}

function indexByUniqueDataset(slides, property, label) {
  const result = new Map();
  for (const slide of slides) {
    const id = slide.dataset[property];
    if (!id || result.has(id)) throw new Error(`Duplicate or empty ${label} "${id || ""}".`);
    result.set(id, slide);
  }
  return result;
}

export function setupBranchNavigation(deck) {
  const slidesElement = deck.getSlidesElement();
  const routes = indexByUniqueDataset(
    slidesElement.querySelectorAll(ROUTE_SELECTOR),
    "branchRoute",
    "branch route",
  );
  if (routes.size === 0) return;

  const continuations = indexByUniqueDataset(
    slidesElement.querySelectorAll(CONTINUATION_SELECTOR),
    "branchContinuation",
    "branch continuation",
  );
  const detailSlides = [...slidesElement.querySelectorAll(DETAIL_SELECTOR)];
  const detailsByRoute = new Map([...routes.keys()].map((id) => [id, new Map()]));

  for (const detail of detailSlides) {
    const parentId = detail.dataset.branchParent;
    const detailId = detail.dataset.branchDetail;
    const routeDetails = detailsByRoute.get(parentId);
    if (!routeDetails) throw new Error(`Unknown branch parent "${parentId}".`);
    if (!detailId || routeDetails.has(detailId)) {
      throw new Error(`Duplicate or empty detail "${detailId || ""}" for branch "${parentId}".`);
    }
    routeDetails.set(detailId, detail);
  }

  for (const [routeId, routeSlide] of routes) {
    const continuation = continuations.get(routeId);
    if (!continuation) throw new Error(`Branch "${routeId}" requires a continuation slide.`);

    const routeDetails = detailsByRoute.get(routeId);
    for (const link of routeSlide.querySelectorAll(DETAIL_LINK_SELECTOR)) {
      const detailId = link.dataset.branchDetailLink;
      const detailSlide = routeDetails.get(detailId);
      if (!detailSlide) {
        throw new Error(`Branch "${routeId}" has no detail slide "${detailId}".`);
      }
      link.addEventListener("click", () => {
        link.blur();
        navigateTo(deck, detailSlide);
      });
      link.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      });
    }
  }

  deck.on("beforeslidechange", (event) => {
    if (DIRECT_NAVIGATION_ORIGINS.has(event.origin)) return;

    const current = deck.getCurrentSlide();
    const target = deck.getSlide(event.indexh, event.indexv);
    if (!current || !target || current === target) return;

    const currentIndex = deck.getIndices(current).h;
    const targetIndex = deck.getIndices(target).h;
    if (Math.abs(targetIndex - currentIndex) !== 1) return;

    const routeId = current.dataset.branchRoute;
    if (routeId && target.dataset.branchParent === routeId) {
      event.preventDefault();
      navigateTo(deck, continuations.get(routeId));
      return;
    }

    const parentId = current.dataset.branchParent;
    if (parentId && target !== routes.get(parentId)) {
      event.preventDefault();
      navigateTo(deck, routes.get(parentId));
      return;
    }

    const continuationId = current.dataset.branchContinuation;
    if (continuationId && target.dataset.branchParent === continuationId) {
      event.preventDefault();
      navigateTo(deck, routes.get(continuationId));
    }
  });
}
