// Generic structured editor for the repository's JSON content files (src/data/*.json).
// It does not add a CMS or a database: saving queues a reviewed write to the real JSON file.
import type { ReactNode } from "react";

type Json = any;
const isObj = (v: Json) => v !== null && typeof v === "object" && !Array.isArray(v);
const title = (s: string) => s.replace(/[_-]+/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\b\w/g, (c) => c.toUpperCase());
const itemLabel = (item: Json, i: number) => {
  if (isObj(item)) {
    const t = item.title || item.name || item.label || item.q || item.slug || item.id;
    if (typeof t === "string" && t.trim()) return `${t.trim().slice(0, 80)}`;
  }
  return `Item ${i + 1}`;
};
function blankLike(value: Json): Json {
  if (Array.isArray(value)) return [];
  if (isObj(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, blankLike(v)]));
  if (typeof value === "string") return "";
  if (typeof value === "number") return 0;
  if (typeof value === "boolean") return false;
  return "";
}

export default function JsonForm({ value, onChange }: { value: Json; onChange: (next: Json) => void }) {
  return <div className="ac-jf">{isObj(value) ? <ObjectFields value={value} onChange={onChange} depth={0} /> : <Node value={value} onChange={onChange} depth={0} />}</div>;
}

function Node({ value, onChange, depth }: { value: Json; onChange: (next: Json) => void; depth: number }) {
  if (Array.isArray(value)) return <ArrayFields value={value} onChange={onChange} depth={depth} />;
  if (isObj(value)) return <ObjectFields value={value} onChange={onChange} depth={depth} />;
  return <Scalar label="" value={value} onChange={onChange} />;
}

function ObjectFields({ value, onChange, depth }: { value: Record<string, Json>; onChange: (next: Json) => void; depth: number }): ReactNode {
  return (
    <>
      {Object.keys(value).map((key, index) => {
        const v = value[key];
        const set = (next: Json) => onChange({ ...value, [key]: next });
        if (isObj(v) || Array.isArray(v)) {
          const count = Array.isArray(v) ? `${v.length} item${v.length === 1 ? "" : "s"}` : `${Object.keys(v).length} fields`;
          return (
            <details className={`ac-jf-group ac-jf-depth-${Math.min(depth, 2)}`} key={key} open={depth === 0 && index === 0}>
              <summary><span>{title(key)}</span><em>{count}</em></summary>
              <div className="ac-jf-groupbody">
                {Array.isArray(v) ? <ArrayFields value={v} onChange={set} depth={depth + 1} /> : <ObjectFields value={v} onChange={set} depth={depth + 1} />}
              </div>
            </details>
          );
        }
        return <Scalar key={key} label={title(key)} value={v} onChange={set} />;
      })}
      <button
        type="button"
        className="ac-btn ac-btn-xs ac-btn-ghost ac-jf-add"
        onClick={() => {
          const key = window.prompt("New field name (camelCase or snake_case)")?.trim();
          if (!key) return;
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) { window.alert("Use letters, digits and underscores only."); return; }
          if (Object.prototype.hasOwnProperty.call(value, key)) { window.alert("That field already exists."); return; }
          onChange({ ...value, [key]: "" });
        }}
      >
        + Add field
      </button>
    </>
  );
}

function ArrayFields({ value, onChange, depth }: { value: Json[]; onChange: (next: Json) => void; depth: number }): ReactNode {
  if (value.every((v) => typeof v === "string")) {
    return (
      <label className="ac-jf-field">
        <span className="ac-jf-label">One entry per line</span>
        <textarea className="ac-input ac-textarea" rows={Math.min(14, Math.max(3, value.length + 1))} value={value.join("\n")} onChange={(e) => onChange(e.target.value.split("\n"))} spellCheck={false} />
      </label>
    );
  }
  if (value.every((v) => typeof v === "number")) {
    return (
      <label className="ac-jf-field">
        <span className="ac-jf-label">Numbers, comma separated</span>
        <input className="ac-input" value={value.join(", ")} onChange={(e) => onChange(e.target.value.split(",").map((s) => Number(s.trim())).filter((n) => Number.isFinite(n)))} spellCheck={false} />
      </label>
    );
  }
  if (value.length > 0 && value.every((v) => v === null || v === true || v === false)) {
    return (
      <label className="ac-jf-field">
        <span className="ac-jf-label">true / false, comma separated</span>
        <input className="ac-input" value={value.map((v) => (v === null ? "null" : String(v))).join(", ")} onChange={(e) => onChange(e.target.value.split(",").map((s) => (s.trim() === "true" ? true : s.trim() === "false" ? false : null)))} spellCheck={false} />
      </label>
    );
  }
  return (
    <div className="ac-jf-array">
      {value.map((item, i) => (
        <div className="ac-jf-item" key={i}>
          <div className="ac-jf-itemhead">
            <span>{itemLabel(item, i)}</span>
            <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost ac-btn-danger" onClick={() => { if (window.confirm(`Remove “${itemLabel(item, i)}” from this list?`)) onChange(value.filter((_, j) => j !== i)); }}>Remove</button>
          </div>
          <details open={value.length <= 3 || i === 0}>
            <summary>Edit fields</summary>
            <div className="ac-jf-groupbody"><Node value={item} onChange={(next) => onChange(value.map((v, j) => (j === i ? next : v)))} depth={depth + 1} /></div>
          </details>
        </div>
      ))}
      <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => onChange([...value, value.length > 0 ? blankLike(value[0]) : ""])}>+ Add item</button>
    </div>
  );
}

function Scalar({ label, value, onChange }: { label: string; value: Json; onChange: (next: Json) => void }) {
  const id = label ? `jf-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.random().toString(36).slice(2, 7)}` : undefined;
  if (typeof value === "boolean") {
    return (
      <div className="ac-jf-field ac-jf-bool">
        <span className="ac-jf-label">{label || "Enabled"}</span>
        <button type="button" role="switch" aria-checked={value} aria-label={label || "Boolean value"} className={`ac-switch ${value ? "on" : ""}`} onClick={() => onChange(!value)}><i /></button>
      </div>
    );
  }
  if (typeof value === "number") {
    return (
      <label className="ac-jf-field" htmlFor={id}>
        <span className="ac-jf-label">{label}</span>
        <input id={id} className="ac-input" type="number" step="any" value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))} />
      </label>
    );
  }
  if (typeof value === "string") {
    const long = value.length > 96 || value.includes("\n");
    return (
      <label className="ac-jf-field" htmlFor={id}>
        <span className="ac-jf-label">{label}</span>
        {long ? (
          <textarea id={id} className="ac-input ac-textarea" rows={Math.min(14, Math.max(3, value.split("\n").length + 1))} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
        ) : (
          <input id={id} className="ac-input" value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
        )}
      </label>
    );
  }
  return (
    <div className="ac-jf-field ac-jf-null">
      <span className="ac-jf-label">{label || "Value"}</span>
      <span className="ac-pill">null</span>
      <button type="button" className="ac-btn ac-btn-xs ac-btn-ghost" onClick={() => onChange("")}>Set as text</button>
    </div>
  );
}
