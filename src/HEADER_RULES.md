# Top header changed on 23 December 2026, with the owner's approval
The large logo and controls block above every page is now one slim bar (`src/components/SlimHeaderBar.jsx`). "All controls" opens the full remote.
The rules below still apply to page and section headers.

# FROZEN — HEADERS MUST NOT BE CHANGED (owner's standing instruction, 21 Oct 2026)
Every header stays exactly as it is now: layout, size, colours, icon tile, text, tracker and audit buttons.
No edit to any header, by any request that does not explicitly say "change the header", is permitted.

# LOCKED HEADER RULES (owner's standing instruction — change only on explicit request)
Every page/module header (use `<PageHeader>`; never hand-build a banner):
1. Exactly 3cm tall.
2. App blue-purple-pink gradient background.
3. Black border around the outside.
4. White text with a black outline.
5. Standard body font (same as Key Personnel): bold, 1.5rem, tight letter-spacing title.
6. A short professional description under the title.
7. Directly beneath: live compliance tracker, Audit Checklist export and Audit Report button — always shown.
8. A modular icon tile (rounded square, translucent white with a soft ring) sits to the LEFT of the title and description in every header — always shown; pass the module's icon via `icon`.
9. Section/card headers follow the same gradient, 3cm, border and text rules.
Enforced in src/index.css (".app-page-header", ".dashboard-panel-header", ".app-section-card-header").
Colours follow docs/specifications/COLOUR_RULE.md.