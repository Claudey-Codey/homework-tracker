import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { db, isPdf, type Assignment, type Subject } from "../../db";
import {
  arrive,
  forgetArrival,
  isArriving,
  markArrival,
  peelStamp,
  prefersReducedMotion,
  sendAway,
  slamStamp,
} from "../../support/completion";
import { formatMonthDay, formatTime } from "../../support/dates";
import { urgencyColor } from "../../support/due";
import { stamped } from "../../support/feedback";
import { noSubjectHex, withAlpha } from "../../support/theme";
import { CheckBox } from "../../ui/CheckBox";
import { ChecklistIcon, NoteIcon, PdfIcon, PhotoIcon } from "../../ui/icons";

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
  const doneSteps = assignment.checklist.filter((item) => item.isDone).length;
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

  const done = leaving || (assignment.isDone && !undoing);

  // Once, on mount: grow into Completed, then call for the stamp.
  useEffect(() => {
    if (!arriving) return;
    forgetArrival(assignment.id);
    const cell = rowRef.current?.closest<HTMLElement>(".swipe");
    if (!cell || prefersReducedMotion()) {
      setStamp("shown");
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
    const settle = window.setTimeout(() => setStamp("shown"), 360);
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
    markArrival(assignment.id);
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
      setLeaving(false);
      return false;
    }
    if (assignment.isDone) {
      void untick();
      return false;
    }
    setLeaving(true);
    sendTimer.current = window.setTimeout(() => void send(), prefersReducedMotion() ? 0 : sendDelay);
    // Finishing a whole assignment is the bigger moment, so it always gets
    // the fuller cue.
    return true;
  };

  return (
    <div
      ref={rowRef}
      style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "10px 0" }}
    >
      <span style={{ width: 28, display: "flex", justifyContent: "center" }}>
        <CheckBox isOn={done} tint={accent} burst disabled={busy || undoing} toggle={toggle} />
      </span>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <span
          dir="auto"
          style={{
            textDecoration: done ? "line-through" : undefined,
            color: done ? "var(--label-2)" : undefined,
            overflowWrap: "anywhere",
          }}
        >
          {assignment.title}
        </span>

        {(subject || assignment.checklist.length > 0 || noteCount > 0 || imageCount > 0 || pdfCount > 0) && (
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {subject && (
              <span
                className="caption"
                dir="auto"
                style={{
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: withAlpha(accent, 0.18),
                  color: accent,
                }}
              >
                {subject.name}
              </span>
            )}
            {assignment.checklist.length > 0 && (
              <span className="caption secondary" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <ChecklistIcon size={13} strokeWidth={2.2} />
                {doneSteps}/{assignment.checklist.length}
              </span>
            )}
            {noteCount > 0 && (
              <span className="caption secondary" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <NoteIcon size={13} strokeWidth={2.2} />
                {noteCount}
              </span>
            )}
            {imageCount > 0 && (
              <span className="caption secondary" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <PhotoIcon size={13} strokeWidth={2.2} />
                {imageCount}
              </span>
            )}
            {pdfCount > 0 && (
              <span className="caption secondary" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <PdfIcon size={13} strokeWidth={2.2} />
                {pdfCount}
              </span>
            )}
          </span>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
        <span className="subheadline" style={{ color: urgencyColor(assignment.dueDate, done) }}>
          {formatMonthDay(assignment.dueDate)}
        </span>
        {assignment.hasTime && (
          <span className="caption2 secondary">{formatTime(assignment.dueDate)}</span>
        )}
      </div>

      {assignment.isDone && stamp !== "waiting" && (
        <span ref={stampRef} className="done-stamp" aria-hidden="true">
          DONE
        </span>
      )}
    </div>
  );
}
