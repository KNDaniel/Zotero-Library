export interface VirtualListOptions<T> {
  /** Alto fijo de cada fila, en px */
  rowHeight: number;
  /** Filas extra que se dibujan por encima y por debajo de lo visible */
  overscan?: number;
  /** Identidad estable de una fila para conservar su foco al actualizar los datos. */
  key?(item: T): string;
  renderRow(row: HTMLElement, item: T, index: number): void;
}

/**
 * Lista con ventana: solo se dibujan las filas visibles. Hace falta para el
 * panel de etiquetas, que puede tener miles de entradas.
 */
export class VirtualList<T> {
  readonly el: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly rows: HTMLElement;
  private items: T[] = [];
  private readonly observer?: ResizeObserver;
  private readonly onScroll = (): void => this.draw();

  constructor(
    parent: HTMLElement,
    private readonly opts: VirtualListOptions<T>,
  ) {
    this.el = parent.createDiv({ cls: "zl-vlist", attr: { tabindex: "-1" } });
    this.spacer = this.el.createDiv({ cls: "zl-vlist-spacer" });
    this.rows = this.spacer.createDiv({ cls: "zl-vlist-rows" });
    this.el.addEventListener("scroll", this.onScroll);
    const Observer = parent.ownerDocument.defaultView?.ResizeObserver;
    if (Observer) {
      this.observer = new Observer(() => this.draw());
      this.observer.observe(this.el);
    }
  }

  /** Libera los recursos cuando se desmonta el panel que contiene la lista. */
  destroy(): void {
    this.observer?.disconnect();
    this.el.removeEventListener("scroll", this.onScroll);
  }

  get length(): number {
    return this.items.length;
  }

  setItems(items: T[], resetScroll = false): void {
    this.items = items;
    this.spacer.setCssStyles({ height: `${items.length * this.opts.rowHeight}px` });
    if (resetScroll) this.el.scrollTop = 0;
    this.draw();
  }

  /** Vuelve a dibujar las filas visibles (p. ej. tras cambiar una selección). */
  refresh(): void {
    this.draw();
  }

  /** Hace visible una fila recorrida por teclado sin montar la lista completa. */
  scrollToIndex(index: number): void {
    const top = index * this.opts.rowHeight;
    const height = this.el.clientHeight || 320;
    if (top < this.el.scrollTop) this.el.scrollTop = top;
    else if (top + this.opts.rowHeight > this.el.scrollTop + height) this.el.scrollTop = top + this.opts.rowHeight - height;
    this.draw();
  }

  /** Rango [primero, último) de filas que se dibujan ahora. */
  visibleRange(): [number, number] {
    const { rowHeight } = this.opts;
    const overscan = this.opts.overscan ?? 6;
    const height = this.el.clientHeight || 320;
    const top = this.el.scrollTop;
    const first = Math.max(0, Math.floor(top / rowHeight) - overscan);
    const last = Math.min(this.items.length, Math.ceil((top + height) / rowHeight) + overscan);
    return [first, last];
  }

  private draw(): void {
    const [first, last] = this.visibleRange();
    const active = this.el.ownerDocument.activeElement;
    const focusedRow = active?.closest<HTMLElement>(".zl-vrow");
    const focusedKey = focusedRow && this.rows.contains(focusedRow) ? focusedRow.dataset.key : undefined;
    const controls = "input,button,select,textarea,[tabindex]";
    const focusedIndex = focusedRow ? [...focusedRow.querySelectorAll(controls)].indexOf(active!) : -1;
    let focusTarget: HTMLElement | undefined;
    this.rows.empty();
    this.rows.setCssStyles({ transform: `translateY(${first * this.opts.rowHeight}px)` });
    for (let i = first; i < last; i++) {
      const row = this.rows.createDiv({ cls: "zl-vrow" });
      row.dataset.key = this.opts.key?.(this.items[i]) ?? String(i);
      row.setCssStyles({ height: `${this.opts.rowHeight}px` });
      this.opts.renderRow(row, this.items[i], i);
      if (focusedKey === row.dataset.key) focusTarget = focusedIndex < 0 ? row : row.querySelectorAll<HTMLElement>(controls)[focusedIndex];
    }
    if (focusedKey !== undefined) (focusTarget ?? this.el).focus({ preventScroll: true });
  }
}
