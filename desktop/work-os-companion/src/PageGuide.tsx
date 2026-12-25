import GuideSheet from "./GuideSheet";
import type { GuideView } from "./guideState";

/** One page's guide: the sheet, and what its footer offers this person. */
export default function PageGuide({ view, autoOpen, paused = false, developerPreview = false, onClose, onDisableAutoOpen, onStartTour }: {
  view: GuideView;
  autoOpen: boolean;
  /** Automatic guides are off for everyone, whatever this person chose. */
  paused?: boolean;
  developerPreview?: boolean;
  onClose: () => void;
  onDisableAutoOpen: () => void;
  /** Present while the workspace tour is still worth offering, so the first
   * guide a new workspace shows is what invites it. */
  onStartTour?: (() => void) | undefined;
}) {
  return <GuideSheet view={view} closeLabel="Close page guide" onClose={onClose} footer={<>
    {developerPreview ? <small>Guide state stays unchanged. Close this replay when you are done testing it.</small>
      : onStartTour ? <button type="button" className="is-quiet" onClick={onStartTour}>Show me the whole workspace</button>
      : paused ? <small>Guides don’t open by themselves right now. Open this one again from the ? in the header.</small>
      : autoOpen ? <button type="button" className="is-quiet" onClick={onDisableAutoOpen}>Don't show these automatically</button>
      : <small>Automatic guides are off. Open this one again from the ? in the header.</small>}
    <button type="button" className="primary" onClick={onClose}>Got it</button>
  </>} />;
}
