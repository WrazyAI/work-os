"use client";

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import DaylightOtto from "./DaylightOtto";
import {
  DEFAULT_AMENDMENT,
  SAMPLE_TASKS,
  buildRecapLines,
  buildReportNext,
  buildReportSummary,
  nextOpenTask,
  type SampleTask,
} from "./daylight-demo";
import shared from "./landing.module.css";
import styles from "./daylight-demo.module.css";

function freshTasks(): SampleTask[] {
  return SAMPLE_TASKS.map((task) => ({ ...task }));
}

export default function DaylightDemo() {
  const [tasks, setTasks] = useState<SampleTask[]>(freshTasks);
  const [decision, setDecision] = useState<"suggested" | "confirmed" | "amended">("suggested");
  const [contextDraft, setContextDraft] = useState(DEFAULT_AMENDMENT);
  const [amendment, setAmendment] = useState("");
  const [summaryDraft, setSummaryDraft] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const [notice, setNotice] = useState("Sample day ready. One task is already complete.");
  const dialog = useRef<HTMLDialogElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const completed = tasks.filter((task) => task.completed);
  const next = nextOpenTask(tasks);
  const recapLines = buildRecapLines(tasks);
  const reportDefault = buildReportSummary(tasks, amendment);
  const reportSummary = summaryDraft ?? reportDefault;
  const summaryEdited = summaryDraft !== null;
  const draftTrim = contextDraft.trim();
  const noteAdded = amendment !== "" && amendment === draftTrim;
  const contextLabel = noteAdded ? "Added to recap ✓" : amendment ? "Update recap ↗" : "Add to recap ↗";
  const decisionLabel = decision === "suggested" ? "Suggested by Otto" : decision === "confirmed" ? "Confirmed by you" : "Amended by you";
  const statusMessage = decision === "suggested"
    ? "Suggestion only. Confirm it or add context."
    : decision === "confirmed"
      ? "Recap marked as reviewed by you."
      : "Your context is saved to this sample recap.";

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const onClose = () => {
      setPreviewOpen(false);
      previewTrigger.current?.focus();
    };
    node.addEventListener("close", onClose);
    return () => node.removeEventListener("close", onClose);
  }, []);

  useEffect(() => {
    if (!previewOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [previewOpen]);

  function toggleTask(id: SampleTask["id"]) {
    const target = tasks.find((task) => task.id === id);
    if (!target) return;
    const completing = !target.completed;
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, completed: !task.completed } : task)));
    setDecision(amendment.trim() ? "amended" : "suggested");
    if (completing) {
      setCelebrate((value) => value + 1);
      setNotice(`Marked “${target.title}” complete in the sample day.`);
    } else {
      setNotice(`Moved “${target.title}” back to open in the sample day.`);
    }
  }

  function addContext() {
    if (!draftTrim) return;
    setAmendment(draftTrim);
    setDecision("amended");
    setNotice("Context added to the sample recap and report draft.");
  }

  function confirmRecap() {
    setDecision("confirmed");
    setNotice("Recap confirmed by you in this sample day.");
  }

  function openPreview() {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    setPreviewOpen(true);
  }

  function closePreview() {
    dialog.current?.close();
  }

  function onDialogClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === dialog.current) closePreview();
  }

  function resetDemo() {
    if (dialog.current?.open) dialog.current.close();
    setTasks(freshTasks());
    setDecision("suggested");
    setContextDraft(DEFAULT_AMENDMENT);
    setAmendment("");
    setSummaryDraft(null);
    setCelebrate(0);
    setNotice("Sample day reset. One task is complete again.");
  }

  return (
    <>
      <section className={styles.plan} id="start-with-a-plan" aria-labelledby="plan-title">
        <div className={shared.shell}>
          <header className={`${styles.chapterHead} ${styles.planHead}`} data-motion-reveal>
            <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
              <span className={`${shared.eyebrowDot} ${styles.limeDot}`} aria-hidden="true" />
              02 / Start with a plan
            </p>
            <h2 id="plan-title">First, what <em>matters</em> most.</h2>
            <p className={styles.chapterIntro}>
              Set a focus, pin the next move and let the rest of the list wait its turn. This sample day is yours to click.
            </p>
          </header>

          <div className={styles.deskBoard} data-motion-reveal>
            <article className={styles.ledger} aria-label="Sample task ledger">
              <header className={styles.ledgerHead}>
                <span className={shared.mono}>Printed task ledger</span>
                <span className={shared.mono} data-task-count>{completed.length} / {tasks.length} done</span>
              </header>
              <div className={styles.ledgerTitleRow}>
                <h3>Today&rsquo;s work</h3>
                <span>Sample day · local only</span>
              </div>
              <ul className={styles.taskList}>
                {tasks.map((task) => (
                  <li key={task.id} className={task.completed ? styles.taskItemDone : styles.taskItem}>
                    <label className={styles.taskLabel}>
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleTask(task.id)}
                        aria-label={`${task.completed ? "Mark open" : "Mark complete"}: ${task.title}`}
                      />
                      <span className={styles.checkmark} aria-hidden="true">✓</span>
                      <span className={styles.taskCopy}>
                        <strong>{task.title}</strong>
                        <small>{task.project} · {task.estimate}</small>
                      </span>
                      <span className={styles.taskState} aria-hidden="true">{task.completed ? "Done" : "Open"}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <footer className={styles.ledgerFoot}>
                <span><span className={styles.syncDot} aria-hidden="true" /> Updated in this browser</span>
                <span>Nothing is saved to a workspace</span>
              </footer>
            </article>

            <aside className={styles.stationery} aria-label="Up next and today's focus">
              <div className={styles.ticket}>
                <header>
                  <span>Up next</span>
                  <span>{next ? `${completed.length + 1} of ${tasks.length}` : "All clear"}</span>
                </header>
                {next ? (
                  <button
                    type="button"
                    className={styles.ticketTask}
                    onClick={() => toggleTask(next.id)}
                    aria-label={`Mark ${next.title} complete in Up next`}
                  >
                    <span className={styles.ticketBox} aria-hidden="true">✓</span>
                    <span className={styles.ticketCopy}>
                      <strong>{next.title}</strong>
                      <small>{next.project} · {next.estimate}</small>
                    </span>
                    <span className={styles.ticketArrow} aria-hidden="true">↗</span>
                  </button>
                ) : (
                  <div className={styles.ticketEmpty}>
                    <strong>All clear.</strong>
                    <span>The sample list is finished. Add context in the next note or reset the day below.</span>
                  </div>
                )}
                <footer>
                  <span className={styles.barcode} aria-hidden="true" />
                  <span>{next ? "Complete here or in the ledger" : "Nothing left open"}</span>
                </footer>
              </div>

              <div className={styles.focusCard}>
                <span className={styles.focusLabel}>Today&rsquo;s focus</span>
                <p>Make the launch brief <em>feel effortless</em> to read.</p>
                <span className={styles.focusRosette} aria-hidden="true">
                  <svg viewBox="0 0 100 100" focusable="false">
                    <g fill="none" stroke="currentColor" strokeWidth="1.1">
                      <circle cx="50" cy="50" r="43" />
                      <circle cx="50" cy="50" r="28" />
                      <circle cx="50" cy="50" r="12" />
                      {Array.from({ length: 24 }, (_, index) => (
                        <path key={index} d="M50 7V28" transform={`rotate(${index * 15} 50 50)`} />
                      ))}
                    </g>
                  </svg>
                </span>
                <footer>
                  <span>Written by you</span>
                  <span>{completed.length} of {tasks.length} done</span>
                </footer>
              </div>

              <div className={styles.planOtto}>
                <DaylightOtto mood="morning" celebrateSignal={celebrate} label="Say hello to Otto while you plan" />
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className={styles.thread} id="keep-the-thread" aria-labelledby="thread-title">
        <div className={shared.shell}>
          <header className={`${styles.chapterHead} ${styles.threadHead}`} data-motion-reveal>
            <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
              <span className={`${shared.eyebrowDot} ${styles.orangeDot}`} aria-hidden="true" />
              03 / Keep the thread
            </p>
            <h2 id="thread-title">Keep the <em>thread.</em></h2>
            <p className={styles.chapterIntro}>
              Otto&rsquo;s check-in recap is a suggestion built from the sample activity. Confirm what&rsquo;s accurate, add what only you know, and keep the story yours.
            </p>
          </header>

          <div className={styles.threadGrid} data-motion-reveal>
            <div className={styles.recapScene}>
              <div className={styles.threadRail} aria-hidden="true">
                <svg className={styles.railLine} viewBox="0 0 10 100" preserveAspectRatio="none">
                  <path data-thread-path pathLength="1" d="M5 2V98" />
                </svg>
                <div><span>09:00</span><i /><b>Plan</b></div>
                <div><span>14:00</span><i /><b>Check-in</b></div>
                <div><span>17:30</span><i /><b>Report</b></div>
              </div>
              <article className={styles.recapMemo} aria-label="Sample suggested recap">
                <header className={styles.memoHead}>
                  <span className={shared.mono}>Check-in memo · 14:00</span>
                  <span className={styles.decisionPill} data-decision={decision} aria-live="polite">{decisionLabel}</span>
                </header>
                <h3>How&rsquo;s it going?</h3>
                <p className={styles.memoHint}>Otto&rsquo;s suggestion from the sample activity so far:</p>
                <ul className={styles.recapLines}>
                  {recapLines.map((line) => <li key={line}>{line}</li>)}
                  {amendment ? <li className={styles.userLine}><strong>From you:</strong> {amendment}</li> : null}
                </ul>
                <p className={styles.recapMeta}>Observed activity is context, never a score or proof of completion.</p>
                <div className={styles.recapActions}>
                  <button
                    type="button"
                    className={styles.confirmButton}
                    onClick={confirmRecap}
                    aria-pressed={decision === "confirmed"}
                  >
                    Looks right <span aria-hidden="true">✓</span>
                  </button>
                  <p className={styles.recapStatus} role="status" aria-live="polite">{statusMessage}</p>
                </div>
              </article>
              <div className={styles.threadOtto}>
                <DaylightOtto mood="afternoon" celebrateSignal={celebrate} label="Say hello to Otto during your check-in" />
              </div>
            </div>

            <form
              className={styles.contextCard}
              onSubmit={(event) => { event.preventDefault(); addContext(); }}
              aria-label="Add context to the sample recap"
            >
              <header>
                <span className={shared.mono}>Your context</span>
                <span className={shared.mono}>Optional</span>
              </header>
              <h3>What did Otto miss?</h3>
              <p className={styles.contextIntro}>Add a detail only you know. It stays in this sample recap and report draft.</p>
              <label className={styles.contextLabel} htmlFor="daylight-context">Add or correct context</label>
              <textarea
                id="daylight-context"
                value={contextDraft}
                onChange={(event) => setContextDraft(event.target.value)}
                maxLength={180}
                rows={4}
                spellCheck="false"
              />
              <div className={styles.contextFoot}>
                <span>{contextDraft.length} / 180</span>
                <button type="submit" disabled={!draftTrim || noteAdded}>{contextLabel}</button>
              </div>
              <p className={styles.contextNote}>Suggestions stay suggestions until you confirm them. Nothing is sent.</p>
            </form>
          </div>
        </div>
      </section>

      <section className={styles.report} id="finish-with-a-report" aria-labelledby="report-title">
        <div className={shared.shell}>
          <header className={`${styles.chapterHead} ${styles.reportHead}`} data-motion-reveal>
            <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
              <span className={`${shared.eyebrowDot} ${styles.limeDot}`} aria-hidden="true" />
              04 / Finish with a report
            </p>
            <h2 id="report-title">Finish with <em>a report.</em></h2>
            <p className={styles.chapterIntro}>
              The work you checked off and the context you added become a draft letter. Edit the summary, preview it as a document, and decide what happens next.
            </p>
          </header>

          <div className={styles.reportGrid} data-motion-reveal>
            <article className={styles.letterSheet} aria-label="Sample end-of-day draft">
              <div className={styles.airmail} aria-hidden="true" />
              <header className={styles.letterHead}>
                <div>
                  <span className={`${shared.mono} ${styles.letterKicker}`}>Sample EOD draft</span>
                  <h3>What I finished today</h3>
                  <p>Sample day · built from your local demo</p>
                </div>
                <div className={styles.stamp} aria-label="Draft stamp">
                  <svg viewBox="0 0 92 108" aria-hidden="true" focusable="false">
                    <rect x="5" y="5" width="82" height="98" fill="#fffdf4" stroke="#191b16" strokeWidth="1.2" strokeDasharray="3 3" />
                    <rect x="14" y="16" width="64" height="64" fill="#344fe4" />
                    <circle cx="46" cy="54" r="20" fill="#d2fc64" />
                    <path d="M16 68c17-16 28-22 42-30 7-4 13-8 18-12" fill="none" stroke="#ff643a" strokeWidth="4" />
                    {Array.from({ length: 8 }, (_, i) => (
                      <path key={i} d={`M18 ${82 + i * 2.4}h56`} stroke="#191b16" strokeWidth="1" opacity=".45" />
                    ))}
                  </svg>
                  <span>DRAFT</span>
                </div>
              </header>

              <div className={styles.letterBody}>
                <p className={styles.salutation}>Dear team,</p>
                <label className={styles.summaryLabel} htmlFor="daylight-summary">Editable summary</label>
                <textarea
                  id="daylight-summary"
                  className={styles.summaryInput}
                  value={reportSummary}
                  onChange={(event) => setSummaryDraft(event.target.value)}
                  rows={4}
                  aria-describedby="daylight-summary-hint"
                />
                <p id="daylight-summary-hint" className={styles.summaryHint}>
                  {summaryEdited ? "Edited by you. The preview reflects your words." : "Otto wrote a starting point from this sample; edit it freely."}
                </p>

                <section className={styles.letterSection}>
                  <h4><span>01</span> Completed</h4>
                  {completed.length ? (
                    <ul className={styles.doneList}>
                      {completed.map((task) => (
                        <li key={task.id}><span className={styles.limeCheck} aria-hidden="true">✓</span>{task.title}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.emptyLine}>No tasks marked complete yet. Check one off in the ledger above.</p>
                  )}
                </section>
                <section className={styles.letterSection}>
                  <h4><span>02</span> Context from you</h4>
                  {amendment ? <p className={styles.contextLine}>{amendment}</p> : <p className={styles.emptyLine}>Anything you add in the check-in above lands here.</p>}
                </section>
                <section className={styles.letterSection}>
                  <h4><span>03</span> Looking ahead</h4>
                  <p className={styles.nextLine}>{buildReportNext(tasks)}</p>
                </section>
              </div>

              <footer className={styles.letterFoot}>
                <p><span className={styles.liveDot} aria-hidden="true" /> Sample draft · local only · Nothing is sent</p>
                <button ref={previewTrigger} type="button" className={styles.previewButton} onClick={openPreview}>
                  Preview the letter <span aria-hidden="true">↗</span>
                </button>
              </footer>
            </article>

            <aside className={styles.reportAside} data-scroll-parallax data-scroll-from="2" data-scroll-to="-3">
              <div className={styles.reportNote}>
                <span className={shared.mono}>The last word is yours</span>
                <h3>Otto drafts.<br /><em>You decide.</em></h3>
                <p>Completed tasks and your context are starting points. Edit the summary, preview the letter and send only when you choose.</p>
              </div>
              <div className={styles.reportActions}>
                <p className={styles.statusLine} role="status" aria-live="polite">
                  {notice} · {completed.length} of {tasks.length} done · Nothing leaves this page.
                </p>
                <button type="button" className={styles.resetButton} onClick={resetDemo}>
                  Reset sample day <span aria-hidden="true">↺</span>
                </button>
              </div>
              <p className={styles.reportProvenance}>Sample data only · no workspace connection</p>
            </aside>
          </div>
        </div>

        <dialog
          ref={dialog}
          className={styles.reportDialog}
          aria-labelledby="report-preview-title"
          onClick={onDialogClick}
        >
          <article className={styles.previewSheet}>
            <button type="button" className={styles.dialogClose} onClick={closePreview} aria-label="Close report preview">×</button>
            <div className={styles.airmail} aria-hidden="true" />
            <header className={styles.previewHead}>
              <span className={shared.mono}>Sample draft · only on this page</span>
              <h2 id="report-preview-title">Dear team,</h2>
              <p>Sample day · prepared from your local demo</p>
            </header>
            <p className={styles.previewSummary}>{reportSummary}</p>
            <div className={styles.previewBlocks}>
              <section>
                <h3>Completed</h3>
                {completed.length ? (
                  <ul className={styles.doneList}>
                    {completed.map((task) => <li key={task.id}><span className={styles.limeCheck} aria-hidden="true">✓</span>{task.title}</li>)}
                  </ul>
                ) : <p className={styles.emptyLine}>No tasks marked complete yet.</p>}
              </section>
              <section>
                <h3>Context from you</h3>
                {amendment ? <p className={styles.contextLine}>{amendment}</p> : <p className={styles.emptyLine}>No extra context added in this sample.</p>}
              </section>
              <section>
                <h3>Looking ahead</h3>
                <p className={styles.nextLine}>{buildReportNext(tasks)}</p>
              </section>
            </div>
            <footer className={styles.previewFoot}>
              <p>Sample draft · local only · <strong>Nothing is sent.</strong></p>
              <button type="button" className={styles.previewButton} onClick={closePreview}>Back to the desk <span aria-hidden="true">↩</span></button>
            </footer>
          </article>
        </dialog>
      </section>
    </>
  );
}
