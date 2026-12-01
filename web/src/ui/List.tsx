import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRightIcon } from "./icons";

/// SwiftUI's insetGrouped `List` / `Form`: rounded cards of rows on a grey
/// background, each section with an optional header and footer.

export function List({ children }: { children: ReactNode }) {
  return <div className="list">{children}</div>;
}

/// How long a collapsible section takes to fold open or shut.
export const sectionFoldDuration = 300;

export function Section({
  header,
  footer,
  clear,
  separatorInset,
  isExpanded,
  onToggle,
  collapsedDetail,
  children,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  /// No card behind the rows — `.listRowBackground(Color.clear)`.
  clear?: boolean;
  /// Where row separators start, for rows that lead with an icon.
  separatorInset?: number;
  /// With `onToggle`, a section that folds away under its header, like
  /// `Section(isExpanded:)`: tapping the header calls `onToggle`.
  isExpanded?: boolean;
  onToggle?: () => void;
  /// Shown on the header's right while folded, such as how many rows it hides.
  collapsedDetail?: ReactNode;
  children: ReactNode;
}) {
  const style = separatorInset === undefined
    ? undefined
    : ({ "--separator-inset": `${separatorInset}px` } as CSSProperties);
  const expanded = isExpanded ?? true;
  const cellsRef = useRef<HTMLDivElement>(null);
  /// The rows stay on the page while they fold shut, and come off after.
  const [mounted, setMounted] = useState(expanded);
  const foldOpen = useRef(false);

  useLayoutEffect(() => {
    if (expanded && !mounted) {
      foldOpen.current = true;
      setMounted(true);
      return;
    }
    if (!expanded && mounted) {
      const cells = cellsRef.current;
      if (!cells || reducedMotion()) {
        setMounted(false);
        return;
      }
      const shut = fold(cells, false);
      shut.finished.then(() => setMounted(false), () => undefined);
      return () => shut.cancel();
    }
  }, [expanded, mounted]);

  useLayoutEffect(() => {
    if (!mounted || !foldOpen.current) return;
    foldOpen.current = false;
    const cells = cellsRef.current;
    if (!cells || reducedMotion()) return;
    const open = fold(cells, true);
    return () => open.cancel();
  }, [mounted]);

  const toggleable = onToggle !== undefined;
  return (
    <section className="section">
      {header && toggleable ? (
        <button
          type="button"
          className="section-header section-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span>{header}</span>
          <span className="section-toggle-trailing">
            {!expanded && collapsedDetail}
            <ChevronRightIcon
              size={16}
              strokeWidth={2.6}
              className={expanded ? "section-chevron open" : "section-chevron"}
            />
          </span>
        </button>
      ) : (
        header && <div className="section-header">{header}</div>
      )}
      {mounted && (
        <div ref={cellsRef} className={clear ? "cells clear" : "cells"} style={style}>
          {children}
        </div>
      )}
      {footer && mounted && <div className="section-footer">{footer}</div>}
    </section>
  );
}

function reducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/// Grows the rows out from under the header, or folds them back into it.
function fold(cells: HTMLElement, open: boolean): Animation {
  const height = cells.offsetHeight;
  const shut = { height: "0px", opacity: 0 };
  const full = { height: `${height}px`, opacity: 1 };
  return cells.animate(open ? [shut, full] : [full, shut], {
    duration: sectionFoldDuration,
    easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    fill: open ? "none" : "forwards",
  });
}

export function Row({
  children,
  onClick,
  className = "",
  style,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
}) {
  if (onClick) {
    return (
      <button type="button" className={`cell tappable ${className}`} onClick={onClick} style={style}>
        {children}
      </button>
    );
  }
  return (
    <div className={`cell ${className}`} style={style}>
      {children}
    </div>
  );
}

/// A row that pushes another screen: icon + label + chevron.
export function LinkRow({
  icon,
  label,
  onClick,
}: {
  icon?: ReactNode;
  label: ReactNode;
  onClick: () => void;
}) {
  return (
    <Row onClick={onClick}>
      {icon && <span className="row-icon">{icon}</span>}
      <span className="cell-label">{label}</span>
      <ChevronRightIcon size={17} strokeWidth={2.4} className="chevron" />
    </Row>
  );
}

/// An accent-coloured action row — "Add Reminder", "Add Note".
export function ButtonRow({
  icon,
  label,
  onClick,
  color,
}: {
  icon?: ReactNode;
  label: ReactNode;
  onClick: () => void;
  color?: string;
}) {
  return (
    <Row onClick={onClick} className="accent">
      {icon && <span style={{ display: "flex", color }}>{icon}</span>}
      <span className="cell-label">{label}</span>
    </Row>
  );
}
