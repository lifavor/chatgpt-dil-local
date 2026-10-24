# Changelog

## 0.2.1

- Preserve authored initial state and computed values when body declarations are nested in a layout.
- Render LaTeX inside DIL cards instead of treating LaTeX braces as JavaScript expressions.
- Support column aliases, SVG definitions, gradients, patterns, and related attributes.
- Keep unsupported Graph and LearningViz source visible with a warning; unwrap WritingBlock documents into Markdown.
- Explicitly warn about missing local image attachments and generated-image placeholders.
- Load only nearby frames and release offscreen Workers for long conversations.
- Regenerate owned companion notes after the converter format changes, while preserving manual edits.
- Expand synthetic regression coverage to 13 tests.

## 0.2.0

- Initial release: automatic Markdown import, offline DIL rendering, local state persistence, and source preservation.
