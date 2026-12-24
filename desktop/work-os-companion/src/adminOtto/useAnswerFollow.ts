import { useLayoutEffect, useRef, type RefObject } from "react";
import { isThreadNearBottom } from "../chat/core";

/** Where a thread rests after its newest exchange changes: the end when the
 * exchange fits, otherwise with the question at the top so a long answer is
 * read from its first line instead of its last. */
export function answerScrollTop(input: { clientHeight: number; scrollHeight: number; questionTop: number | null }): number {
  const end = Math.max(0, input.scrollHeight - input.clientHeight);
  return input.questionTop === null ? end : Math.max(0, Math.min(end, input.questionTop - 12));
}

/** Keeps the administrator's thread on the newest exchange. Sending always
 * returns there; an answer only moves a reader who was still at it. Leaving for
 * Recaps and coming back restores the place they left. */
export function useAnswerFollow(thread: RefObject<HTMLElement | null>, state: { visible: boolean; settled: boolean; conversationId: string | null; turns: number; lastRole: string | null; busy: boolean }) {
  const place = useRef<{ conversationId: string | null; top: number; following: boolean; turns: number } | null>(null);
  useLayoutEffect(() => {
    const el = thread.current;
    if (!state.visible || !el) return;
    const remember = () => {
      if (!place.current) return;
      const drift = Math.abs(el.scrollTop - place.current.top);
      if (drift < 2) return;
      place.current.following = isThreadNearBottom({ clientHeight: el.clientHeight, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight });
      place.current.top = el.scrollTop;
    };
    el.addEventListener("scroll", remember, { passive: true });
    return () => el.removeEventListener("scroll", remember);
  }, [thread, state.visible]);
  useLayoutEffect(() => {
    const el = thread.current;
    // A reload keeps the thread on screen: the reader's place is still noted
    // above, but nothing is moved until the turns are back.
    if (!state.visible || !state.settled || !el) return;
    const last = place.current;
    const same = last !== null && (last.conversationId === state.conversationId || last.conversationId === null);
    const arrived = !same || state.turns > last.turns;
    const sent = arrived && state.lastRole === "user";
    if (same && !arrived && !state.busy) {
      el.scrollTop = last.top;
      return;
    }
    if (same && !sent && !last.following) {
      last.turns = state.turns;
      last.conversationId = state.conversationId;
      return;
    }
    const questions = el.querySelectorAll<HTMLElement>(".chat-turn-shell.is-user");
    const question = same ? questions[questions.length - 1] : undefined;
    const top = answerScrollTop({
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      questionTop: question ? question.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop : null,
    });
    el.scrollTop = top;
    place.current = { conversationId: state.conversationId, top: el.scrollTop, following: true, turns: state.turns };
  }, [thread, state.visible, state.settled, state.conversationId, state.turns, state.lastRole, state.busy]);
}
