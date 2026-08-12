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

export function setupDefinitionTooltips() {
  const targets = [...document.querySelectorAll("[data-tooltip]")];
  if (targets.length === 0) return undefined;

  const tooltip = document.createElement("div");
  tooltip.className = "definition-tooltip";
  tooltip.id = "definition-tooltip";
  tooltip.role = "tooltip";
  tooltip.hidden = true;
  document.body.append(tooltip);
  let activeTarget = null;

  function show(target) {
    tooltip.textContent = target.dataset.tooltip;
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
    target.classList.add("has-definition-tooltip");
    if (!target.hasAttribute("tabindex")) target.tabIndex = 0;
    target.addEventListener("pointerenter", () => show(target));
    target.addEventListener("pointerleave", () => hide(target));
    target.addEventListener("focus", () => show(target));
    target.addEventListener("blur", () => hide(target));
  }
  window.addEventListener("resize", () => activeTarget && positionTooltip(tooltip, activeTarget));
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  return { hide };
}
