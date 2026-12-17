import { useEffect, useState } from "react";

/**
 * Seconds since a statement started, once it has been slow enough to be worth mentioning.
 *
 * Silent for the first second: a local file answers in milliseconds, and a counter flashing up on
 * every fast query is noise. Past that it is the difference between "this is taking a while" and
 * "this has hung", which is the question a slow tunnel actually raises.
 */
export function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const seconds = (now - since) / 1000;
  if (seconds < 1) return null;
  return <span className="text-[11px] tabular-nums text-text-muted">{seconds.toFixed(1)}s</span>;
}
