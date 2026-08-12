import { sharedContent } from "./shared-content.js";

const contentFillers = new Map();

export function registerContentFiller(name, filler) {
  if (!name || typeof filler !== "function") {
    throw new TypeError("A content filler requires a name and render function.");
  }
  contentFillers.set(name, filler);
}

export function fillSharedContent(root) {
  const targets = root.matches("[data-fill]")
    ? [root, ...root.querySelectorAll("[data-fill]")]
    : [...root.querySelectorAll("[data-fill]")];

  for (const target of targets) {
    const contentName = target.dataset.fill;
    const filler = contentFillers.get(contentName);
    const content = sharedContent[contentName];
    if (!filler || !content) {
      throw new Error(`No shared content filler registered for "${contentName}".`);
    }
    filler(target, content);
  }
}

function fillAgenda(target, agenda) {
  const activeItem = target.dataset.activeItem;
  if (activeItem && !agenda.items.some(({ id }) => id === activeItem)) {
    throw new Error(`Unknown agenda item "${activeItem}".`);
  }

  target.classList.toggle("layout-agenda-section", Boolean(activeItem));

  const header = document.createElement("header");
  header.className = "agenda-band";
  const heading = document.createElement("h2");
  heading.textContent = agenda.heading;
  header.append(heading);

  const list = document.createElement("ol");
  list.className = "agenda-list";
  for (const item of agenda.items) {
    const listItem = document.createElement("li");
    const isCurrent = item.id === activeItem;
    listItem.classList.toggle("is-current", isCurrent);
    if (isCurrent) {
      listItem.classList.add("fragment", "custom");
      listItem.setAttribute("aria-current", "step");
    }

    const index = document.createElement("span");
    index.className = "agenda-index";
    index.textContent = item.index;
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = item.title;
    const description = document.createElement("small");
    description.textContent = item.description;
    copy.append(title, description);
    listItem.append(index, copy);
    list.append(listItem);
  }

  const notes = [...target.children].filter((child) => child.matches("aside.notes"));
  target.replaceChildren(header, list, ...notes);
}

registerContentFiller("agenda", fillAgenda);
