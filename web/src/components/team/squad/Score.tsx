"use client";

/** La cifra que manda. Al cambiar la plantilla cuenta hasta la nueva y deja ver
 *  un momento cuánto ha subido o bajado. */
import { useEffect, useRef, useState } from "react";

import { num, signed } from "@/lib/format";

export default function Score({ value, unit }: { value: number; unit: string }) {
  const [shown, setShown] = useState(value);
  const [change, setChange] = useState<{ by: number; key: number } | null>(null);
  const last = useRef(value);

  useEffect(() => {
    const from = last.current;
    last.current = value;
    const by = value - from;
    if (Math.abs(by) < 0.05) {
      setShown(value);
      return;
    }
    // La primera cifra no es una subida: es la que había.
    if (from) setChange((old) => ({ by, key: (old?.key ?? 0) + 1 }));
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, now - start) / 420);
      setShown(from + by * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className="once-score num">
      <span aria-hidden>{num(shown)}</span>
      <span className="sr-only">{num(value)}</span>
      <small>{unit}</small>
      {change ? (
        <i key={change.key} aria-hidden>
          {signed(change.by)}
        </i>
      ) : null}
    </span>
  );
}
