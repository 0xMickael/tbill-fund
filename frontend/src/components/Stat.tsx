import type { ReactNode } from "react";

/** One headline figure: label, value (with an optional unit), context line. */
export function Stat({
  label,
  value,
  unit,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "good" | "muted";
}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value}
        {unit && <span className="stat-unit">{unit}</span>}
      </span>
      {hint && <span className={tone ? `stat-hint ${tone}` : "stat-hint"}>{hint}</span>}
    </div>
  );
}
