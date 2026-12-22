"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ClipboardCheck, Loader2, Save, Upload } from "lucide-react";
import { signInWithEmail } from "@/lib/supabase-client";
import { BASE_PATH, money, num } from "@/lib/dashboard-helpers";
import type { CostData } from "@/types/dashboard";

export function DetailIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="detail-head">
      <div>
        <p className="eyebrow">DETALLE DEL INDICADOR</p>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
export function EntryStats({ items, amount, itemsLabel = "Ítems totales" }: { items: number; amount: number; itemsLabel?: string }) {
  return (
    <div className="entry-stats">
      <div>
        <span>{itemsLabel}</span>
        <strong>{num(items)}</strong>
      </div>
      <div>
        <span>Importe total</span>
        <strong>{money(amount)}</strong>
      </div>
    </div>
  );
}
export function UploadButton({
  disabled,
  text,
  onFile,
}: {
  disabled: boolean;
  text: string;
  onFile: (f: File) => void | Promise<void>;
}) {
  return (
    <label className={`upload-report ${disabled ? "disabled" : ""}`}>
      <Upload size={16} />
      {text}
      <input
        type="file"
        accept=".xlsx,.xls,.csv"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          const input = e.currentTarget;
          if (f) {
            void Promise.resolve(onFile(f)).finally(() => {
              input.value = "";
            });
          }
        }}
      />
    </label>
  );
}
export function DetailRows({
  headers,
  empty,
  children,
}: {
  headers: string[];
  empty: string;
  children: React.ReactNode;
}) {
  const has = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="detail-table">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {has ? (
            children
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty-table-cell">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}


export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const res = await signInWithEmail(email.trim(), password);
    if (!res.ok) {
      setError(res.error || "Credenciales inválidas.");
    }
    setSubmitting(false);
  };

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#f7f3f4", padding: 20 }}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{
          width: "100%",
          maxWidth: 400,
          background: "#fff",
          border: "1px solid #e7dcdf",
          borderRadius: 16,
          padding: 28,
          boxShadow: "0 12px 30px rgba(94, 13, 29, 0.08)",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img
            src={`${BASE_PATH}/brand-reference.jpeg`}
            alt="Mi Gusto"
            style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover" }}
          />
          <div>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "#8b1e34" }}>
              TIENDAS PROPIAS
            </p>
            <h1 style={{ margin: 0, fontSize: 20, color: "#2d0c13" }}>Tablero de Gestión</h1>
          </div>
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600, color: "#4a252d" }}>
          Correo electrónico
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="supervisor@migusto.com.ar"
            style={{ border: "1px solid #d7c7cb", borderRadius: 8, padding: "10px 12px", fontSize: 14 }}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600, color: "#4a252d" }}>
          Contraseña
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            style={{ border: "1px solid #d7c7cb", borderRadius: 8, padding: "10px 12px", fontSize: 14 }}
          />
        </label>
        {error && (
          <p style={{ margin: 0, fontSize: 13, color: "#b91c1c", fontWeight: 600 }}>{error}</p>
        )}
        <button
          type="submit"
          disabled={submitting}
          style={{
            background: "#6e0f23",
            color: "#fff",
            border: "none",
            borderRadius: 10,
            padding: "11px 16px",
            fontSize: 14,
            fontWeight: 700,
            cursor: submitting ? "wait" : "pointer",
          }}
        >
          {submitting ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </main>
  );
}


export function Upcoming({ title }: { title: string }) {
  return (
    <section className="panel upcoming">
      <ClipboardCheck size={32} />
      <p className="eyebrow">PRÓXIMA ETAPA</p>
      <h2>{title}</h2>
      <p>
        Esta sección está identificada y será habilitada en el siguiente bloque
        de desarrollo.
      </p>
    </section>
  );
}
export function CostCard({
  title,
  fields,
  data,
  set,
  extra,
  onDetail,
}: {
  title: string;
  fields: [keyof CostData, string][];
  data: CostData;
  set: (k: keyof CostData, v: string) => void;
  extra?: string;
  onDetail: () => void;
}) {
  return (
    <div className="panel cost-card">
      <Title over="INDICADOR" title={title} />
      {fields.map(([k, l]) => (
        <Field
          key={String(k)}
          label={l}
          value={data[k] as any}
          set={(v) => set(k, v)}
          money={String(k).toLowerCase().includes("amount") || k === "expenses"}
        />
      ))}
      {extra && <p className="calculated">{extra}</p>}
      <button className="detail-button" onClick={onDetail}>
        Ver detalle <span>→</span>
      </button>
    </div>
  );
}
export function Select({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: string[][];
}) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map(([v, l]) => (
          <option value={v} key={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}
export function Kpi({ l, v, s }: { l: string; v: string; s: string }) {
  return (
    <article className="kpi">
      <span>{l}</span>
      <strong>{v}</strong>
      <small>{s}</small>
    </article>
  );
}
export function Input({
  v,
  set,
  money: cash,
  suffix,
}: {
  v: number;
  set: (v: string) => void;
  money?: boolean;
  suffix?: string;
}) {
  const [focused, setFocused] = useState(false);
  const display =
    cash && !focused && v
      ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(v)
      : v || "";
  return (
    <td className="input">
      {cash && "$"}
      <input
        type={cash ? "text" : "number"}
        inputMode={cash ? "decimal" : undefined}
        value={display}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = cash
            ? e.target.value.replace(/\./g, "").replace(",", ".")
            : e.target.value;
          set(raw);
        }}
      />
      {suffix}
    </td>
  );
}
export function Field({
  label,
  value,
  set,
  money: cash,
}: {
  label: string;
  value: number | string;
  set: (v: string) => void;
  money?: boolean;
}) {
  const numeric = typeof value === "number";
  const displayValue = numeric
    ? Number(value) === 0
      ? ""
      : String(value).replace(".", ",")
    : String(value ?? "");
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(displayValue);

  useEffect(() => {
    if (!focused) setDraft(displayValue);
  }, [displayValue, focused]);

  return (
    <label className="field">
      <span>{label}</span>
      <div>
        {cash && <b>$</b>}
        <input
          type="text"
          inputMode={numeric ? "decimal" : undefined}
          value={focused ? draft : displayValue}
          onFocus={() => {
            setFocused(true);
            setDraft(displayValue);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            const raw = e.target.value;
            if (!numeric) {
              setDraft(raw);
              set(raw);
              return;
            }
            if (!/^\d*(?:[.,]\d*)?$/.test(raw)) return;
            setDraft(raw);
            set(raw === "" ? "" : raw.replace(",", "."));
          }}
        />
      </div>
    </label>
  );
}
export function Title({ over, title }: { over: string; title: string }) {
  return (
    <div className="title">
      <div>
        <p className="eyebrow">{over}</p>
        <h3>{title}</h3>
      </div>
    </div>
  );
}
export function Metric({ l, v }: { l: string; v: string }) {
  return (
    <div>
      <span>{l}</span>
      <strong>{v}</strong>
    </div>
  );
}
export function SaveButton({
  onClick,
  saving,
}: {
  onClick: () => void;
  saving: boolean;
}) {
  return (
    <button className="save" onClick={onClick} disabled={saving}>
      {saving ? <Loader2 className="spin" size={17} /> : <Save size={17} />}{" "}
      {saving ? "Guardando" : "Guardar semana"}
    </button>
  );
}
