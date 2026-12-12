// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from "vitest";
import { DataExplorer, type ExplorerSource } from "../src/ui/explorer";
import { installObsidianDom } from "./obsidianDom";
beforeAll(() => installObsidianDom(window as unknown as Window & typeof globalThis));
const explorers: DataExplorer[] = [];
afterEach(() => { for (const ex of explorers.splice(0)) ex.destroy(); document.body.replaceChildren(); });
const source = (n = 1000): ExplorerSource => ({ itemLabel: key => key, itemContext: key => ({ title: key }), libraryItems: () => Array.from({ length: n }, (_, i) => ({ key: `K${i}`, label: `Ítem ${String(i).padStart(4,"0")}` })), itemKeyOfAnnotation: () => null });
function open(n = 1000) {
  const modal = document.body.createDiv({ cls: "modal zl-explorer-modal" }), parent = modal.createDiv();
  Object.defineProperty(parent, "clientWidth", { value: 280 });
  const ex = new DataExplorer(parent, source(n), () => {}, { kind: "item", key: "K0" }); explorers.push(ex);
  Object.defineProperty(ex.el, "clientWidth", { value: 280 });
  ex.el.querySelector<HTMLButtonElement>(".zl-ex-pick")!.click();
  const floating = document.querySelector<HTMLElement>(".zl-float-explorer")!;
  return { modal, ex, floating };
}
it("permite recorrer y elegir el último ítem de una biblioteca de 1000 sin buscarlo", () => {
  const { ex, floating } = open();
  const list = floating.querySelector<HTMLElement>(".zl-ex-pick-list")!;
  list.scrollTop = 999 * 28; list.dispatchEvent(new window.Event("scroll"));
  const last = [...floating.querySelectorAll(".zl-ex-pick-item")].find(e => e.textContent === "Ítem 0999");
  expect(last).toBeDefined();
  last!.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  expect(ex.el.querySelector(".zl-ex-head")?.textContent).toBe("K999");
});
it("mantiene el selector dentro del modal y su buscador acepta foco y escritura", () => {
  const { modal, ex, floating } = open(4);
  const fallback = ex.el.querySelector<HTMLInputElement>(".zl-ex-search")!;
  const trap = (event: FocusEvent) => { if (!modal.contains(event.target as Node)) fallback.focus(); };
  document.addEventListener("focusin", trap);
  try {
    const input = floating.querySelector<HTMLInputElement>("input")!;
    fallback.focus(); input.focus(); expect(document.activeElement).toBe(input); expect(modal.contains(floating)).toBe(true);
    input.value = "0003"; input.dispatchEvent(new window.Event("input"));
    expect([...floating.querySelectorAll(".zl-ex-pick-item")].map(e => e.textContent)).toEqual(["Ítem 0003"]);
    expect(input.value).toBe("0003");
  } finally { document.removeEventListener("focusin", trap); }
});
it("limita el ancho flotante al contenido del explorador", () => {
  const { floating } = open(4);
  expect(parseFloat(floating.style.maxWidth)).toBeLessThanOrEqual(280);
});

it("permite recorrer con flechas y elegir con Enter sin perder el foco del modal", () => {
  const { ex, floating } = open(4);
  const input = floating.querySelector<HTMLInputElement>("input")!;
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(ex.el.querySelector(".zl-ex-head")?.textContent).toBe("K1");
  expect(floating.classList.contains("is-hidden")).toBe(true);
  expect(document.activeElement).toBe(ex.el.querySelector(".zl-ex-pick"));
});

it("elige el único resultado filtrado con Enter aunque esté lejos en la biblioteca", () => {
  const { ex, floating } = open();
  const input = floating.querySelector<HTMLInputElement>("input")!;
  input.value = "0999"; input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(ex.el.querySelector(".zl-ex-head")?.textContent).toBe("K999");
});

it("mantiene visible la opción activa al recorrer con teclado más de una ventana virtual", () => {
  const { ex, floating } = open();
  const input = floating.querySelector<HTMLInputElement>("input")!;
  for (let i = 0; i < 40; i++) input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
  const active = document.getElementById(input.getAttribute("aria-activedescendant") ?? "");
  expect(active?.textContent).toBe("Ítem 0039");
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(ex.el.querySelector(".zl-ex-head")?.textContent).toBe("K39");
});
