'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Tracks whether a scrollable dialog has content hidden below the fold. */
export function useMoreBelow() {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const update = useCallback(() => {
    const el = contentRef.current;
    if (!el) return;
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  }, []);
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => observer.disconnect();
  });
  return { contentRef, moreBelow, update };
}
