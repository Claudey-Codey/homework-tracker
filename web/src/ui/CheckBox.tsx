import { useRef, useState } from "react";
import { prefersReducedMotion } from "../support/completion";
import { checkOff, checkOn, completedAll } from "../support/feedback";
import { subjectPalette } from "../support/theme";
import { CheckCircleFillIcon, CircleIcon } from "./icons";

/// A tappable checkbox that pops, bounces, clicks and taps back when you use it.
/// Used both for whole assignments and for individual to-do items.
export function CheckBox({
  isOn,
  tint = "var(--accent)",
  size = 26,
  burst = false,
  progress,
  disabled = false,
  toggle,
}: {
  isOn: boolean;
  tint?: string;
  size?: number;
  /// Ticking on fires a ring and a spray of dots instead of the plain pop.
  /// Kept for whole assignments, so to-do steps stay quick.
  burst?: boolean;
  /// From 0 to 1: draws the empty box as a ring that fills clockwise in the
  /// tint, for an assignment's ticked-off steps. Without it the box is a
  /// plain circle.
  progress?: number;
  /// Ignores taps while the row is mid-animation.
  disabled?: boolean;
  /// Return true if this tick completed the very last outstanding item, which
  /// upgrades the feedback to the "all done" cue.
  toggle: () => boolean;
}) {
  const [pop, setPop] = useState(false);
  const [bounce, setBounce] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);

  const tapped = (event: React.MouseEvent) => {
    // The row's own "tap to edit" mustn't swallow taps aimed at the box.
    event.stopPropagation();
    if (disabled) return;
    const turningOn = !isOn;
    const finishedEverything = toggle();

    if (turningOn && burst && buttonRef.current && !prefersReducedMotion()) {
      sparkBurst(buttonRef.current, iconRef.current, size);
    } else {
      setPop(true);
      setBounce((n) => n + 1);
      // Settle back down a beat later so the overshoot is visible.
      window.setTimeout(() => setPop(false), 120);
    }

    if (turningOn) {
      if (finishedEverything) completedAll();
      else checkOn();
    } else {
      checkOff();
    }
  };

  const classes = ["checkbox"];
  if (pop) classes.push("pop");
  if (bounce > 0) classes.push("bounce");

  return (
    <button
      ref={buttonRef}
      type="button"
      role="checkbox"
      aria-checked={isOn}
      aria-label={isOn ? "Mark as not done" : "Mark as done"}
      className={classes.join(" ")}
      style={{ color: isOn ? "var(--green)" : tint }}
      onClick={tapped}
    >
      {/* Keyed so the bounce animation restarts on every tap. */}
      <span key={bounce} ref={iconRef} style={{ display: "flex" }}>
        {isOn ? (
          <CheckCircleFillIcon size={size} />
        ) : progress !== undefined ? (
          <ProgressRing size={size} progress={progress} />
        ) : (
          <CircleIcon size={size} />
        )}
      </span>
    </button>
  );
}

/// The unticked box of an assignment: a faint ring in the tint with the
/// finished share of its steps drawn over it from the top.
function ProgressRing({ size, progress }: { size: number; progress: number }) {
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const share = Math.min(1, Math.max(0, progress));
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r={radius} fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={2.6} />
      {share > 0 && (
        <circle
          cx="14"
          cy="14"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeDasharray={`${circumference * share} ${circumference}`}
          transform="rotate(-90 14 14)"
        />
      )}
    </svg>
  );
}

/// A ring snaps outward from the box and coloured dots fly off it, then the
/// tick pops in. The pieces are plain spans that remove themselves.
function sparkBurst(button: HTMLElement, icon: HTMLElement | null, size: number) {
  const ring = document.createElement("span");
  ring.className = "checkbox-ring";
  button.appendChild(ring);
  const removeRing = () => ring.remove();
  ring.animate(
    [
      { transform: "scale(0.2)", borderWidth: `${size / 2}px` },
      { transform: "scale(1.9)", borderWidth: "0px" },
    ],
    { duration: 420, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
  ).finished.then(removeRing, removeRing);

  icon?.animate(
    [{ transform: "scale(0)" }, { transform: "scale(1.25)", offset: 0.6 }, { transform: "scale(1)" }],
    { duration: 380, delay: 150, easing: "ease-out", fill: "backwards" },
  );

  window.setTimeout(() => {
    const start = size * 0.42;
    for (let k = 0; k < 7; k++) {
      const angle = (k * 2 * Math.PI) / 7 - Math.PI / 2;
      const dots: [number, number, number, string][] = [
        [angle, start + 17, 3.4, subjectPalette[k]],
        [angle + 0.32, start + 12, 2.4, subjectPalette[(k + 4) % 9]],
      ];
      for (const [a, end, dotSize, color] of dots) {
        const dot = document.createElement("span");
        dot.className = "checkbox-dot";
        Object.assign(dot.style, {
          width: `${dotSize}px`,
          height: `${dotSize}px`,
          margin: `${-dotSize / 2}px 0 0 ${-dotSize / 2}px`,
          background: color,
        });
        button.appendChild(dot);
        const removeDot = () => dot.remove();
        dot.animate(
          [
            { transform: `translate(${Math.cos(a) * start}px, ${Math.sin(a) * start}px) scale(1)` },
            { transform: `translate(${Math.cos(a) * end}px, ${Math.sin(a) * end}px) scale(0.2)` },
          ],
          { duration: 480, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
        ).finished.then(removeDot, removeDot);
      }
    }
  }, 170);
}
