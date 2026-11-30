import { useEffect, useMemo, useRef } from "react";

export type DebouncedCallback<A extends unknown[]> = ((...args: A) => void) & {
  /** Drops the pending call, if any (clearing the search box must not bring the search back). */
  cancel: () => void;
};

/** Calls `fn` once typing pauses for `delay` ms (search box, filter values). */
export function useDebouncedCallback<A extends unknown[]>(
  fn: (...args: A) => void,
  delay: number,
): DebouncedCallback<A> {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useMemo(() => {
    const debounced = (...args: A) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = undefined;
        fnRef.current(...args);
      }, delay);
    };
    debounced.cancel = () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    };
    return debounced;
  }, [delay]);
}
