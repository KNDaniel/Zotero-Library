import { t } from "../i18n";
import { ANY_FIELD, resolveFieldName } from "../filter/fields";
import type { Condition, Operator } from "../filter/query";

/** Operadores del modo complejo. «No contiene», «no es»… son el mismo operador negado. */
export interface OperatorDef {
  id: string;
  label: string;
  op: Operator;
  negate: boolean;
  /** Cuántos valores pide: 0, 1 o 2 (entre) */
  needs: 0 | 1 | 2;
}

export const OPERATORS: OperatorDef[] = [
  { id: "contains", get label() { return t("contiene", "contains"); }, op: "contains", negate: false, needs: 1 },
  { id: "notcontains", get label() { return t("no contiene", "does not contain"); }, op: "contains", negate: true, needs: 1 },
  { id: "equals", get label() { return t("es", "is"); }, op: "equals", negate: false, needs: 1 },
  { id: "notequals", get label() { return t("no es", "is not"); }, op: "equals", negate: true, needs: 1 },
  { id: "startsWith", get label() { return t("empieza por", "starts with"); }, op: "startsWith", negate: false, needs: 1 },
  { id: "hasvalue", get label() { return t("tiene valor", "has a value"); }, op: "empty", negate: true, needs: 0 },
  { id: "empty", get label() { return t("está vacío", "is empty"); }, op: "empty", negate: false, needs: 0 },
  { id: "gt", label: ">", op: "gt", negate: false, needs: 1 },
  { id: "gte", label: "≥", op: "gte", negate: false, needs: 1 },
  { id: "lt", label: "<", op: "lt", negate: false, needs: 1 },
  { id: "lte", label: "≤", op: "lte", negate: false, needs: 1 },
  { id: "between", get label() { return t("entre", "between"); }, op: "between", negate: false, needs: 2 },
];

export const operatorById = (id: string): OperatorDef => OPERATORS.find((o) => o.id === id) ?? OPERATORS[0];

export function operatorOf(c: Condition): OperatorDef {
  return OPERATORS.find((o) => o.op === c.op && o.negate === c.negate) ?? OPERATORS[0];
}

/** Texto del campo escrito por el usuario -> campo canónico («año» -> year; vacío -> cualquier campo). */
export function fieldFromText(text: string): string {
  const typed = text.trim();
  if (!typed || typed === "(cualquier campo)" || typed === "(any field)") return ANY_FIELD;
  const f = resolveFieldName(typed);
  return f === "century" ? "year" : f;
}

export function emptyCondition(): Condition {
  return { field: ANY_FIELD, op: "contains", value: "", negate: false };
}
