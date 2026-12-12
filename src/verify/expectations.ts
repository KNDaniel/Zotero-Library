import { t } from "../i18n";
/**
 * Referencias sintéticas para comprobar las reglas candidatas de nombres de imagen.
 *
 * En el segundo caso el número del nombre no coincide con la etiqueta de página.
 */
export interface ImageNameExpectation {
  annotationKey: string;
  /** Nombre sin extensión ni carpeta */
  expected: string;
  note: string;
}

export const IMAGE_NAME_EXPECTATIONS: ImageNameExpectation[] = [
  { annotationKey: "ANN00001", expected: "ATTACH01-8-x98-y662", get note() { return t("página 8 de la muestra sintética", "page 8 of the synthetic sample"); } },
  { annotationKey: "ANN00002", expected: "ATTACH01-49-x139-y630", get note() { return t("página 49 de la muestra sintética", "page 49 of the synthetic sample"); } },
];
