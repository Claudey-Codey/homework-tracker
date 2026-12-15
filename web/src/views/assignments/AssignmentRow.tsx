import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { assignmentDisplayTitle, db, isHomework, isPdf, type Assignment, type Subject } from "../../db";
import {
  arrive,
  cancelOpenCompleted,
  isArriving,
  openCompletedFor,
  peelStamp,
  prefersReducedMotion,
  sendAway,
  sendToCompleted,
  slamStamp,
  takeArrival,
} from "../../support/completion";
import { formatMonthDay, formatTime, formatWeekdayMonthDay } from "../../support/dates";
import { countdown, homeworkDueLabel, scoreColor, urgencyColor } from "../../support/due";
import { stamped } from "../../support/feedback";
import { noSubjectHex, withAlpha } from "../../support/theme";
import { CheckBox } from "../../ui/CheckBox";
import { NoteIcon, PdfIcon, PhotoIcon } from "../../ui/icons";

/// How long a ticked row shows its tick before it slides off to Completed.
/// Tapping again within this time takes the tick back.
const sendDelay = 650;

export function AssignmentRow({
  assignment,
  subject,
}: {
  assignment: Assignment;
  subject?: Subject;
}) {
  const accent = subject?.colorHex ?? noSubjectHex;
  const homework = isHomework(assignment);
  const title = assignmentDisplayTitle(assignment, subject);
  const steps = assignment.checklist;
  const doneSteps = steps.filter((item) => item.isDone).length;
  const nextStep = steps.find((item) => !item.isDone);
  const noteCount = assignment.notes?.length ?? 0;
  const pdfCount = assignment.images?.filter(isPdf).length ?? 0;
  const imageCount = (assignment.images?.length ?? 0) - pdfCount;

  const rowRef = useRef<HTMLDivElement>(null);
  const stampRef = useRef<HTMLSpanElement>(null);
  const sendTimer = useRef<number | undefined>(undefined);
  /// Ticked, but not yet written: the row is about to slide away.
  const [leaving, setLeaving] = useState(false);
  /// Sliding away, or peeling its stamp off: taps wait until it's done.
  const [busy, setBusy] = useState(false);
  /// Unticked, while the stamp peels off before the change is written.
  const [undoing, setUndoing] = useState(false);
  /// A row that has just been sent here waits for its stamp to slam down.
  const [arriving] = useState(() => assignment.isDone && isArriving(assignment.id));
  const [stamp, setStamp] = useState<"waiting" | "slam" | "shown">(arriving ? "waiting" : "shown");
  /// Lets a folded Completed, opened for this row's landing, shut again.
  const release = useRef<(() => void) | undefined>(undefined);

  const done = leaving || (assignment.isDone && !undoing);

  // Once, on mount: grow into Completed, then call for the stamp.
  useEffect(() => {
    if (!arriving) return;
    release.current ??= takeArrival(assignment.id);
    const cell = rowRef.current?.closest<HTMLElement>(".swipe");
    if (!cell || prefersReducedMotion()) {
      setStamp("shown");
      release.current();
      return;
    }
    let cancelled = false;
    const grow = arrive(cell);
    const land = () => {
      if (!cancelled) setStamp("slam");
    };
    grow.finished.then(land, land);
    return () => {
      cancelled = true;
      grow.cancel();
    };
  }, []);

  // Before paint, so the stamp never shows at rest before it drops.
  useLayoutEffect(() => {
    if (stamp !== "slam") return;
    if (!stampRef.current || !rowRef.current) {
      setStamp("shown");
      return;
    }
    const cancel = slamStamp(stampRef.current, rowRef.current, stamped);
    const settle = window.setTimeout(() => {
      setStamp("shown");
      release.current?.();
    }, 360);
    return () => {
      window.clearTimeout(settle);
      cancel();
    };
  }, [stamp]);

  const send = async () => {
    setBusy(true);
    const cell = rowRef.current?.closest<HTMLElement>(".swipe");
    if (cell?.isConnected && !prefersReducedMotion()) {
      try {
        await sendAway(cell);
      } catch {
        // Interrupted (the tab closed mid-slide): save the tick anyway.
      }
    }
    await sendToCompleted(assignment.id);
    await db.assignments.update(assignment.id, { isDone: true });
  };

  const untick = async () => {
    setUndoing(true);
    if (stampRef.current && !prefersReducedMotion()) {
      setBusy(true);
      await peelStamp(stampRef.current).catch(() => undefined);
    }
    await db.assignments.update(assignment.id, { isDone: false });
  };

  const toggle = () => {
    if (leaving) {
      window.clearTimeout(sendTimer.current);
      cancelOpenCompleted(assignment.id);
      setLeaving(false);
      return false;
    }
    if (assignment.isDone) {
      void untick();
      return false;
    }
    setLeaving(true);
    openCompletedFor(assignment.id);
    sendTimer.current = window.setTimeout(() => void send(), prefersReducedMotion() ? 0 : sendDelay);
    // Finishing a whole assignment is the bigger moment, so it always gets
    // the fuller cue.
    return true;
  };

  const stampMark = assignment.isDone && stamp !== "waiting" && (
    <span
      ref={stampRef}
      className={!homework && assignment.score !== undefined ? "done-stamp beside-score" : "done-stamp"}
      aria-hidden="true"
    >
      DONE
    </span>
  );

  // Homework: short and light. A plain circle, the subject's name as the
  // title, the description on one line under it, and the due date in words.
  if (homework) {
    const description = assignment.description?.split("\n").find((line) => line.trim() !== "")?.trim();
    return (
      <div
        ref={rowRef}
        style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "10px 0" }}
      >
        <span style={{ width: 28, display: "flex", justifyContent: "center" }}>
          <CheckBox isOn={done} tint={accent} burst disabled={busy || undoing} toggle={toggle} />
        </span>

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <span
            className="line-clamp-1"
            style={{
              textDecoration: done ? "line-through" : undefined,
              color: done ? "var(--label-2)" : undefined,
            }}
          >
            {subject && (
              <span
                aria-hidden="true"
                style={{
                  display: "inline-block",
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: accent,
                  marginInlineEnd: 7,
                  verticalAlign: "middle",
                  position: "relative",
                  top: -1,
                }}
              />
            )}
            <span dir="auto">{title}</span>
          </span>
          {description && (
            <span className="footnote secondary line-clamp-1" dir="auto">
              {description}
            </span>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
          <span className="subheadline" style={{ color: urgencyColor(assignment.dueDate, done) }}>
            {homeworkDueLabel(assignment.dueDate, done)}
          </span>
          {assignment.hasTime && <span className="caption2 secondary">{formatTime(assignment.dueDate)}</span>}
        </div>

        {stampMark}
      </div>
    );
  }

  // An assignment: its steps fill a ring around the checkbox, the next step
  // is spelled out, and the right counts down the days.
  const left = countdown(assignment.dueDate);
  const dueColor = urgencyColor(assignment.dueDate, done);

  return (
    <div
      ref={rowRef}
      style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 0" }}
    >
      <span style={{ width: 28, display: "flex", justifyContent: "center" }}>
        <CheckBox
          isOn={done}
          tint={accent}
          burst
          progress={steps.length > 0 ? doneSteps / steps.length : 0}
          disabled={busy || undoing}
          toggle={toggle}
        />
      </span>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <span
          className="headline"
          dir="auto"
          style={{
            textDecoration: done ? "line-through" : undefined,
            color: done ? "var(--label-2)" : undefined,
            overflowWrap: "anywhere",
          }}
        >
          {title}
        </span>

        <span className="caption secondary" style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {subject && (
            <span
              dir="auto"
              style={{ padding: "2px 8px", borderRadius: 999, background: withAlpha(accent, 0.18), color: accent }}
            >
              {subject.name}
            </span>
          )}
          <span>
            {formatWeekdayMonthDay(assignment.dueDate)}
            {assignment.hasTime && `, ${formatTime(assignment.dueDate)}`}
          </span>
          {noteCount > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <NoteIcon size={13} strokeWidth={2.2} />
              {noteCount}
            </span>
          )}
          {imageCount > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <PhotoIcon size={13} strokeWidth={2.2} />
              {imageCount}
            </span>
          )}
          {pdfCount > 0 && (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <PdfIcon size={13} strokeWidth={2.2} />
              {pdfCount}
            </span>
          )}
        </span>

        {!done && (
          <span className="footnote secondary line-clamp-1" dir="auto">
            {steps.length === 0 ? (
              "No steps yet"
            ) : nextStep ? (
              <>
                <span style={{ color: "var(--label)", fontWeight: 500 }}>
                  {doneSteps} of {steps.length}
                </span>
                {" · Next: "}
                {nextStep.text}
              </>
            ) : (
              `All ${steps.length} steps done`
            )}
          </span>
        )}
      </div>

      {/* The score, as on an exam's row: coloured by how well it went, and
          a perfect 100 in a light green box. */}
      {assignment.score !== undefined && (
        <span
          className={assignment.score === 100 ? "score-mark perfect" : "score-mark"}
          style={{ color: scoreColor(assignment.score) }}
          aria-label={`Score: ${assignment.score} out of 100`}
        >
          {assignment.score}
        </span>
      )}

      {done ? (
        <span className="subheadline" style={{ color: "var(--label-2)", flexShrink: 0 }}>
          {formatMonthDay(assignment.dueDate)}
        </span>
      ) : (
        <div
          style={{ width: 50, display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, color: dueColor }}
          aria-label={left.count === null ? "Due today" : `${left.count} ${left.unit}`}
        >
          {left.count !== null && (
            <span style={{ fontSize: 24, fontWeight: 700, lineHeight: "26px", fontVariantNumeric: "tabular-nums" }}>
              {left.count}
            </span>
          )}
          <span
            style={{
              fontSize: left.count === null ? 15 : 11,
              fontWeight: left.count === null ? 600 : 500,
              color: dueColor === "var(--label)" ? "var(--label-2)" : undefined,
              whiteSpace: "nowrap",
            }}
          >
            {left.unit}
          </span>
        </div>
      )}

      {stampMark}
    </div>
  );
}
