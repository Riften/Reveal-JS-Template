import bibtexParse from "bibtex-parser-js";

const BIBLIOGRAPHY_URL = "/references.bib";

function removeBibtexGrouping(value = "") {
  return value.replace(/[{}]/g, "");
}

function normalizeEntry({ citationKey, entryTags }) {
  return {
    id: citationKey.toLowerCase(),
    title: removeBibtexGrouping(entryTags.TITLE),
    authors: entryTags.AUTHOR?.split(/\s+and\s+/i) || [],
    venue: removeBibtexGrouping(
      entryTags.BOOKTITLE || entryTags.JOURNAL || entryTags.PUBLISHER || "Preprint",
    ),
    year: entryTags.YEAR || "n.d.",
    DOI: entryTags.DOI,
    URL: entryTags.URL,
  };
}

function formatAuthorName(author) {
  const [family, ...given] = author.split(",").map((part) => part.trim());
  return given.length > 0 ? `${given.join(" ")} ${family}` : family;
}

function formatAuthors(entry) {
  if (entry.authors.length === 0) return "Unknown author";
  if (entry.authors.length === 1) return formatAuthorName(entry.authors[0]);
  if (entry.authors.length === 2) {
    return `${formatAuthorName(entry.authors[0])} and ${formatAuthorName(entry.authors[1])}`;
  }
  return `${formatAuthorName(entry.authors[0])} et al.`;
}

function createTooltipEntry(entry, number) {
  const item = document.createElement("article");
  item.className = "citation-tooltip-entry";
  const heading = document.createElement("p");
  heading.className = "citation-tooltip-heading";
  heading.textContent = `[${number}] ${entry.title}`;
  const details = document.createElement("p");
  details.className = "citation-tooltip-details";
  details.textContent = `${formatAuthors(entry)} / ${entry.venue} / ${entry.year}`;
  item.append(heading, details);

  if (entry.DOI || entry.URL) {
    const identifier = document.createElement("p");
    identifier.className = "citation-tooltip-identifier";
    identifier.textContent = entry.DOI ? `doi:${entry.DOI}` : entry.URL;
    item.append(identifier);
  }
  return item;
}

function positionTooltip(tooltip, target) {
  const targetRect = target.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const gap = 10;
  const padding = 14;
  let left = targetRect.left + targetRect.width / 2 - tooltipRect.width / 2;
  left = Math.max(padding, Math.min(left, window.innerWidth - tooltipRect.width - padding));
  let top = targetRect.top - tooltipRect.height - gap;
  if (top < padding) top = targetRect.bottom + gap;
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

export async function setupCitations() {
  const targets = [...document.querySelectorAll("[data-cite]")];
  if (targets.length === 0) return undefined;

  const response = await fetch(BIBLIOGRAPHY_URL);
  if (!response.ok) {
    throw new Error(`Unable to load bibliography: ${response.status} ${response.statusText}`);
  }

  const entries = bibtexParse.toJSON(await response.text()).map(normalizeEntry);
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
  const numberById = new Map();
  let nextNumber = 1;

  for (const target of targets) {
    const keys = target.dataset.cite
      .split(",")
      .map((key) => key.trim().toLowerCase())
      .filter(Boolean);
    for (const key of keys) {
      if (!entriesById.has(key)) throw new Error(`Unknown citation key: ${key}`);
      if (!numberById.has(key)) numberById.set(key, nextNumber++);
    }
    target.dataset.cite = keys.join(",");
    const marker = document.createElement("span");
    marker.className = "citation-marker";
    marker.textContent = `[${keys.map((key) => numberById.get(key)).join(",")}]`;
    const label = target.dataset.citeLabel;
    target.replaceChildren(...(label ? [document.createTextNode(`${label} `), marker] : [marker]));
    target.classList.add("citation-ref");
    target.tabIndex = 0;
    target.setAttribute("role", "doc-biblioref");
  }

  const tooltip = document.createElement("div");
  tooltip.className = "citation-tooltip";
  tooltip.id = "citation-tooltip";
  tooltip.role = "tooltip";
  tooltip.hidden = true;
  document.body.append(tooltip);
  let activeTarget = null;

  function show(target) {
    const keys = target.dataset.cite.split(",");
    tooltip.replaceChildren(
      ...keys.map((key) => createTooltipEntry(entriesById.get(key), numberById.get(key))),
    );
    tooltip.hidden = false;
    target.setAttribute("aria-describedby", tooltip.id);
    activeTarget = target;
    positionTooltip(tooltip, target);
  }

  function hide(target = activeTarget) {
    target?.removeAttribute("aria-describedby");
    tooltip.hidden = true;
    activeTarget = null;
  }

  for (const target of targets) {
    target.addEventListener("pointerenter", () => show(target));
    target.addEventListener("pointerleave", () => hide(target));
    target.addEventListener("focus", () => show(target));
    target.addEventListener("blur", () => hide(target));
  }
  window.addEventListener("resize", () => activeTarget && positionTooltip(tooltip, activeTarget));
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  return { hide };
}
