import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { assignmentDisplayTitle, db, deleteAssignment, type Assignment, type AssignmentKind } from "../../db";
import { sendToCompleted, setCompletedOpener } from "../../support/completion";
import { dueSection, dueSections } from "../../support/due";
import { ContentUnavailable } from "../../ui/ContentUnavailable";
import { GlassButton } from "../../ui/GlassButton";
import { CheckIcon, ChecklistIcon, emptyIconProps, PlusIcon, TrashIcon, UndoIcon } from "../../ui/icons";
import { keys, useSetting } from "../../support/settings";
import { List, Section, sectionFoldDuration } from "../../ui/List";
import { Screen } from "../../ui/NavStack";
import { Segmented } from "../../ui/Pickers";
import { Sheet } from "../../ui/Sheet";
import { SwipeRow } from "../../ui/SwipeRow";
import { useSubjectMap } from "../useSubjects";
import { AssignmentForm } from "./AssignmentForm";
import { AssignmentRow } from "./AssignmentRow";

type Filter = "all" | AssignmentKind;

/// How long a folded Completed stays open after a ticked row's stamp lands,
/// so you see it there before it folds away again.
const peekHold = 900;
/// If the ticked row never shows up in Completed (a search or filter hides
/// it), Completed folds again after this long anyway.
const peekLimit = 4000;

const filterOptions: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "homework", label: "Homework" },
  { value: "assignment", label: "Assignments" },
];

/// The assignments dashboard: everything you have to hand in, homework and
/// assignments together, grouped by urgency. The filter narrows it to one kind.
export function AssignmentsView() {
  const assignments = useLiveQuery(() => db.assignments.orderBy("dueDate").toArray(), [], undefined);
  const subjects = useSubjectMap();
  const [showingAdd, setShowingAdd] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [showCompleted, setShowCompleted] = useSetting(keys.showCompletedAssignments, false);
  /// Completed opened just for a ticked row to land in, while it's folded.
  const [peeking, setPeeking] = useState(false);
  const peek = useRef({ holds: 0, timer: undefined as number | undefined, pinned: false, shown: false, hasRows: false });

  const query = search.trim().toLocaleLowerCase();
  const filtered = (assignments ?? []).filter((assignment) => {
    if (filter !== "all" && (assignment.kind ?? "assignment") !== filter) return false;
    if (!query) return true;
    const subject = assignment.subjectId ? subjects.get(assignment.subjectId) : undefined;
    return [assignmentDisplayTitle(assignment, subject), subject?.name ?? "", assignment.description ?? ""].some(
      (text) => text.toLocaleLowerCase().includes(query),
    );
  });

  const isEmpty = assignments !== undefined && assignments.length === 0;
  /// While searching, Completed always shows, so no match is hidden.
  const completedExpanded = showCompleted || peeking || query !== "";
  peek.current.pinned = showCompleted || query !== "";
  peek.current.shown = completedExpanded;
  peek.current.hasRows = filtered.some((assignment) => assignment.isDone);

  // Ticking a row while Completed is folded opens it, lets the row land and
  // its stamp slam, then folds it again. Rows ticked close together share
  // one opening: it folds after the last one lands.
  useEffect(() => {
    const state = peek.current;
    setCompletedOpener(async () => {
      if (state.pinned) return () => {};
      const opening = !state.shown && state.hasRows;
      state.holds += 1;
      window.clearTimeout(state.timer);
      setPeeking(true);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        window.clearTimeout(limit);
        state.holds -= 1;
        if (state.holds === 0) state.timer = window.setTimeout(() => setPeeking(false), peekHold);
      };
      const limit = window.setTimeout(release, peekLimit);
      if (opening) await new Promise((resolve) => window.setTimeout(resolve, sectionFoldDuration));
      return release;
    });
    return () => {
      setCompletedOpener(undefined);
      window.clearTimeout(state.timer);
    };
  }, []);

  const toggleCompleted = () => {
    // Tapping the header while it's open for a landing takes over from the peek.
    window.clearTimeout(peek.current.timer);
    setPeeking(false);
    setShowCompleted(!completedExpanded);
  };

  return (
    <Screen
      title="Assignments"
      large
      plain={isEmpty}
      search={isEmpty ? undefined : { value: search, onChange: setSearch }}
      trailing={
        <GlassButton onClick={() => setShowingAdd(true)} label="Add">
          <PlusIcon size={24} strokeWidth={2} />
        </GlassButton>
      }
      overlay={
        isEmpty && (
          <ContentUnavailable
            icon={<ChecklistIcon {...emptyIconProps} />}
            title="No Assignments"
            description="Tap + to add your first assignment."
          />
        )
      }
    >
      <List>
        {!isEmpty && (
          <div className="list-filter">
            <Segmented label="Show" value={filter} options={filterOptions} onChange={setFilter} />
          </div>
        )}
        {!isEmpty && filter !== "all" && !query && filtered.length === 0 && (
          <p className="section-footer" style={{ textAlign: "center", paddingTop: 24 }}>
            {filter === "homework" ? "No homework. Tap + to add some." : "No assignments. Tap + to add one."}
          </p>
        )}
        {dueSections.map((section) => {
          const items = filtered.filter((assignment) => dueSection(assignment) === section.id);
          if (items.length === 0) return null;
          return (
            <Section
              key={section.id}
              header={section.title}
              separatorInset={56}
              {...(section.id === "done" && query === ""
                ? {
                    isExpanded: completedExpanded,
                    onToggle: toggleCompleted,
                    collapsedDetail: <span>{items.length}</span>,
                  }
                : {})}
            >
              {items.map((assignment) => (
                <SwipeRow
                  key={assignment.id}
                  onClick={() => setEditing(assignment)}
                  leading={[
                    {
                      label: assignment.isDone ? "Undo" : "Done",
                      icon: assignment.isDone ? <UndoIcon size={20} /> : <CheckIcon size={22} />,
                      color: assignment.isDone ? "var(--gray)" : "var(--green)",
                      onAction: async () => {
                        // Swiping Done skips the slide, but the row still gets
                        // its stamp when it lands in Completed.
                        if (!assignment.isDone) await sendToCompleted(assignment.id);
                        await db.assignments.update(assignment.id, { isDone: !assignment.isDone });
                      },
                    },
                  ]}
                  trailing={[
                    {
                      label: "Delete",
                      icon: <TrashIcon size={20} />,
                      color: "var(--red)",
                      onAction: () => void deleteAssignment(assignment.id),
                    },
                  ]}
                >
                  <AssignmentRow
                    assignment={assignment}
                    subject={assignment.subjectId ? subjects.get(assignment.subjectId) : undefined}
                  />
                </SwipeRow>
              ))}
            </Section>
          );
        })}
      </List>

      <Sheet item={showingAdd} onClose={() => setShowingAdd(false)}>
        {() => <AssignmentForm initialKind={filter === "assignment" ? "assignment" : "homework"} />}
      </Sheet>
      <Sheet item={editing} onClose={() => setEditing(null)}>
        {(assignment) => <AssignmentForm assignment={assignment} />}
      </Sheet>
    </Screen>
  );
}
