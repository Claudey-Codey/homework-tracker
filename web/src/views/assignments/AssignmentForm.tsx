import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { db, type Assignment, type AssignmentKind, type ChecklistItem, type Reminder } from "../../db";
import { defaultDueDate, endOfDay } from "../../support/dates";
import { newId } from "../../support/id";
import { useKeepDraft, useRestoredDraft } from "../../support/formDraft";
import { commitImages, type DraftImage } from "../../support/images";
import { CheckBox } from "../../ui/CheckBox";
import { GlassButton } from "../../ui/GlassButton";
import { PlusCircleFillIcon, TrashIcon } from "../../ui/icons";
import { List, Row, Section } from "../../ui/List";
import { DateRow, MenuPickerRow, Segmented, TimeRow } from "../../ui/Pickers";
import { SheetBody, SheetNav, useDismiss } from "../../ui/Sheet";
import { SwipeRow } from "../../ui/SwipeRow";
import { ToggleRow } from "../../ui/Toggle";
import { finalizeNotes, NotesSection, type DraftNote } from "../NotesSection";
import { ReminderSection } from "../ReminderEditor";
import { RestoredDraftBanner } from "../RestoredDraftBanner";
import { ScoreSection } from "../ScoreSection";
import { subjectOptions, useSubjects } from "../useSubjects";
import { TextArea, TextField } from "../../ui/TextField";

const isBlank = (text: string) => text.trim() === "";

/// Everything a new assignment's form holds, kept for a few seconds after it
/// closes unsaved (see `formDraft.ts`).
type AssignmentDraft = {
  kind: AssignmentKind;
  title: string;
  description: string;
  dueDate: Date;
  hasTime: boolean;
  subjectId: string;
  reminders: Reminder[];
  checklist: ChecklistItem[];
  newStep: string;
  notes: DraftNote[];
  images: DraftImage[];
  /// The score's digits, "" for none.
  score: string;
};

const draftKey = "new-assignment";

const kindOptions: { value: AssignmentKind; label: string }[] = [
  { value: "homework", label: "Homework" },
  { value: "assignment", label: "Assignment" },
];

/// Add or edit homework or an assignment. Presented as a sheet.
///
/// Everything is held as drafts in local state and only written on Save, so
/// Cancel really cancels. Reset starts a restored new form over by mounting
/// a fresh one.
///
/// `initialKind` is the type a new form starts on: the one the list is
/// filtered to, or homework.
export function AssignmentForm({
  assignment,
  initialKind = "homework",
}: {
  assignment?: Assignment;
  initialKind?: AssignmentKind;
}) {
  const [generation, setGeneration] = useState(0);
  return (
    <AssignmentFormBody
      key={generation}
      assignment={assignment}
      initialKind={initialKind}
      onReset={() => setGeneration((n) => n + 1)}
    />
  );
}

function AssignmentFormBody({
  assignment,
  initialKind,
  onReset,
}: {
  assignment?: Assignment;
  initialKind: AssignmentKind;
  onReset: () => void;
}) {
  const dismiss = useDismiss();
  const subjects = useSubjects();
  const draft = useRestoredDraft<AssignmentDraft>(draftKey, !assignment);

  const [kind, setKind] = useState<AssignmentKind>(
    draft?.kind ?? (assignment ? assignment.kind ?? "assignment" : initialKind),
  );
  const [title, setTitle] = useState(draft?.title ?? assignment?.title ?? "");
  const [description, setDescription] = useState(draft?.description ?? assignment?.description ?? "");
  const [dueDate, setDueDate] = useState(
    () => draft?.dueDate ?? (assignment ? new Date(assignment.dueDate) : defaultDueDate()),
  );
  const [hasTime, setHasTime] = useState(draft?.hasTime ?? assignment?.hasTime ?? false);
  const [subjectId, setSubjectId] = useState(draft?.subjectId ?? assignment?.subjectId ?? "");
  const [reminders, setReminders] = useState<Reminder[]>(draft?.reminders ?? assignment?.reminders ?? []);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(draft?.checklist ?? assignment?.checklist ?? []);
  const [newStep, setNewStep] = useState(draft?.newStep ?? "");
  const [notes, setNotes] = useState<DraftNote[]>(draft?.notes ?? assignment?.notes ?? []);
  const [images, setImages] = useState<DraftImage[]>(draft?.images ?? assignment?.images ?? []);
  const [score, setScore] = useState(
    () => draft?.score ?? (assignment?.score === undefined ? "" : String(assignment.score)),
  );

  const { showReset, discard } = useKeepDraft<AssignmentDraft>({
    key: draftKey,
    enabled: !assignment,
    restored: draft,
    values: { kind, title, description, dueDate, hasTime, subjectId, reminders, checklist, newStep, notes, images, score },
    // The type alone isn't something entered: + picks it from the filter.
    isEmpty:
      isBlank(title) &&
      isBlank(description) &&
      subjectId === "" &&
      !hasTime &&
      dueDate.getTime() === defaultDueDate().getTime() &&
      reminders.length === 0 &&
      checklist.every((item) => isBlank(item.text)) &&
      isBlank(newStep) &&
      notes.length === 0 &&
      images.length === 0 &&
      score === "",
  });

  const reset = () => {
    discard();
    onReset();
  };

  /// Step inputs by id, so Return can move the cursor down the list.
  const stepInputs = useRef(new Map<string, HTMLInputElement>());
  const newStepInput = useRef<HTMLInputElement>(null);

  const trimmedTitle = title.trim();
  const isHomework = kind === "homework";
  const subjectName = subjects.find((subject) => subject.id === subjectId)?.name;
  /// An assignment needs its title. Homework has none, so it needs a subject
  /// or a description to be anything at all.
  const canSave = isHomework ? subjectId !== "" || !isBlank(description) : trimmedTitle !== "";

  /// Blank rows are scratch space while typing — they never count or save.
  const filledSteps = checklist.filter((item) => !isBlank(item.text));

  /// Applies a checklist change and moves the cursor into step `id` in the
  /// same tick. The change is flushed first so a newly inserted row exists to
  /// receive focus, and focusing synchronously — still inside the key press —
  /// is what lets iOS keep the keyboard up rather than closing it.
  const changeAndFocus = (change: (items: ChecklistItem[]) => ChecklistItem[], id: string) => {
    flushSync(() => setChecklist(change));
    stepInputs.current.get(id)?.focus();
  };

  const updateStep = (id: string, change: Partial<ChecklistItem>) => {
    setChecklist((items) => items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  };

  /// Return inside a step drops the cursor into a fresh step below it, so a
  /// whole list can be typed straight through. Return on a blank step ends
  /// the run and clears the leftover row — the way Reminders behaves.
  const advance = (id: string) => {
    const index = checklist.findIndex((item) => item.id === id);
    if (index < 0) return;

    if (isBlank(checklist[index]!.text)) {
      stepInputs.current.get(id)?.blur();
      setChecklist((items) => items.filter((item) => item.id !== id));
      return;
    }

    // Don't stack blank rows if one is already waiting below.
    const below = checklist[index + 1];
    if (below && isBlank(below.text)) {
      stepInputs.current.get(below.id)?.focus();
      return;
    }

    const next: ChecklistItem = { id: newId(), text: "", isDone: false };
    changeAndFocus((items) => [...items.slice(0, index + 1), next, ...items.slice(index + 1)], next.id);
  };

  /// Commits whatever is in "Add a step". Returns the list with it added.
  const withNewStep = (items: ChecklistItem[]) => {
    const text = newStep.trim();
    return text ? [...items, { id: newId(), text, isDone: false }] : items;
  };

  /// Return in the "add a step" field commits it and hands the cursor to a
  /// blank step, so typing can continue without tapping the field again.
  const addStepAndContinue = () => {
    if (isBlank(newStep)) {
      newStepInput.current?.blur();
      return;
    }
    const next: ChecklistItem = { id: newId(), text: "", isDone: false };
    setNewStep("");
    changeAndFocus((items) => [...withNewStep(items), next], next.id);
  };

  const save = async () => {
    // Anything still sitting in the "add a step" field counts as added.
    const steps = withNewStep(checklist)
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text !== "");
    const finalDate = hasTime ? dueDate : endOfDay(dueDate);

    const savedImages = await commitImages(images, assignment?.images);
    // Switching an assignment to homework hides its title, notes, files and
    // steps rather than deleting them, so switching back brings them back.
    await db.assignments.put({
      id: assignment?.id ?? newId(),
      kind,
      title: trimmedTitle,
      description: description.trim(),
      dueDate: finalDate.getTime(),
      hasTime,
      isDone: assignment?.isDone ?? false,
      subjectId: subjectId || null,
      checklist: steps,
      notes: finalizeNotes(notes, assignment?.notes),
      images: savedImages,
      reminders,
      score: score === "" ? undefined : Number(score),
      createdAt: assignment?.createdAt ?? Date.now(),
    });
    discard();
    dismiss();
  };

  const typeRow = (
    <Row>
      <span className="cell-label">Type</span>
      <Segmented compact label="Type" value={kind} options={kindOptions} onChange={setKind} />
    </Row>
  );

  return (
    <>
      <SheetNav
        title={`${assignment ? "Edit" : "New"} ${isHomework ? "Homework" : "Assignment"}`}
        leading={<GlassButton onClick={dismiss}>Cancel</GlassButton>}
        trailing={
          <GlassButton prominent disabled={!canSave} onClick={save}>
            Save
          </GlassButton>
        }
      />
      <SheetBody>
        <List>
          {showReset && <RestoredDraftBanner onReset={reset} />}
          {/* Homework has no name, so there's no Details section and the
              type sits alone at the top. */}
          {isHomework ? (
            <Section>{typeRow}</Section>
          ) : (
            <Section header="Details">
              <Row>
                <TextField
                  placeholder="Assignment name"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  enterKeyHint="done"
                />
              </Row>
              {typeRow}
            </Section>
          )}

          <Section
            header="Subject"
            footer={
              isHomework
                ? subjectName
                  ? `Shown in your list as “${subjectName} homework”.`
                  : "Homework is named after its subject, like “Math homework”."
                : undefined
            }
          >
            {subjects.some((subject) => subject.isActive) || subjectId ? (
              <MenuPickerRow
                label="Subject"
                value={subjectId}
                options={subjectOptions(subjects, subjectId)}
                onChange={setSubjectId}
              />
            ) : (
              <Row className="disabled">No subjects yet. Add them in Account, under Subjects.</Row>
            )}
          </Section>

          {isHomework ? (
            <Section header="Description">
              <Row>
                <TextArea
                  placeholder="What to do, like pages and questions"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Row>
            </Section>
          ) : (
            <>
              <ScoreSection
                value={score}
                onChange={setScore}
                emptyFooter="Out of 100. Shown on the assignment in the Assignments list."
              />

              <NotesSection
                header="Content"
                emptyFooter="Optional. Write down what the assignment asks for, or anything you need to remember."
                notes={notes}
                onChange={setNotes}
                images={images}
                onImagesChange={setImages}
              />

              <Section
                header="To-do list"
                separatorInset={54}
                footer={
                  filledSteps.length === 0
                    ? "Optional. Break the assignment into steps and tick them off."
                    : `${filledSteps.filter((item) => item.isDone).length} of ${filledSteps.length} done. Return starts the next step; swipe to delete.`
                }
              >
                {checklist.map((item) => (
                  <SwipeRow
                    key={item.id}
                    trailing={[
                      {
                        label: "Delete",
                        icon: <TrashIcon size={20} />,
                        color: "var(--red)",
                        onAction: () => setChecklist((items) => items.filter((step) => step.id !== item.id)),
                      },
                    ]}
                  >
                    <CheckBox
                      isOn={item.isDone}
                      size={24}
                      toggle={() => {
                        const turningOn = !item.isDone;
                        updateStep(item.id, { isDone: turningOn });
                        // Was this the last one outstanding?
                        return turningOn && checklist.every((step) => step.id === item.id || step.isDone);
                      }}
                    />
                    <TextField
                      placeholder="Step"
                      value={item.text}
                      ref={(el) => {
                        if (el) stepInputs.current.set(item.id, el);
                        else stepInputs.current.delete(item.id);
                      }}
                      enterKeyHint="next"
                      onChange={(event) => updateStep(item.id, { text: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                          event.preventDefault();
                          advance(item.id);
                        }
                      }}
                      style={{
                        textDecoration: item.isDone ? "line-through" : undefined,
                        color: item.isDone ? "var(--label-2)" : undefined,
                      }}
                    />
                  </SwipeRow>
                ))}
                <Row>
                  <span style={{ color: "var(--green)", display: "flex", width: 26, justifyContent: "center" }}>
                    <PlusCircleFillIcon size={22} />
                  </span>
                  <TextField
                    ref={newStepInput}
                    placeholder="Add a step"
                    value={newStep}
                    dir="auto"
                    enterKeyHint="next"
                    onChange={(event) => setNewStep(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        addStepAndContinue();
                      }
                    }}
                  />
                </Row>
              </Section>
            </>
          )}

          <Section header="Due">
            <DateRow label="Due date" value={dueDate} onChange={setDueDate} />
            <ToggleRow label="Set a time" isOn={hasTime} onChange={setHasTime} />
            {hasTime && <TimeRow label="Time" value={dueDate} onChange={setDueDate} />}
          </Section>

          <ReminderSection reminders={reminders} onChange={setReminders} />
        </List>
      </SheetBody>
    </>
  );
}
