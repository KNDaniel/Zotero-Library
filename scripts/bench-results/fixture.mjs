// Plugin exclusivo de la bóveda sintética. No usa la API de Zotero.
import { Plugin, moment, apiVersion, MarkdownRenderer } from "obsidian";
import { LibraryIndex } from "../../src/index/LibraryIndex";
import { defaultSettings } from "../../src/settings";
import { TemplateEngine } from "../../src/template/engine";
import { ZoteroLibraryView, VIEW_TYPE } from "../../src/ui/ZoteroLibraryView";
import { annotation, attachment, item } from "../../tests/fixtures";

const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
const round = n => Math.round(n * 10) / 10;
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQS2sHAAHJARQ2NVUZAAAAAElFTkSuQmCC";

export default class ResultsBenchmark extends Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, leaf => new ZoteroLibraryView(leaf, this.host));
    this.app.workspace.onLayoutReady(() => void this.run().catch(e => this.report({ error: String(e), stack: e.stack })));
  }

  report(value) {
    return this.app.vault.adapter.write("benchmark.json", JSON.stringify(value, null, 2));
  }
  async run() {
    const samples = [];
    for (const count of [30, 300, 1000]) {
      for (const custom of [false, true]) {
        for (let repeat = 0; repeat < 3; repeat++) samples.push(await this.scenario(count, custom, repeat === 2 && count === 1000 && custom));
      }
      await this.report({ version: apiVersion, complete: false, samples });
    }
    await this.report({ version: apiVersion, complete: true, samples });
  }
  async scenario(count, custom, stress) {
    const entities = [item("BOOK0001"), attachment("FILE0001", "BOOK0001")];
    for (let i = 0; i < count; i++) {
      entities.push(annotation("AN" + String(i).padStart(6, "0"), "FILE0001", {
        annotationText: (i < count / 2 ? "grupo alfa " : "grupo beta ") + "Texto sintético. ".repeat(8 + i % 12),
        annotationSortIndex: String(i).padStart(6, "0"), tags: [{ tag: i < count / 2 ? "alfa" : "beta" }],
      }));
    }
    const index = LibraryIndex.fromRaw({ entities, collections: [], total: entities.length, truncated: false, libraryVersion: 1 });
    const settings = defaultSettings();
    const templates = new Map();
    if (custom) {
      templates.set("Ficha.md", '### {{ index }}\n\n{{ annotation.annotatedText }}\n\n<img src="' + png + '" width="64" height="32">');
      settings.templateLists.annotation = ["Ficha.md"];
    }
    settings.viewState = { mode: "annotation", renderAnnotationTemplate: custom ? "Ficha.md" : "" };
    settings.zoteroDataDir = "";
    const engine = new TemplateEngine({ moment });
    this.host = {
      settings, version: "bench", getIndex: () => index, captureLibraryOperation: () => ({}),
      isCurrentLibraryOperation: () => true, onLibraryInvalidated: () => () => {},
      syncLibrary: async () => ({ status: "unchanged", index, ms: 0 }), lastSyncAt: () => 0,
      templatePaths: () => [...templates.keys()], templateChoices: kind => settings.templateLists[kind],
      createEngine: async () => ({ engine, templates }), contextOptions: () => ({ renderString: (s, c) => engine.render(s, c) }),
      saveSettings: async () => {},
    };
    let markdownCalls = 0, markdownElapsed = 0, templateElapsed = 0;
    const render = MarkdownRenderer.render;
    MarkdownRenderer.render = async (...args) => {
      const start = performance.now();
      try { return await render.call(MarkdownRenderer, ...args); }
      finally { markdownElapsed += performance.now() - start; markdownCalls++; }
    };
    const compile = engine.render.bind(engine);
    engine.render = (...args) => {
      const start = performance.now();
      try { return compile(...args); } finally { templateElapsed += performance.now() - start; }
    };
    const leaf = this.app.workspace.getLeaf("tab");
    try {
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
      const view = leaf.view;
      await view.ready;
      const root = view.contentEl;
      const body = root.querySelector(".zl-results-body");
      const until = async ready => {
        const start = performance.now();
        while (!ready()) {
          if (performance.now() - start > 8000) throw Error("Tiempo agotado esperando tarjetas o controles");
          await frame();
        }
      };
      await until(() => !!body.querySelector(".zl-empty"));
      const measure = async (act, ready) => {
        const start = performance.now();
        act();
        await until(ready);
        await frame();
        return round(performance.now() - start);
      };
      const first = () => !!body.querySelector(".zl-card-body")?.textContent;
      const coldStart = performance.now();
      const cold = await measure(() => root.querySelector(".zl-item-row").click(), first);
      const pageReady = total => {
        const cards = [...body.querySelectorAll(".zl-card-body")];
        return cards.length >= Math.min(30, total) && cards.every(el => el.textContent) && (total <= cards.length || !!body.querySelector(".zl-more"));
      };
      const batchReady = () => pageReady(count);
      await until(batchReady);
      const coldBatch = round(performance.now() - coldStart);
      const coldDerive = round(view.lastDeriveMs), coldMarkdown = round(markdownElapsed), coldTemplate = round(templateElapsed);
      if (custom) {
        const image = body.querySelector(".zl-card-body img");
        if (!image) throw Error("Falta la imagen de la plantilla sintética");
        await image.decode();
      }
      const firstNode = body.querySelector(".zl-card");
      const startTop = body.scrollTop = 80;
      const tag = () => [...body.querySelectorAll(".zl-badge")].find(b => b.textContent === "alfa");
      const filter = await measure(() => tag().click(), () => !!body.querySelector(".zl-badge.is-selected"));
      await until(() => pageReady(count / 2));
      const retained = firstNode === body.querySelector(".zl-card");
      const drift = round(body.scrollTop - startTop);
      const warm = await measure(() => tag().click(), () => !!tag() && !body.querySelector(".zl-badge.is-selected"));
      await until(batchReady);
      let scroll = null;
      if (count > 30) {
        scroll = await measure(() => { body.scrollTop = body.scrollHeight; }, () => !!body.querySelectorAll(".zl-card")[30]?.querySelector(".zl-card-body")?.textContent);
        await until(() => !!body.querySelector(".zl-more"));
      }
      const content = root.querySelector(".zl-content-search input");
      const textFilter = await measure(() => {
        content.value = "beta"; content.dispatchEvent(new Event("input", { bubbles: true }));
      }, () => !!body.querySelector("mark.zl-hit"));
      await until(() => pageReady(count / 2));
      await frame();
      const style = root.querySelector(".zl-output-style input");
      const beforeCalls = markdownCalls;
      const beforeNode = body.querySelector(".zl-card");
      style.value = "apa"; style.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise(resolve => setTimeout(resolve, 150));
      const outputMarkdown = markdownCalls - beforeCalls, outputRetained = body.querySelector(".zl-card") === beforeNode;
      const cycles = [];
      if (stress) {
        for (let cycle = 1; cycle <= 12; cycle++) {
          for (const query of ["alfa", "beta"]) {
            content.value = query;
            content.dispatchEvent(new Event("input", { bubbles: true }));
            await until(() => body.querySelector("mark.zl-hit")?.textContent === query && pageReady(count / 2));
          }
          if (cycle % 4 === 0) {
            const gc = typeof globalThis.gc === "function";
            if (gc) { globalThis.gc(); await frame(); globalThis.gc(); }
            cycles.push({ cycle, nodes: body.querySelectorAll("*").length, cached: view.results.cardCache.size,
              heapBytes: performance.memory?.usedJSHeapSize, gc });
          }
        }
      }
      let deep = null;
      if (stress && view.results.offerPages) {
        const anchor = body.querySelectorAll(".zl-card")[20];
        const key = anchor.dataset.key;
        body.scrollTop += anchor.getBoundingClientRect().top - body.getBoundingClientRect().top + 12;
        const before = anchor.getBoundingClientRect().top - body.getBoundingClientRect().top;
        root.querySelector('[title="Invertir el orden"]').click();
        await until(() => !!body.querySelector(".zl-previous button"));
        await frame();
        const restored = [...body.querySelectorAll(".zl-card")].find(card => card.dataset.key === key);
        if (!restored) throw Error("Se perdió el ancla tras invertir el orden");
        const drift = restored.getBoundingClientRect().top - body.getBoundingClientRect().top - before;
        const cards = body.querySelectorAll(".zl-card").length;
        body.querySelector(".zl-previous button").click();
        await until(() => !!body.querySelector(".zl-previous button"));
        deep = { drift: round(drift), cards, afterPrevious: body.querySelectorAll(".zl-card").length };
        if (Math.abs(drift) > 1 || cards > 90 || deep.afterPrevious !== cards + 30) throw Error("Falló la conservación del ancla o la paginación profunda: " + JSON.stringify(deep));
      }
      const heap = performance.memory?.usedJSHeapSize;
      return { count, custom, cold, coldBatch, coldDerive, coldMarkdown, coldTemplate, filter, warm, scroll, textFilter, retained, drift, cycles, deep, outputMarkdown, outputRetained, heap, visibility: document.visibilityState, viewport: body.clientHeight };
    } finally { MarkdownRenderer.render = render; leaf.detach(); }
  }
}
