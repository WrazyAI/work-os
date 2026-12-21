# Paper Trail EOD — the new EOD page gallery

This local gallery compares the original `before.png` EOD, the approved Letter
study and the production Paper Trail EOD desk built in
`EodStructuredComposer`, along with the shared submitted, archive and legacy
surfaces in `EodLetterArchive`, `EodLetterReadingView`, `EodSubmittedReport`
and `EodReviewView`.

## Open

- Gallery: open [`index.html`](index.html) in a browser (or the local static
  server at <http://127.0.0.1:5315/>).
- Production EOD page:
  <http://127.0.0.1:5311/?preview-eod=structured>
- Blank: <http://127.0.0.1:5311/?preview-eod=structured&blank>
- Review: <http://127.0.0.1:5311/?preview-eod=structured&guide=review>
- Confirmation: <http://127.0.0.1:5311/?preview-eod=structured&guide=confirm>
- Dark: <http://127.0.0.1:5311/?preview-eod=structured&theme=dark>
- Earlier Letter study (development only):
  <http://127.0.0.1:5311/?preview-eod=letter>
- Archive: <http://127.0.0.1:5311/?preview-eod=archive>

The preview server in the `paper-eod` worktree serves production component
fixtures at port 5311. Each figure links to a preloaded state; guide parameters
open suggestions, evidence, Loom, review, confirmation and failure states
without manual query construction.

## Captures

Captures were taken from the production components rendered by the development
preview fixture, with no console errors and no horizontal overflow at any
listed viewport. `original-eod.png` and `approved-letter-prototype*.png` are
read-only copies of reference captures; the originals in the operator's visual
reference folder were never modified. The gallery holds 54 fresh production
captures plus 3 reference PNGs (57 images total).
