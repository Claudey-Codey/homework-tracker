import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import {
  assignmentDisplayTitle,
  db,
  deleteAssignment,
  deleteExam,
  examScore,
  isHomework,
  isPdf,
  type Assignment,
  type Exam,
  type ImageAttachment,
  type Subject,
} from "../../db";
import { formatMonthDay, formatTime } from "../../support/dates";
import { examDateColor, scoreColor } from "../../support/due";
import { noSubjectHex } from "../../support/theme";
import { ContentUnavailable } from "../../ui/ContentUnavailable";
import { GlassButton } from "../../ui/GlassButton";
import { emptyIconProps, GraduationCapIcon, NoteIcon, PdfIcon, PhotoIcon, PlusIcon, TrashIcon } from "../../ui/icons";
import { List, Section } from "../../ui/List";
import { Screen } from "../../ui/NavStack";
import { Sheet } from "../../ui/Sheet";
import { SwipeRow } from "../../ui/SwipeRow";
import { useSubjectMap } from "../useSubjects";
import { AssignmentForm } from "../assignments/AssignmentForm";
import { ExamForm } from "./ExamForm";

export function ExamsView() {
  const exams = useLiveQuery(() => db.exams.orderBy("date").toArray(), [], undefined);
  const subjects = useSubjectMap();
  const [showingAdd, setShowingAdd] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);

  /// Assignments that got a score sit here among the exams, so every mark
  /// is in one list. Homework has no score, so it never shows up.
  const scored = useLiveQuery(
    () => db.assignments.filter((a) => a.score !== undefined && !isHomework(a)).toArray(),
    [],
    undefined,
  );

  /// Exams and scored assignments together, in date order.
  const items: Item[] | undefined =
    exams && scored
      ? [
          ...exams.map((exam): Item => ({ kind: "exam", exam, date: exam.date })),
          ...scored.map((assignment): Item => ({ kind: "assignment", assignment, date: assignment.dueDate })),
        ].sort((a, b) => a.date - b.date)
      : undefined;

  const isEmpty = items !== undefined && items.length === 0;

  return (
    <Screen
      title="Exams"
      large
      plain={isEmpty}
      trailing={
        <GlassButton onClick={() => setShowingAdd(true)} label="Add Exam">
          <PlusIcon size={24} strokeWidth={2} />
        </GlassButton>
      }
      overlay={
        isEmpty && (
          <ContentUnavailable
            icon={<GraduationCapIcon {...emptyIconProps} />}
            title="No Exams"
            description="Tap + to add an exam, its date, and what to study."
          />
        )
      }
    >
      {!isEmpty && (
        <List>
          <Section separatorInset={33}>
            {(items ?? []).map((item) =>
              item.kind === "exam" ? (
                <SwipeRow
                  key={item.exam.id}
                  onClick={() => setEditing(item.exam)}
                  trailing={[
                    {
                      label: "Delete",
                      icon: <TrashIcon size={20} />,
                      color: "var(--red)",
                      onAction: () => void deleteExam(item.exam.id),
                    },
                  ]}
                >
                  <ExamRow
                    exam={item.exam}
                    subject={item.exam.subjectId ? subjects.get(item.exam.subjectId) : undefined}
                  />
                </SwipeRow>
              ) : (
                <SwipeRow
                  key={item.assignment.id}
                  onClick={() => setEditingAssignment(item.assignment)}
                  trailing={[
                    {
                      label: "Delete",
                      icon: <TrashIcon size={20} />,
                      color: "var(--red)",
                      onAction: () => void deleteAssignment(item.assignment.id),
                    },
                  ]}
                >
                  <ScoredAssignmentRow
                    assignment={item.assignment}
                    subject={item.assignment.subjectId ? subjects.get(item.assignment.subjectId) : undefined}
                  />
                </SwipeRow>
              ),
            )}
          </Section>
        </List>
      )}

      <Sheet item={showingAdd} onClose={() => setShowingAdd(false)}>
        {() => <ExamForm />}
      </Sheet>
      <Sheet item={editing} onClose={() => setEditing(null)}>
        {(exam) => <ExamForm exam={exam} />}
      </Sheet>
      <Sheet item={editingAssignment} onClose={() => setEditingAssignment(null)}>
        {(assignment) => <AssignmentForm assignment={assignment} />}
      </Sheet>
    </Screen>
  );
}

type Item =
  | { kind: "exam"; exam: Exam; date: number }
  | { kind: "assignment"; assignment: Assignment; date: number };

function ExamRow({ exam, subject }: { exam: Exam; subject?: Subject }) {
  return (
    <ScoreBoardRow
      title={exam.title || subject?.name || "Exam"}
      detail={subject && exam.title ? subject.name : undefined}
      subject={subject}
      noteCount={exam.notes.length}
      files={exam.images ?? []}
      score={examScore(exam)}
      date={exam.date}
      hasTime={exam.hasTime}
    />
  );
}

/// An assignment with a score, shown among the exams. The line under its
/// title says it's an assignment, so it isn't taken for an exam.
function ScoredAssignmentRow({ assignment, subject }: { assignment: Assignment; subject?: Subject }) {
  return (
    <ScoreBoardRow
      title={assignmentDisplayTitle(assignment, subject)}
      detail={subject ? `Assignment · ${subject.name}` : "Assignment"}
      subject={subject}
      noteCount={assignment.notes?.length ?? 0}
      files={assignment.images ?? []}
      score={assignment.score ?? null}
      date={assignment.dueDate}
      hasTime={assignment.hasTime}
    />
  );
}

/// One row of the Exams list: the subject's colour bar, the title, what's
/// attached as counts, the score, and the date.
function ScoreBoardRow({
  title,
  detail,
  subject,
  noteCount,
  files,
  score,
  date,
  hasTime,
}: {
  title: string;
  /// The caption under the title, if any.
  detail?: string;
  subject?: Subject;
  noteCount: number;
  files: ImageAttachment[];
  score: number | null;
  date: number;
  hasTime: boolean;
}) {
  const accent = subject?.colorHex ?? noSubjectHex;
  const pdfCount = files.filter(isPdf).length;
  const imageCount = files.length - pdfCount;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "10px 0" }}>
      <span style={{ width: 5, height: 40, borderRadius: 3, background: accent, flexShrink: 0 }} />

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="headline" dir="auto">{title}</span>

        {detail && (
          <span className="caption secondary" dir="auto">{detail}</span>
        )}
        {/* What's attached, as counts, the same as on an assignment's row. */}
        {(noteCount > 0 || imageCount > 0 || pdfCount > 0) && (
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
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

      {/* On the right, coloured by how well it went, and a perfect 100 in a
          light green box. Only once there's a score: an exam without one
          shows nothing here. */}
      {score !== null && (
        <span
          className={score === 100 ? "score-mark perfect" : "score-mark"}
          style={{ color: scoreColor(score) }}
          aria-label={`Score: ${score} out of 100`}
        >
          {score}
        </span>
      )}

      {/* A fixed width, so the scores line up from row to row whatever
          the date's width. */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, minWidth: 58, flexShrink: 0 }}>
        <span className="subheadline" style={{ fontWeight: 600, color: examDateColor(date, score !== null) }}>
          {formatMonthDay(date)}
        </span>
        {hasTime && <span className="caption2 secondary">{formatTime(date)}</span>}
      </div>
    </div>
  );
}
