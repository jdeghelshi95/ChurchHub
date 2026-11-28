import { useEffect, useRef, useState } from 'react';

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to a number when it first appears or changes, unless the viewer prefers less motion. */
export function useCountUp(target: number, ms = 900) {
  const [shown, setShown] = useState(calm() ? target : 0);
  const from = useRef(0);
  useEffect(() => {
    if (calm()) return setShown(target);
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = Math.round(begin + (target - begin) * (1 - Math.pow(1 - k, 3)));
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
      else from.current = target;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}
