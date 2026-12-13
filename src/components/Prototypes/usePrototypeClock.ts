import { useEffect, useState } from 'react';

export function usePrototypeClock(startedAt: number | null, duration: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => {
      const tick = Date.now();
      setNow(tick);
      if (tick - startedAt >= duration) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, [startedAt, duration]);
  return now;
}
