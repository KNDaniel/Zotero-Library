// Instrumento de Obsidian para un perfil y una bóveda creados por prepare.mjs.
import { apiVersion, MarkdownRenderer } from "obsidian";
import ZoteroLibraryPlugin from "../../src/main";
import { LibraryIndex } from "../../src/index/LibraryIndex";
import { VIEW_TYPE } from "../../src/ui/ZoteroLibraryView";
import { annotation, attachment, item } from "../../tests/fixtures";

const count = 1000;
const folder = "Plantillas de ensayo";
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQS2sHAAHJARQ2NVUZAAAAAElFTkSuQmCC";
const cardTemplate = revision =>
  `### {{ index }}\n\nRevisión ${revision} · {{ annotation.annotatedText }}\n\n<img src="${png}" width="64" height="32">`;
const round = value => Math.round(value * 10) / 10;

async function until(test, description) {
  const start = performance.now();
  while (!test()) {
    if (performance.now() - start > 20000) throw Error("Tiempo agotado: " + description);
    await frame();
  }
}

function makeIndex() {
  const entities = [item("BOOK0001"), attachment("FILE0001", "BOOK0001")];
  for (let i = 0; i < count; i++) {
    const order = String(i).padStart(6, "0");
    entities.push(annotation("AN" + order, "FILE0001", {
      annotationText: "Texto sintético. ".repeat(8 + i % 12),
      annotationSortIndex: order, tags: [{ tag: "ensayo" }],
    }));
  }
  return LibraryIndex.fromRaw({ entities, collections: [], total: entities.length, truncated: false, libraryVersion: 1 });
}

async function measureEdits(vault, view, body, active, unrelated) {
  const reads = [];
  let redraws = 0, clears = 0, discarded = 0, updates = 0;
  const cache = view.results.cardCache;
  const cachedRead = vault.cachedRead;
  const render = MarkdownRenderer.render;
  const clear = cache.clear;
  const update = view.results.update;
  vault.cachedRead = function (file, ...args) {
    if (file.path.startsWith(folder + "/")) reads.push(file.path);
    return cachedRead.call(this, file, ...args);
  };
  MarkdownRenderer.render = function (...args) {
    if (body.contains(args[2])) redraws++;
    return render.apply(this, args);
  };
  cache.clear = function () {
    clears++;
    discarded += this.size;
    return clear.call(this);
  };
  view.results.update = async function (...args) {
    await update.apply(this, args);
    updates++;
  };
  try {
    const edits = [];
    let revision = 0;
    for (let repeat = 1; repeat <= 3; repeat++) {
      const files = repeat % 2 ? [active, unrelated] : [unrelated, active];
      for (const file of files) {
        reads.length = 0;
        redraws = clears = discarded = updates = 0;
        const isActive = file === active;
        const text = isActive ? cardTemplate(++revision) : "Salida " + repeat;
        const start = performance.now();
        await vault.modify(file, text);
        await until(() => updates > 0, "actualización por edición de " + file.name);
        await frame();
        const pageMs = round(performance.now() - start);
        const cards = [...body.querySelectorAll(".zl-card-body")];
        if (cards.length !== 30 || !cards.every(el => el.textContent.includes("Revisión " + revision))) {
          throw Error("Revisión de las tarjetas incorrecta");
        }
        edits.push({ repeat, file: file.name, cachedRead: [...reads], clears, discarded, redraws, updates, pageMs });
      }
    }
    return edits;
  } finally {
    vault.cachedRead = cachedRead;
    MarkdownRenderer.render = render;
    delete cache.clear;
    delete view.results.update;
  }
}

async function measureScroll(view, body) {
  if (typeof globalThis.gc !== "function" || !performance.memory) throw Error("Se necesita memoria precisa y --expose-gc");
  const scroll = [];
  for (let target = 30; ; target = Math.min(count, target + 30)) {
    if (target > 30) body.scrollTop = body.scrollHeight;
    await until(() => body.querySelectorAll(".zl-card").length === target
      && body.querySelectorAll(".zl-card-body h3").length === target
      && (target === count || !!body.querySelector(".zl-more")), "página de " + target + " tarjetas");
    if ([30, 300, 600, count].includes(target)) {
      await Promise.all([...body.querySelectorAll(".zl-card-body img")].map(img => img.decode()));
      await frame();
      globalThis.gc();
      await frame();
      globalThis.gc();
      const heapBytes = performance.memory.usedJSHeapSize;
      const headings = [...body.querySelectorAll(".zl-card-body h3")];
      if (!headings.every((el, i) => el.textContent.trim() === String(i + 1))) throw Error("Índice de tarjeta incorrecto");
      scroll.push({ cards: target, elements: body.querySelectorAll("*").length, cached: view.results.cardCache.size, heapBytes });
    }
    if (target === count) return scroll;
  }
}

export default class MaintenanceBenchmark extends ZoteroLibraryPlugin {
  async onload() {
    // El recorrido parte del índice en memoria; la actualización de fondo tampoco consulta Zotero.
    this.index = makeIndex();
    await super.onload();
    this.app.workspace.onLayoutReady(() => void this.run().catch(error => this.report({ complete: false, error: String(error), stack: error.stack })));
  }

  async syncLibrary() {
    return { status: "unchanged", index: this.index, ms: 0 };
  }

  report(value) {
    return this.app.vault.adapter.write("benchmark.json", JSON.stringify(value, null, 2));
  }

  async run() {
    const vault = this.app.vault;
    if (await vault.adapter.exists("benchmark.json")) return;
    await this.report({ complete: false, stage: "plantillas" });
    this.settings.templatesFolder = folder;
    this.settings.templateLists.annotation = ["Ficha.md"];
    this.settings.viewState = { mode: "annotation", renderAnnotationTemplate: "Ficha.md" };
    await vault.createFolder(folder);
    const active = await vault.create(folder + "/Ficha.md", cardTemplate(0));
    const unrelated = await vault.create(folder + "/Ajena.md", "Salida inicial");
    this.settings.viewState.renderAnnotationTemplate = active.name;
    const leaf = this.app.workspace.getLeaf("tab");
    try {
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
      await leaf.view.ready;
      const view = leaf.view;
      const root = view.contentEl;
      const body = root.querySelector(".zl-results-body");
      await until(() => !!body.querySelector(".zl-empty"), "vista inicial");
      root.querySelector(".zl-item-row").click();
      await until(() => body.querySelectorAll(".zl-card-body h3").length === 30 && !!body.querySelector(".zl-more"), "primera página");
      await body.querySelector(".zl-card-body img").decode();
      const edits = await measureEdits(vault, view, body, active, unrelated);
      await this.report({ complete: false, stage: "desplazamiento", edits });
      const scroll = await measureScroll(view, body);
      await this.report({ version: apiVersion, complete: true, visibility: document.visibilityState, viewport: body.clientHeight, edits, scroll });
    } finally {
      leaf.detach();
    }
  }
}
