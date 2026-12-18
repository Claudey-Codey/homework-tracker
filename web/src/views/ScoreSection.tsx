import { useState } from "react";
import { createPortal } from "react-dom";
import { celebratedScore, celebrateScore } from "../support/celebration";
import { scoreColor } from "../support/due";
import { perfectScore } from "../support/feedback";
import { ButtonRow, Row, Section } from "../ui/List";
import { ChevronRightIcon, ComposeIcon } from "../ui/icons";

/// The Score section of the exam and assignment forms: an Enter Score
/// button until there's a score, then the score itself, which reopens the
/// prompt to change or remove it. The score only lives in the form's state
/// (`value`, its digits or "") until the form is saved. Saving 95 or more in
/// the prompt sets off confetti, and 100 adds a plane towing "Yay!!".
export function ScoreSection({
  value,
  onChange,
  emptyFooter,
}: {
  value: string;
  onChange: (value: string) => void;
  /// The footer while there's no score, saying where the score shows up.
  emptyFooter: string;
}) {
  /// The score's digits while its prompt is open, null while it's closed.
  const [prompt, setPrompt] = useState<string | null>(null);
  /// Counts saves from the prompt, to replay the score's pop each time.
  const [pops, setPops] = useState(0);

  const save = (next: string) => {
    onChange(next);
    setPops((n) => n + 1);
    if (next !== "" && Number(next) >= celebratedScore) {
      perfectScore();
      celebrateScore(Number(next));
    }
  };

  return (
    <>
      <Section header="Score" footer={value === "" ? emptyFooter : "Tap to change or remove the score."}>
        {value === "" ? (
          <ButtonRow icon={<ComposeIcon size={20} />} label="Enter Score" onClick={() => setPrompt(value)} />
        ) : (
          <Row onClick={() => setPrompt(value)}>
            <span className="cell-label">Score</span>
            <span className="cell-value">
              {/* Keyed by each save, so the pop plays again. */}
              <span
                key={pops}
                className={`score-mark${value === "100" ? " perfect" : ""}${pops > 0 ? " pop" : ""}`}
                style={{ color: scoreColor(Number(value)) }}
                aria-label={`${value} out of 100`}
              >
                {value}
              </span>
              <span aria-hidden="true">/ 100</span>
              <ChevronRightIcon size={17} strokeWidth={2.4} className="chevron" />
            </span>
          </Row>
        )}
      </Section>
      <ScorePrompt initialValue={prompt} onSave={save} onClose={() => setPrompt(null)} />
    </>
  );
}

/// The Enter Score / Change Score alert: a number field out of 100. Return
/// saves, Escape cancels. A new score needs a number; when changing one,
/// saving an empty field removes it.
export function ScorePrompt({
  initialValue,
  onSave,
  onClose,
}: {
  /// The score's digits, "" for none. Null hides the prompt.
  initialValue: string | null;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  if (initialValue === null) return null;
  return createPortal(
    <ScorePromptBody initialValue={initialValue} onSave={onSave} onClose={onClose} />,
    document.body,
  );
}

function ScorePromptBody({
  initialValue,
  onSave,
  onClose,
}: {
  initialValue: string;
  onSave: (value: string) => void;
  onClose: () => void;
}) {
  const changing = initialValue !== "";
  const title = changing ? "Change Score" : "Enter Score";
  const [value, setValue] = useState(initialValue);
  const canSave = changing || value !== "";
  const save = () => {
    if (!canSave) return;
    onClose();
    onSave(value);
  };
  return (
    <div className="alert-backdrop" onClick={onClose}>
      <form
        className="alert"
        role="alertdialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div className="alert-title">{title}</div>
        <div className="alert-message">{changing ? "Clear it to remove the score." : "Out of 100."}</div>
        <label className="alert-field score-field">
          <input
            value={value}
            onChange={(e) => setValue(scoreInput(e.target.value, value))}
            onFocus={(e) => e.target.select()}
            placeholder="e.g. 88"
            aria-label="Score"
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            autoFocus
          />
          <span className="secondary">/ 100</span>
        </label>
        <div className="alert-buttons">
          <button type="button" className="alert-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="prominent-button" disabled={!canSave}>
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

/// Keeps the score to a whole number from 0 to 100: anything but digits is
/// dropped, leading zeros go, and a keystroke that would pass 100 is ignored.
export function scoreInput(typed: string, previous: string): string {
  const digits = typed.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits === "" || Number(digits) <= 100 ? digits : previous;
}
