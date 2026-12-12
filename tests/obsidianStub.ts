export const modalState = { opened: [] as Array<{ closed: boolean }> };
export const noticeState: string[] = [];
export async function mockObsidian() {
  const moment = (await import("moment")).default;
  class Modal {
    app: unknown;
    contentEl = document.createElement("div");
    modalEl = document.createElement("div");
    titleEl = document.createElement("div");
    closed = false;
    constructor(app: unknown) { this.app = app; }
    onOpen() {}
    onClose() {}
    open() { modalState.opened.push(this); document.body.append(this.contentEl); this.onOpen(); }
    close() { this.closed = true; this.onClose(); this.contentEl.remove(); }
    setTitle(text: string) { this.titleEl.textContent = text; }
    setPlaceholder() {}
  }
  class Setting {
    readonly settingEl: HTMLElement;
    readonly controlEl: HTMLElement;
    constructor(containerEl?: HTMLElement) {
      this.settingEl = document.createElement("div"); this.settingEl.className = "setting-item";
      containerEl?.append(this.settingEl); this.controlEl = document.createElement("div"); this.settingEl.append(this.controlEl);
    }
    addDropdown(callback: (dropdown: unknown) => void) {
      const selectEl = document.createElement("select"); this.controlEl.append(selectEl);
      const dropdown = {
        selectEl,
        addOption(value: string, label: string) { selectEl.add(new window.Option(label, value)); return this; },
        addOptions(options: Record<string, string>) { for (const [value, label] of Object.entries(options)) this.addOption(value, label); return this; },
        setValue(value: string) { selectEl.value = value; return this; },
        onChange(callback: (value: string) => void) { selectEl.addEventListener("change", () => callback(selectEl.value)); return this; },
      };
      callback(dropdown); return this;
    }
    setName() { return this; } setDesc() { return this; }
    addText() { return this; } addToggle() { return this; } addButton() { return this; }
  }
  return {
    getLanguage: () => "es",
    moment, Modal, FuzzySuggestModal: Modal, Setting,
    TFile: class { constructor(public path: string) {} }, TFolder: class {},
    AbstractInputSuggest: class {},
    PluginSettingTab: class {
      settingItems: unknown[] = [];
      getSettingDefinitions(): unknown[] { return []; }
      update() { this.settingItems = this.getSettingDefinitions(); }
      refreshDomState() {}
    },
    Plugin: class {
      constructor(public app: unknown, public manifest: unknown) {}
      async loadData() { return {}; } async saveData() {}
    },
    ItemView: class {
      app: unknown; contentEl = document.createElement("div");
      constructor(public leaf: { app: unknown }) { this.app = leaf.app; }
      registerDomEvent(el: EventTarget, type: string, listener: EventListener) { el.addEventListener(type, listener); }
    },
    Notice: class { constructor(message: unknown) { noticeState.push(String(message)); } setMessage() {} hide() {} },
    Platform: { isWin: true }, Menu: class {},
    MarkdownRenderer: { render: async (_app: unknown, md: string, body: HTMLElement) => { body.textContent = md; } },
    normalizePath: (path: string) => path.replace(/\\/g, "/"),
  };
}
