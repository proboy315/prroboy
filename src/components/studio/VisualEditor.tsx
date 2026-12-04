import { useCallback, useEffect, useRef, useState } from "react";
import {
  STUDIO_SECTIONS,
  clearPatch,
  getStudio,
  saveVersion,
  setPatch,
  undoStudio,
  redoStudio,
  updateSettings,
  useStudio,
  useStudioHistory,
} from "../../lib/studioStore";

type Selection = { id: string; tag: string; text: string; section: string };

export default function VisualEditor() {
  const state = useStudio();
  const history = useStudioHistory();
  const frame = useRef<HTMLIFrameElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState("");

  const frameDoc = () => {
    try {
      return frame.current?.contentDocument || null;
    } catch {
      return null;
    }
  };

  const paintPatches = useCallback(() => {
    const doc = frameDoc();
    if (!doc) return;
    doc.querySelectorAll<HTMLElement>("[data-edit]").forEach((el) => {
      const id = el.dataset.edit || "";
      const patch = getStudio().patches[id];
      if (!patch) return;
      if (typeof patch.text === "string") el.textContent = patch.text;
      el.style.transform = patch.transform || "";
      el.style.fontSize = patch.fontSize || "";
      el.style.color = patch.color || "";
      el.style.fontWeight = patch.fontWeight || "";
      el.style.display = patch.hidden ? "none" : "";
    });
  }, []);

  useEffect(() => {
    paintPatches();
  }, [state.revision, paintPatches]);

  const onFrameLoad = () => {
    setReady(true);
    const doc = frameDoc();
    if (!doc) return;
    paintPatches();
    doc.addEventListener(
      "click",
      (event) => {
        const target = event.target as Element | null;
        const editable = target?.closest?.("[data-edit]") as HTMLElement | null;
        if (!editable) return;
        event.preventDefault();
        event.stopPropagation();
        setSelection({
          id: editable.dataset.edit || "",
          tag: editable.tagName.toLowerCase(),
          text: editable.textContent || "",
          section: editable.closest("[data-edit-section]")?.getAttribute("data-edit-section") || "page",
        });
      },
      true
    );
    doc.querySelectorAll<HTMLElement>("[data-edit]").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        el.style.boxShadow = "0 0 0 1px rgba(255,61,90,.8)";
      });
      el.addEventListener("mouseleave", () => {
        el.style.boxShadow = "";
      });
    });
  };

  const [textDraft, setTextDraft] = useState("");
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [fontSize, setFontSize] = useState("");
  const [color, setColor] = useState("#f4f1ec");
  const [weight, setWeight] = useState("");

  useEffect(() => {
    if (!selection) return;
    const p = state.patches[selection.id] || {};
    setTextDraft(typeof p.text === "string" ? p.text : selection.text);
    const match = (p.transform || "").match(/translate\((-?\d+)px, (-?\d+)px\)/);
    setX(match ? Number(match[1]) : 0);
    setY(match ? Number(match[2]) : 0);
    setFontSize(p.fontSize || "");
    setColor(p.color || "#f4f1ec");
    setWeight(p.fontWeight || "");
    // Only re-initialise when the selected target changes; not on every saved patch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection?.id]);

  const apply = (next: Parameters<typeof setPatch>[1]) => {
    if (!selection) return;
    setPatch(selection.id, next);
    // The target text in the selection card follows saved edits.
    if (typeof next.text === "string") setSelection((s) => (s ? { ...s, text: next.text! } : s));
  };

  const saveLayout = () => {
    if (!selection) return;
    apply({
      text: textDraft,
      transform: x || y ? `translate(${x}px, ${y}px)` : "",
      fontSize: fontSize && /^\d{1,3}$/.test(fontSize.replace("px", "")) ? `${Number(fontSize.replace("px", ""))}px` : "",
      color,
      fontWeight: weight,
    });
    setToast("Element saved to the live layout.");
    window.setTimeout(() => setToast(""), 1800);
  };

  const reset = () => {
    if (!selection) return;
    clearPatch(selection.id);
    setSelection(null);
    window.setTimeout(() => frame.current?.contentWindow?.location.reload(), 100);
  };

  return (
    <div className="studio-editor">
      <div>
        <div className="studio-toolbar" style={{ marginBottom: 8 }}>
          <div className="flex items-center gap-2">
            <span className={`studio-status ${ready ? "public" : "draft"}`}>{ready ? "Live preview connected" : "Loading preview"}</span>
            <span className="studio-hint">Click any outlined text on the page.</span>
          </div>
          <div className="studio-actions">
            <div className="studio-undo">
              <button type="button" className="studio-btn studio-btn-ghost" onClick={undoStudio} disabled={!history.canUndo} title="Undo">↶ Undo</button>
              <button type="button" className="studio-btn studio-btn-ghost" onClick={redoStudio} disabled={!history.canRedo} title="Redo">↷ Redo</button>
            </div>
            <button type="button" className="studio-btn" onClick={() => { saveVersion("Visual layout saved"); setToast("Layout version saved."); }}>Save version</button>
            <button type="button" className="studio-btn studio-btn-primary" onClick={() => { saveVersion("Published from visual editor"); setToast("Changes published in this browser."); }}>Publish</button>
          </div>
        </div>
        <div className="studio-preview-frame">
          <iframe ref={frame} src="/?studio-preview=1" title="Website visual editor preview" onLoad={onFrameLoad} />
        </div>
      </div>

      <aside className="grid content-start gap-3">
        <div className="studio-panel">
          <div className="studio-panel-head">
            <b>Selected element</b>
            {selection && <button type="button" className="studio-btn studio-btn-ghost" onClick={() => setSelection(null)}>Clear</button>}
          </div>
          <div className="studio-panel-body">
            {selection ? (
              <div className="grid gap-3">
                <div className="studio-selected">
                  <code>&lt;{selection.tag}&gt; · {selection.id}</code>
                  <p className="studio-hint" style={{ marginTop: 4 }}>{selection.section} section</p>
                </div>
                <label className="studio-field">
                  <span className="studio-label">Text <em>{textDraft.length}/4000</em></span>
                  <textarea className="studio-textarea" value={textDraft} maxLength={4000} onChange={(e) => setTextDraft(e.target.value)} onBlur={() => apply({ text: textDraft })} />
                </label>
                <div className="studio-form-grid">
                  <label className="studio-field"><span className="studio-label">Move X</span><input className="studio-input" type="number" min={-300} max={300} value={x} onChange={(e) => setX(Number(e.target.value))} /></label>
                  <label className="studio-field"><span className="studio-label">Move Y</span><input className="studio-input" type="number" min={-300} max={300} value={y} onChange={(e) => setY(Number(e.target.value))} /></label>
                  <label className="studio-field"><span className="studio-label">Text size</span><input className="studio-input" inputMode="numeric" placeholder="e.g. 24" value={fontSize.replace("px", "")} onChange={(e) => setFontSize(e.target.value)} /></label>
                  <label className="studio-field"><span className="studio-label">Weight</span><select className="studio-select" value={weight} onChange={(e) => setWeight(e.target.value)}><option value="">Default</option><option value="400">Regular</option><option value="600">Semibold</option><option value="700">Bold</option></select></label>
                  <label className="studio-field span2"><span className="studio-label">Colour <em>{color}</em></span><input type="color" className="studio-input" style={{ height: 38, padding: 4 }} value={color} onChange={(e) => setColor(e.target.value)} /></label>
                </div>
                <div className="studio-actions">
                  <button type="button" className="studio-btn studio-btn-primary" onClick={saveLayout}>Apply changes</button>
                  <button type="button" className="studio-btn studio-btn-danger" onClick={reset}>Reset element</button>
                </div>
                <p className="studio-hint">Text, size, weight, colour and position are saved as a layout patch applied to the real page. Use Undo to reverse the last change.</p>
              </div>
            ) : (
              <div className="studio-empty">
                <p>Select text in the live preview to edit it here.</p>
                <p style={{ marginTop: 7 }}>Content, identity and SEO can be edited in the Content tab. Section visibility is controlled below.</p>
              </div>
            )}
          </div>
        </div>

        <div className="studio-panel">
          <div className="studio-panel-head"><b>Page sections</b><button type="button" className="studio-btn studio-btn-ghost" onClick={() => { paintPatches(); frame.current?.contentWindow?.location.reload(); }}>Refresh</button></div>
          <div className="studio-panel-body">
            {STUDIO_SECTIONS.map((section) => (
              <div key={section.id} className="studio-section-row">
                <span>{section.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.settings.sections[section.id]}
                  aria-label={`Show ${section.label}`}
                  className={`studio-switch ${state.settings.sections[section.id] ? "on" : ""}`}
                  onClick={() => {
                    updateSettings({ sections: { ...state.settings.sections, [section.id]: !state.settings.sections[section.id] } });
                    window.setTimeout(() => frame.current?.contentWindow?.location.reload(), 80);
                  }}
                ><i /></button>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {toast && <div className="studio-toast" role="status">{toast}</div>}
    </div>
  );
}
