import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { assignmentDisplayTitle, db, deleteAssignment, type Assignment, type AssignmentKind } from "../../db";
import { markArrival } from "../../support/completion";
import { dueSection, dueSections } from "../../support/due";
import { ContentUnavailable } from "../../ui/ContentUnavailable";
import { GlassButton } from "../../ui/GlassButton";
import { CheckIcon, ChecklistIcon, emptyIconProps, PlusIcon, TrashIcon, UndoIcon } from "../../ui/icons";
import { List, Section } from "../../ui/List";
import { Screen } from "../../ui/NavStack";
import { Segmented } from "../../ui/Pickers";
import { Sheet } from "../../ui/Sheet";
import { SwipeRow } from "../../ui/SwipeRow";
import { useSubjectMap } from "../useSubjects";
import { AssignmentForm } from "./AssignmentForm";
import { AssignmentRow } from "./AssignmentRow";

type Filter = "all" | AssignmentKind;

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
            <Section key={section.id} header={section.title} separatorInset={56}>
              {items.map((assignment) => (
                <SwipeRow
                  key={assignment.id}
                  onClick={() => setEditing(assignment)}
                  leading={[
                    {
                      label: assignment.isDone ? "Undo" : "Done",
                      icon: assignment.isDone ? <UndoIcon size={20} /> : <CheckIcon size={22} />,
                      color: assignment.isDone ? "var(--gray)" : "var(--green)",
                      onAction: () => {
                        // Swiping Done skips the slide, but the row still gets
                        // its stamp when it lands in Completed.
                        if (!assignment.isDone) markArrival(assignment.id);
                        void db.assignments.update(assignment.id, { isDone: !assignment.isDone });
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
