// View state that outlives the component holding it.
//
// Deck mounts only the tab in view, so switching tabs unmounts this plugin and coming back starts
// every useState over: a half-typed connection, the cell being edited, the grid's sort and scroll,
// the diagram's pan. Kept here instead, at module scope, by the caller's key (connection, tab,
// grid). Memory only, as `lastRuns` is: nothing is written to disk, a reload or restart starts
// clean, and a connection form's url (password included) lives here only until it is saved or
// cancelled.
import { useCallback, useLayoutEffect, useRef, useState } from "react";

const kept = new Map<string, unknown>();

/** useState whose value is kept under `key` and read back from there on the next mount. */
export function useKept<T>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [, rerender] = useState(0);
  const read = () => (kept.has(key) ? kept.get(key) : initial) as T;
  const set = useCallback((next: T | ((prev: T) => T)) => {
    const prev = read();
    const value = typeof next === "function" ? (next as (prev: T) => T)(prev) : next;
    if (Object.is(value, prev)) return;
    kept.set(key, value);
    rerender((n) => n + 1);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return [read(), set];
}

/** Whether anything is kept under `key`, as opposed to a component starting fresh. */
export const isKept = (key: string) => kept.has(key);

/** Drop everything kept under keys starting with `prefix`: a closed tab's grids. */
export function forget(prefix: string) {
  for (const k of kept.keys()) if (k.startsWith(prefix)) kept.delete(k);
}

/** A scroller's position, kept under `key`: spread the result on the scrolling element. */
export function useKeptScroll(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const at = kept.get(key) as { top: number; left: number } | undefined;
    if (at && ref.current) { ref.current.scrollTop = at.top; ref.current.scrollLeft = at.left; }
  }, [key]);
  const onScroll = (e: React.UIEvent<HTMLElement>) => {
    kept.set(key, { top: e.currentTarget.scrollTop, left: e.currentTarget.scrollLeft });
  };
  return { ref, onScroll };
}
