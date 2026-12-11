import type { ReactNode } from "react";
import { champIcon, type Dataset } from "./data";

export function Champ({ ds, name, size = 32, dim, badge, title }: { ds: Dataset; name: string; size?: number; dim?: boolean; badge?: string; title?: string }) {
  const src = champIcon(ds, name);
  return (
    <span className={"champ" + (dim ? " dim" : "")} style={{ width: size, height: size }} title={title ?? name}>
      {src ? <img src={src} alt={name} width={size} height={size} /> : <span className="champ-fallback">{name.slice(0, 2)}</span>}
      {badge && <span className="champ-badge">{badge}</span>}
    </span>
  );
}

export function Bar({ value, max = 1, tone = "sky", label }: { value: number; max?: number; tone?: "sky" | "gold" | "red" | "green" | "grey"; label?: string }) {
  const w = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <span className="bar" aria-label={label}>
      <span className={"bar-fill " + tone} style={{ width: (w * 100).toFixed(1) + "%" }} />
    </span>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className={"stat " + (tone ?? "")}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Card({ title, kicker, children, right, className }: { title: string; kicker?: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={"card " + (className ?? "")}>
      <header className="card-head">
        <div>
          {kicker && <div className="kicker">{kicker}</div>}
          <h3>{title}</h3>
        </div>
        {right}
      </header>
      {children}
    </section>
  );
}

export function Evidence({ n, of, unit = "games" }: { n: number; of?: number; unit?: string }) {
  return <span className="evidence">{of !== undefined ? n + "/" + of : "n=" + n} {unit}</span>;
}

export function Insight({ children, tone = "sky" }: { children: ReactNode; tone?: "sky" | "gold" | "red" }) {
  return <div className={"insight " + tone}>{children}</div>;
}
