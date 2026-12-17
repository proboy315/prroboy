// Lightweight CodeMirror 6 editor for the owner console (admin chunk only — never loaded by public pages).
import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { xml } from "@codemirror/lang-xml";
import { yaml } from "@codemirror/lang-yaml";

type Props = { value: string; onChange?: (value: string) => void; path?: string; readOnly?: boolean; height?: string; ariaLabel?: string };

function extensionsFor(path = "") {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (["js", "mjs", "cjs", "jsx"].includes(ext)) return [javascript({ jsx: true })];
  if (ext === "ts") return [javascript({ typescript: true })];
  if (ext === "tsx") return [javascript({ jsx: true, typescript: true })];
  if (["html", "htm"].includes(ext)) return [html()];
  if (["css", "scss"].includes(ext)) return [css()];
  if (ext === "json") return [json()];
  if (["md", "mdx", "markdown"].includes(ext)) return [markdown()];
  if (ext === "xml" || ext === "svg") return [xml()];
  if (["yml", "yaml"].includes(ext)) return [yaml()];
  if (ext === "webmanifest") return [json()];
  return [];
}

export default function CodeEditor({ value, onChange, path = "", readOnly = false, height = "62vh", ariaLabel }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const theme = EditorView.theme(
      {
        "&": { backgroundColor: "#070a11", color: "#e7ecf7", fontSize: "13px", border: "1px solid rgba(255,255,255,.08)", borderRadius: "14px" },
        ".cm-scroller": { maxHeight: height, overflow: "auto", fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace", lineHeight: "1.65" },
        ".cm-content": { padding: "14px 0", caretColor: "#ff4d68" },
        ".cm-line": { padding: "0 14px" },
        ".cm-gutters": { backgroundColor: "#070a11", color: "#5b657b", border: "none", paddingLeft: "6px" },
        ".cm-activeLine": { backgroundColor: "rgba(255,255,255,.035)" },
        ".cm-activeLineGutter": { backgroundColor: "rgba(255,255,255,.035)", color: "#aab3c7" },
        ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "rgba(255,77,104,.24) !important" },
        ".cm-panels": { backgroundColor: "#0e1422", color: "#e7ecf7", border: "none" },
        ".cm-panel.cm-search": { padding: "8px 10px", fontFamily: "Inter, system-ui, sans-serif" },
        ".cm-panel.cm-search input, .cm-panel.cm-search button": { backgroundColor: "#151d2e", color: "#e7ecf7", border: "1px solid rgba(255,255,255,.12)", borderRadius: "8px", padding: "3px 7px" },
        ".cm-tooltip": { backgroundColor: "#101827", border: "1px solid rgba(255,255,255,.12)" },
        "&.cm-focused": { outline: "none", borderColor: "rgba(255,77,104,.4)" },
      },
      { dark: true },
    );
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        ...extensionsFor(path),
        EditorView.lineWrapping,
        EditorState.readOnly.of(readOnly),
        theme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeRef.current?.(update.state.doc.toString());
        }),
      ],
    });
    const view = new EditorView({ state, parent: host.current });
    viewRef.current = view;
    return () => { view.destroy(); viewRef.current = null; };
    // A new editor instance is created only when the file, read-only mode or height changes.
    // External value changes are applied by the effect below without losing undo/selection state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, readOnly, height]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (value === current) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="ac-editor" role="group" aria-label={ariaLabel || (path ? `Code editor for ${path}` : "Code editor")} />;
}
