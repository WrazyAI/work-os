import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import type { GuideFilm as Film } from "./guideFilms";

/**
 * The film in a page guide: footage of the real app, one short clip per step.
 *
 *   - The still is a separate `<img>`. A video paints nothing until it has
 *     loaded, which on a cold start is when someone is looking at it.
 *   - The next clip loads while this one plays, so steps cut without a gap.
 *   - Under reduced motion nothing plays until asked. The still then is the
 *     frame that best shows the step, not the first one.
 *   - It is decorative to a screen reader: the steps say it all in words.
 */
export default function GuideFilm({ view, films, step, take, autoplay, onPlaying, onEnded }: {
  view: string;
  films: Film[];
  step: number;
  /** Goes up when the same step is asked for again. */
  take: number;
  autoplay: boolean;
  onPlaying: (playing: boolean) => void;
  onEnded: () => void;
}) {
  const videos = useRef(new Map<number, HTMLVideoElement>());
  const [shown, setShown] = useState<number | null>(null);
  const film = films[step] ?? null;

  const play = useCallback(() => {
    void videos.current.get(step)?.play()?.catch(() => undefined);
  }, [step]);

  useEffect(() => {
    onPlaying(false);
    for (const [index, video] of videos.current) {
      video.pause();
      if (index === step) video.currentTime = 0;
    }
    if (autoplay) play();
    else setShown(null);
  }, [autoplay, onPlaying, play, step, take, view]);

  if (!film) return <div className="guide-film is-missing" data-guide-view={view}><p>This guide’s film is not on this device.</p></div>;
  return <div id="page-guide-art" className="guide-film" data-guide-view={view}>
    <img key={film.file} src={(!autoplay && film.still) || film.poster} alt="" draggable={false} />
    {films.map((clip, index) => index === step || index === step + 1 ? <video
      key={clip.file}
      ref={(video) => { if (video) videos.current.set(index, video); else videos.current.delete(index); }}
      className={shown === index && index === step ? "is-shown" : undefined}
      src={clip.file}
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => { if (index === step) { setShown(index); onPlaying(true); } }}
      onEnded={() => { if (index === step) onEnded(); }}
    /> : null)}
    {!autoplay && shown !== step ? <button type="button" className="guide-film-play" onClick={play}>
      <Play size={15} aria-hidden="true" /> Play this step
    </button> : null}
  </div>;
}
