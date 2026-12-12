import { t, uiLocale } from "../i18n";
import { itemTypeEnglishLabel, itemTypeLabel } from "../model/itemTypes";
import type { LibraryIndex } from "../index/LibraryIndex";
import type { ZoteroCreator, ZoteroItem } from "../model/types";
import { norm } from "./text";

/** Pseudocampo para los términos sin `@campo:` (busca en todos los campos). */
export const ANY_FIELD = "*";

/** Alias y nombres cortos -> campo canónico. Claves ya normalizadas. */
const ALIASES: Record<string, string> = {
  autor: "author", autores: "author", author: "author",
  editor: "editor", editores: "editor",
  traductor: "translator", traductores: "translator", translator: "translator",
  director: "director", directores: "director",
  creador: "creator", creadores: "creator", creator: "creator",
  ano: "year", anio: "year", year: "year",
  siglo: "century", century: "century",
  fecha: "date", date: "date",
  titulo: "title", title: "title",
  tipo: "itemType", itemtype: "itemType",
  coleccion: "collection", colecciones: "collection", collection: "collection",
  etiqueta: "tag", etiquetas: "tag", tag: "tag", tags: "tag",
  clave: "key", key: "key",
  resumen: "abstractNote", abstract: "abstractNote",
  editorial: "publisher",
  revista: "publicationTitle", publicacion: "publicationTitle",
  libro: "bookTitle",
  idioma: "language", lengua: "language",
  lugar: "place",
  volumen: "volume",
  edicion: "edition",
  paginas: "pages",
  serie: "series",
  universidad: "university",
  numero: "issue", doi: "DOI", isbn: "ISBN", issn: "ISSN", url: "url",
  archivo: "archive", ubicacion: "archiveLocation", biblioteca: "libraryCatalog",
  derechos: "rights", extra: "extra", acceso: "accessDate", abreviatura: "journalAbbreviation",
  seccion: "section", informe: "reportNumber", institucion: "institution",
  "fecha de acceso": "accessDate", "titulo de publicacion": "publicationTitle",
  "titulo del libro": "bookTitle", "numero de paginas": "numPages",
  blogtitle: "blogTitle", "titulo del blog": "blogTitle",
  callnumber: "callNumber", "signatura topografica": "callNumber",
  casename: "caseName", "nombre del caso": "caseName",
  citationkey: "citationKey", "clave de cita": "citationKey",
  code: "code", codigo: "code",
  codenumber: "codeNumber", "numero de codigo": "codeNumber",
  committee: "committee", comite: "committee",
  court: "court", tribunal: "court",
};

/** Campos virtuales que no son un campo escalar de Zotero. */
const VIRTUAL = new Set(["author", "editor", "translator", "director", "creator", "year", "century", "date", "title", "itemType", "collection", "tag", "key"]);

/** Nombres amigables para autocompletar tras `@`. */
export const FIELD_SUGGESTIONS = [
  "autor", "editor", "traductor", "director", "creador", "año", "siglo", "fecha", "título", "tipo",
  "colección", "etiqueta", "clave", "resumen", "editorial", "revista", "libro", "idioma", "lugar",
  "volumen", "edición", "páginas", "serie", "universidad", "número", "DOI", "ISBN", "ISSN", "URL", "archivo", "ubicación", "biblioteca", "derechos", "extra", "fecha de acceso", "abreviatura", "sección", "informe", "institución", "número de páginas", "título del blog", "signatura topográfica", "nombre del caso", "clave de cita", "código", "número de código", "comité", "tribunal",
];

/**
 * Resuelve el nombre escrito por el usuario. Devuelve el campo canónico (virtual
 * o alias) o el nombre tal cual, para casarlo después sin distinguir mayúsculas
 * con los campos reales de Zotero (`publicationTitle`, `ISBN`…).
 */
export function resolveFieldName(name: string): string {
  const normalized = norm(name);
  const qualified = /^(.*?)\s+\(([\p{L}\p{N}_]+)\)$/u.exec(name.trim());
  if (qualified) {
    const canonical = CANONICAL_FIELDS.get(norm(qualified[2]));
    if (canonical && [spanishFieldLabel(canonical), ENGLISH_FIELD_LABELS[canonical]].some(label => label && norm(label) === norm(qualified[1]))) {
      return canonical;
    }
  }
  if (Object.prototype.hasOwnProperty.call(ALIASES, normalized)) return ALIASES[normalized];
  return CANONICAL_FIELDS.get(normalized) ?? LABEL_ALIASES.get(normalized) ?? name;
}

export function isVirtualField(canonical: string): boolean {
  return VIRTUAL.has(canonical);
}

export interface EvalContext {
  collectionName(key: string): string;
}

export function contextOf(index: LibraryIndex): EvalContext {
  return { collectionName: (key) => index.collections.get(key)?.name ?? key };
}

function creatorStrings(creators: ZoteroCreator[]): string[] {
  const out: string[] = [];
  for (const c of creators) {
    const first = c.firstName ?? "";
    const last = c.lastName ?? "";
    if (c.name) out.push(c.name);
    if (first || last) {
      out.push(`${first} ${last}`.trim());
      out.push(`${last}, ${first}`.replace(/, $/, ""));
    }
  }
  return out;
}

/**
 * Valores de un campo para un ítem (varios si el campo es multivalor, como los
 * autores). Con `comparing` se devuelven solo valores aptos para >, <, entre.
 */
export function fieldValues(item: ZoteroItem, field: string, ctx: EvalContext, comparing = false): string[] {
  switch (field) {
    case ANY_FIELD:
      return [...Object.values(item.fields), item.title, ...creatorStrings(item.creators), ...item.tags.map((t) => t.tag)];
    case "author":
    case "editor":
    case "translator":
    case "director":
      return creatorStrings(item.creators.filter((c) => c.creatorType === field));
    case "creator":
      return creatorStrings(item.creators);
    case "year":
    case "century":
      return item.year !== undefined ? [String(item.year)] : [];
    case "date":
      return comparing ? (item.isoDate ? [item.isoDate] : []) : [item.isoDate, item.fields.date].filter((v): v is string => !!v);
    case "title":
      return item.title ? [item.title] : [];
    case "itemType":
      return [item.itemType, itemTypeLabel(item.itemType), itemTypeEnglishLabel(item.itemType)];
    case "collection":
      return item.collections.map((k) => ctx.collectionName(k));
    case "tag":
      return item.tags.map((t) => t.tag);
    case "key":
      return [item.key];
    default: {
      const wanted = norm(field);
      for (const [k, v] of Object.entries(item.fields)) if (norm(k) === wanted) return v ? [v] : [];
      return [];
    }
  }
}

/** Nombres de campo reales presentes en la biblioteca (para avisar de campos desconocidos). */
export function knownFieldNames(index: LibraryIndex): Set<string> {
  const out = new Set<string>();
  for (const item of index.items.values()) for (const k of Object.keys(item.fields)) out.add(norm(k));
  return out;
}

/** Etiquetas de campos de Zotero según la localización es-ES. */
const FIELD_LABELS: Record<string, string> = {
  itemType: "Tipo de elemento", title: "Título", dateAdded: "Fecha de adición", dateModified: "Modificado",
  source: "Fuente", notes: "Notas", tags: "Etiquetas", attachments: "Adjuntos", related: "Relacionado",
  url: "URL", rights: "Licencia", series: "Serie", volume: "Volumen", issue: "Número", edition: "Edición",
  place: "Lugar", publisher: "Editorial", pages: "Páginas", ISBN: "ISBN", publicationTitle: "Publicación", ISSN: "ISSN",
  date: "Fecha", section: "Sección", callNumber: "Signatura", archiveLocation: "Posición en archivo", distributor: "Distribuidor",
  extra: "Adicional", journalAbbreviation: "Abrev. de revista", DOI: "DOI", accessDate: "Accedido", seriesTitle: "Título de la serie",
  seriesText: "Texto de la serie", seriesNumber: "Número de la serie", institution: "Institución", reportType: "Tipo de informe",
  code: "Código", session: "Sesión", legislativeBody: "Cuerpo legislativo", history: "Historia", reporter: "Acta judicial", court: "Juzgado",
  numberOfVolumes: "Número de volúmenes", committee: "Comité", assignee: "Responsable", patentNumber: "Número de patente",
  priorityNumbers: "Números de prioridad", issueDate: "Fecha de publicación", references: "Referencias", legalStatus: "Estado legal",
  codeNumber: "Número de código", artworkMedium: "Medio", number: "Número", artworkSize: "Tamaño de la obra",
  libraryCatalog: "Catálogo de biblioteca", videoRecordingFormat: "Formato", interviewMedium: "Medio", letterType: "Tipo",
  manuscriptType: "Tipo", mapType: "Tipo", scale: "Escala", thesisType: "Tipo", websiteType: "Tipo de página web",
  audioRecordingFormat: "Formato", label: "Etiqueta", presentationType: "Tipo", meetingName: "Nombre de la reunión",
  studio: "Estudio", runningTime: "Duración", network: "Red", postType: "Tipo de mensaje", audioFileType: "Tipo de archivo",
  versionNumber: "Versión", system: "Sistema", company: "Compañía", conferenceName: "Nombre de la conferencia",
  encyclopediaTitle: "Título de la enciclopedia", dictionaryTitle: "Título del diccionario", language: "Idioma",
  programmingLanguage: "Lenguaje de programación", university: "Universidad", abstractNote: "Resumen", websiteTitle: "Título de página web",
  reportNumber: "Número de informe", billNumber: "Número de propuesta de ley", codeVolume: "Volumen del código",
  codePages: "Páginas del código", dateDecided: "Fecha de sentencia", reporterVolume: "Volumen de las actas",
  firstPage: "Primera página", documentNumber: "Número de documento", dateEnacted: "Fecha de entrada en vigor",
  publicLawNumber: "Número de ley pública", country: "País", applicationNumber: "Número de solicitud",
  forumTitle: "Título de foro o lista de correo", episodeNumber: "Número de episodio", blogTitle: "Título del blog",
  medium: "Medio", caseName: "Nombre del caso", nameOfAct: "Nombre de la ley", subject: "Asunto",
  proceedingsTitle: "Título de las actas", bookTitle: "Título del libro", shortTitle: "Título corto", docketNumber: "Número de expediente",
  numPages: "Número de páginas", programTitle: "Título del programa", issuingAuthority: "Entidad emisora",
  filingDate: "Fecha de solicitud", genre: "Género", archive: "Archivo", attachmentPDF: "Adjunto PDF", repository: "Repositorio",
  repositoryLocation: "Ubicación del repositorio", archiveID: "ID de archivo", citationKey: "Clave de cita",
  identifier: "Identificador", type: "Tipo", format: "Formato", status: "Estado", authority: "Autoridad",
  organization: "Organización", feed: "Canal", originalDate: "Fecha original", originalPlace: "Lugar original", originalPublisher: "Editorial original",
};

const ENGLISH_FIELD_LABELS: Record<string, string> = {
  author: "Author", editor: "Editor", translator: "Translator", director: "Director", creator: "Creator",
  year: "Year", century: "Century", collection: "Collection", tag: "Tag", key: "Key",
  itemType: "Item Type", title: "Title", dateAdded: "Date Added", dateModified: "Date Modified",
  source: "Source", notes: "Notes", tags: "Tags", attachments: "Attachments", related: "Related",
  url: "URL", rights: "Rights", series: "Series", volume: "Volume", issue: "Issue", edition: "Edition",
  place: "Place", publisher: "Publisher", pages: "Pages", ISBN: "ISBN", publicationTitle: "Publication", ISSN: "ISSN",
  date: "Date", section: "Section", callNumber: "Call Number", archiveLocation: "Archive Location", distributor: "Distributor",
  extra: "Extra", journalAbbreviation: "Journal Abbreviation", DOI: "DOI", accessDate: "Accessed", seriesTitle: "Series Title",
  seriesText: "Series Text", seriesNumber: "Series Number", institution: "Institution", reportType: "Report Type",
  code: "Code", session: "Session", legislativeBody: "Legislative Body", history: "History", reporter: "Reporter", court: "Court",
  numberOfVolumes: "Number of Volumes", committee: "Committee", assignee: "Assignee", patentNumber: "Patent Number",
  priorityNumbers: "Priority Numbers", issueDate: "Issue Date", references: "References", legalStatus: "Legal Status",
  codeNumber: "Code Number", artworkMedium: "Artwork Medium", number: "Number", artworkSize: "Artwork Size",
  libraryCatalog: "Library Catalog", videoRecordingFormat: "Video Recording Format", interviewMedium: "Interview Medium", letterType: "Letter Type",
  manuscriptType: "Manuscript Type", mapType: "Map Type", scale: "Scale", thesisType: "Thesis Type", websiteType: "Website Type",
  audioRecordingFormat: "Audio Recording Format", label: "Label", presentationType: "Presentation Type", meetingName: "Meeting Name",
  studio: "Studio", runningTime: "Running Time", network: "Network", postType: "Post Type", audioFileType: "Audio File Type",
  versionNumber: "Version", system: "System", company: "Company", conferenceName: "Conference Name",
  encyclopediaTitle: "Encyclopedia Title", dictionaryTitle: "Dictionary Title", language: "Language",
  programmingLanguage: "Programming Language", university: "University", abstractNote: "Abstract", websiteTitle: "Website Title",
  reportNumber: "Report Number", billNumber: "Bill Number", codeVolume: "Code Volume",
  codePages: "Code Pages", dateDecided: "Date Decided", reporterVolume: "Reporter Volume",
  firstPage: "First Page", documentNumber: "Document Number", dateEnacted: "Date Enacted",
  publicLawNumber: "Public Law Number", country: "Country", applicationNumber: "Application Number",
  forumTitle: "Forum or Listserv Title", episodeNumber: "Episode Number", blogTitle: "Blog Title",
  medium: "Medium", caseName: "Case Name", nameOfAct: "Name of Act", subject: "Subject",
  proceedingsTitle: "Proceedings Title", bookTitle: "Book Title", shortTitle: "Short Title", docketNumber: "Docket Number",
  numPages: "Number of Pages", programTitle: "Program Title", issuingAuthority: "Issuing Authority",
  filingDate: "Filing Date", genre: "Genre", archive: "Archive", attachmentPDF: "PDF Attachment", repository: "Repository",
  repositoryLocation: "Repository Location", archiveID: "Archive ID", citationKey: "Citation Key",
  identifier: "Identifier", type: "Type", format: "Format", status: "Status", authority: "Authority",
  organization: "Organization", feed: "Feed", originalDate: "Original Date", originalPlace: "Original Place", originalPublisher: "Original Publisher",
};

const CANONICAL_FIELDS = new Map(Object.keys(ENGLISH_FIELD_LABELS).map(id => [norm(id), id]));
const LABEL_ALIASES = new Map<string, string | undefined>();
for (const labels of [FIELD_LABELS, ENGLISH_FIELD_LABELS]) {
  for (const [id, label] of Object.entries(labels)) {
    const key = norm(label);
    const previous = LABEL_ALIASES.get(key);
    LABEL_ALIASES.set(key, !LABEL_ALIASES.has(key) || previous === id ? id : undefined);
  }
}

function spanishFieldLabel(canonical: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(FIELD_LABELS, canonical)
    ? FIELD_LABELS[canonical]
    : FIELD_SUGGESTIONS.find(entry => ALIASES[norm(entry)] === canonical);
}

/** Los campos desconocidos conservan su identificador. */
export function fieldLabel(name: string): string {
  const canonical = resolveFieldName(name);
  const spanish = spanishFieldLabel(canonical) ?? name;
  const english = Object.prototype.hasOwnProperty.call(ENGLISH_FIELD_LABELS, canonical) ? ENGLISH_FIELD_LABELS[canonical] : name;
  const label = t(spanish, english);
  return label.charAt(0).toLocaleUpperCase(uiLocale()) + label.slice(1);
}
