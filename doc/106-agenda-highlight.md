# 106 - Shared agenda highlight

This is the section-agenda variant of the shared `agenda` filler. The slide keeps
only `data-fill="agenda"` and `data-active-item="evidence"`; labels and descriptions
come from `js/shared-content.js`.

The active item is generated as a Reveal custom fragment. The first advance dims
the other items and focuses the active row; the next advance leaves the page. The
filler preserves an existing `aside.notes` element when it replaces visible content.
