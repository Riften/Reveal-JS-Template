import renderMathInElement from "katex/contrib/auto-render";
import "katex/dist/katex.min.css";

const DEFAULT_DELIMITERS = [
  { left: "$$", right: "$$", display: true },
  { left: "\\[", right: "\\]", display: true },
  { left: "\\(", right: "\\)", display: false },
  { left: "$", right: "$", display: false },
];

export default function LocalMath() {
  return {
    id: "local-math",
    init(deck) {
      const options = deck.getConfig().localMath || {};
      renderMathInElement(deck.getSlidesElement(), {
        delimiters: DEFAULT_DELIMITERS,
        ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
        throwOnError: false,
        ...options,
      });
      deck.layout();
    },
  };
}
