# 200-203 - Custom branch navigation

These four pages demonstrate `js/branch-navigation.js` without relying on page
numbers or presentation-specific names:

- `data-branch-route="analysis"` identifies the hub.
- `data-branch-detail-link="..."` opens an optional detail from a button.
- `data-branch-detail` and `data-branch-parent="analysis"` identify each detail.
- `data-branch-continuation="analysis"` identifies the next main-route page.

Normal forward navigation from the hub skips all adjacent details. Normal movement
away from a detail returns to the hub, and backward movement from the continuation
also returns to the hub. Programmatic branch navigation and thumbnail-sidebar jumps
carry an explicit origin and are allowed through unchanged.

For another independent branch, use a different route ID and the same four markers.
The module validates duplicate routes, missing continuations, unknown parents, and
links without matching detail slides during initialization.
