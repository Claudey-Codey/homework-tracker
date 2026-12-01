/// Ticking off an assignment plays out in three beats: the checkbox bursts,
/// the row slides out of its section, and once it has landed in Completed a
/// DONE stamp slams down on it and stays.
///
/// The row in Completed is a new component (it lives in another section), so
/// the row that leaves writes a note here for the arriving row to pick up.
/// The note holds how to let Completed fold away again: when Completed is
/// folded, it opens for the landing and shuts once the stamp is down.
const arrivals = new Map<string, () => void>();

const noop = () => {};

/// How the Assignments list opens a folded Completed for a row on its way
/// there. Resolves once Completed is open, with a function that lets it fold
/// again (which may be called more than once).
type CompletedOpener = () => Promise<() => void>;
let openCompleted: CompletedOpener | undefined;

export function setCompletedOpener(opener: CompletedOpener | undefined) {
  openCompleted = opener;
}

/// Completed opened the moment a row was ticked, waiting for the row to land.
const holds = new Map<string, Promise<() => void>>();

/// Call as soon as a row is ticked: Completed opens straight away, before the
/// burst and the slide, so the row has somewhere to go.
export function openCompletedFor(id: string) {
  if (!openCompleted || prefersReducedMotion() || holds.has(id)) return;
  holds.set(id, openCompleted());
}

/// The tick was taken back before the row left: Completed may fold again.
export function cancelOpenCompleted(id: string) {
  const hold = holds.get(id);
  holds.delete(id);
  void hold?.then((release) => release());
}

/// Call before writing `isDone`: makes sure Completed is open (opening it now
/// if the row didn't already), and leaves the note for the arriving row.
export async function sendToCompleted(id: string) {
  const hold = holds.get(id) ?? (openCompleted && !prefersReducedMotion() ? openCompleted() : undefined);
  holds.delete(id);
  arrivals.set(id, hold ? await hold : noop);
}

export function isArriving(id: string) {
  return arrivals.has(id);
}

/// The arriving row takes its note, and calls what it returns once its stamp
/// is down.
export function takeArrival(id: string): () => void {
  const release = arrivals.get(id) ?? noop;
  arrivals.delete(id);
  return release;
}

/// People who ask for less motion get the result straight away: no slide, no
/// slam, just the stamp.
export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/// Matches `.done-stamp`'s resting transform in styles.css.
const stampTransform = "translate(-50%, -50%) rotate(-12deg)";

/// Slides a row's content off to the right, then closes the gap it leaves.
/// The row stays collapsed until the list re-renders without it.
export async function sendAway(cell: HTMLElement) {
  const content = cell.querySelector<HTMLElement>(".swipe-content") ?? cell;
  await content.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: "translateX(55%) rotate(3deg)", opacity: 0 },
    ],
    { duration: 300, easing: "cubic-bezier(0.55, 0, 0.8, 0.4)", fill: "forwards" },
  ).finished;
  const height = cell.offsetHeight;
  await cell.animate(
    [
      { height: `${height}px`, minHeight: `${height}px` },
      { height: "0px", minHeight: "0px" },
    ],
    { duration: 220, easing: "ease-in-out", fill: "forwards" },
  ).finished;
}

/// Opens up room for a row that has just arrived in Completed.
export function arrive(cell: HTMLElement): Animation {
  const height = cell.offsetHeight;
  return cell.animate(
    [
      { height: "0px", minHeight: "0px", opacity: 0 },
      { height: `${height}px`, minHeight: `${height}px`, opacity: 1 },
    ],
    { duration: 280, easing: "ease-out" },
  );
}

/// The stamp drops from above, lands at about 230 ms, and the row shudders
/// from the hit while dust puffs off the stamp's edges. Returns a cancel.
export function slamStamp(stamp: HTMLElement, row: HTMLElement, onHit: () => void): () => void {
  const drop = stamp.animate(
    [
      { transform: `${stampTransform} scale(2.8)`, opacity: 0 },
      { transform: `${stampTransform} scale(0.9)`, opacity: 1, offset: 0.65 },
      { transform: `${stampTransform} scale(1)`, opacity: 1 },
    ],
    { duration: 350, easing: "ease-in" },
  );
  const hit = window.setTimeout(() => {
    onHit();
    shake(row);
    puffDust(stamp, row);
  }, 230);
  return () => {
    window.clearTimeout(hit);
    drop.cancel();
  };
}

/// Unticking lifts the stamp off: it grows a little and fades.
export function peelStamp(stamp: HTMLElement): Promise<unknown> {
  return stamp.animate(
    [
      { transform: `${stampTransform} scale(1)`, opacity: 1 },
      { transform: `${stampTransform} scale(1.25)`, opacity: 0 },
    ],
    { duration: 180, easing: "ease-in", fill: "forwards" },
  ).finished;
}

function shake(row: HTMLElement) {
  row.animate(
    [
      { transform: "none" },
      { transform: "translate(-4px, 1px)" },
      { transform: "translate(3px, -1px)" },
      { transform: "translate(-2px, 0)" },
      { transform: "translate(1px, 0)" },
      { transform: "none" },
    ],
    { duration: 280, easing: "ease-out" },
  );
}

function puffDust(stamp: HTMLElement, row: HTMLElement) {
  const box = stamp.getBoundingClientRect();
  const origin = row.getBoundingClientRect();
  const centerX = box.left + box.width / 2 - origin.left;
  const centerY = box.top + box.height / 2 - origin.top;
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const size = 2 + Math.random() * 2.5;
    const x = centerX + Math.cos(angle) * box.width * 0.5;
    const y = centerY + Math.sin(angle) * box.height * 0.7;
    const speck = document.createElement("span");
    speck.className = "stamp-dust";
    Object.assign(speck.style, {
      left: `${x - size / 2}px`,
      top: `${y - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
    });
    row.appendChild(speck);
    const travel = 10 + Math.random() * 16;
    const remove = () => speck.remove();
    speck.animate(
      [
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * travel}px, ${Math.sin(angle) * travel}px) scale(0.3)`, opacity: 0 },
      ],
      { duration: 400 + Math.random() * 200, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
    ).finished.then(remove, remove);
  }
}
