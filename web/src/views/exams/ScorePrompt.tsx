import { useState } from "react";
import { createPortal } from "react-dom";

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
