# Paper Trail EOD — Letter comparison gallery

This local gallery compares the original EOD, the approved Letter prototype and
the production companion implementation built in `EodLetterComposer`,
`EodLetterArchive`, `EodLetterReadingView` and `EodReviewView`.

## Open

- Gallery: open [`index.html`](index.html) in a browser.
- Production component preview:
  <http://127.0.0.1:5311/?preview-eod=letter>
- Historical archive preview:
  <http://127.0.0.1:5311/?preview-eod=archive>
- Dark mode:
  <http://127.0.0.1:5311/?preview-eod=letter&theme=dark>
- Original EOD retained unchanged for comparison:
  <http://127.0.0.1:5311/?preview-eod=structured>

The preview server in `paper-eod` serves the component fixtures at port 5311.
Each figure in `index.html` links to a preloaded state; guide parameters open
the review, confirmation, evidence, Loom, suggestions and delete dialogs
without manual query construction.

## Captures

Captures were taken from the production components rendered by the
development preview fixture, with no console errors and no horizontal overflow
at any listed viewport. `original-eod.png` and `approved-letter-prototype*.png`
are read-only copies of the reference captures; the originals in the visual
reference folder were not modified.
