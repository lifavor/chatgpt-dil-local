# Changelog

## 0.2.2-fix6

- Use one Obsidian package for desktop and the Android and iOS preview. Mobile devices can read and interact with supported DIL diagrams offline. Desktop keeps diagram file export.
- Restore sized legend swatches, `2xs` labels, striped Padding areas, and individual corner radii in exported KV diagrams.
- Bundle Lucide Static for offline named icons and improve keyboard focus indicators in both color schemes.

## 0.2.2-fix5

- Match the Obsidian light or dark mode when opening DIL diagrams and switching themes, even when the system uses a different mode.
- Use the active Obsidian palette in standalone HTML and image exports.

## 0.2.2-fix4

- Render the `brain`, `list-checks`, and `wrench` DIL icons so existing notes can display them without a new ChatGPT export.
- Add a repository skill for identifying where an issue first appears in the ChatGPT export, Obsidian rendering, or plugin diagram export workflow.

## 0.2.2-fix3

- Keep uniform DIL grids balanced as the view narrows. The CSA example's 16 KV cells export in four rows of four at the standard image width.
- Select offline interactive HTML, PNG, JPEG and SVG independently in the export settings. HTML and PNG are enabled by default. SVG uses embedded HTML to preserve the diagram layout in compatible viewers.
- Render Markdown bold around interpolated values such as `C1`, and keep inline code inside its original list item in DIL cards.
- Preserve existing spacing around display math when converting ChatGPT Markdown to an Obsidian companion note.

## 0.2.2-fix2

- Export every DIL diagram in the active note as a PNG and a standalone, offline interactive HTML file.
- Preserve explicit text and grid card colors, and match Markdown math when DIL stores LaTeX in a quoted attribute.
- Show the text of ChatGPT follow-up cards in offline views.
- Automatically accommodate vertical formula overflow, with optional scaling and horizontal scrolling for wide equations.

## 0.2.2

- Add a local LearningViz implementation for absolute-value distance, with pointer dragging, slider control, and live output.
- Add an offline Graph renderer for a bounded mathematical grammar, including the GELU and ReLU expressions exported by ChatGPT.
- Support curve visibility, zoom, pointer and slider inspection, and local widget state persistence across frame unloading.
- Keep explicit fallbacks for unknown LearningViz types or unsupported graph syntax.
- Recreate released frames with saved state when scrolling back, avoiding blank cached frames.
- Add numerical, input-rejection, and frame-lifecycle regression tests; 17 synthetic tests now pass.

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
