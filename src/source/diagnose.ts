import { t } from "../i18n";
import type { HttpClient } from "./http";
import { ZOTERO_HEADERS } from "./LocalApiSource";
import { validateLibraryPath, ZOTERO_LOCAL_API_URL } from "./endpoint";

export interface Transport {
  name: string;
  http: HttpClient;
}

export interface Probe {
  transport: string;
  host: string;
  kind: "ping" | "api";
  url: string;
  /** Estado HTTP si hubo respuesta */
  status?: number;
  /** Error de red si no la hubo */
  error?: string;
}

export interface Diagnosis {
  probes: Probe[];
  workingBaseUrl?: string;
  workingTransport?: string;
  verdict: string;
}

const REFUSED = /ERR_CONNECTION_REFUSED|ECONNREFUSED/i;
const EMPTY = /ERR_EMPTY_RESPONSE|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ECONNRESET|socket hang up/i;
const TIMEOUT = /timeout|ERR_TIMED_OUT/i;

async function probe(
  t: Transport,
  host: string,
  kind: Probe["kind"],
  url: string,
  headers?: Record<string, string>,
): Promise<Probe> {
  try {
    const res = await t.http({ url, headers });
    return { transport: t.name, host, kind, url, status: res.status };
  } catch (e) {
    return { transport: t.name, host, kind, url, error: (e as Error)?.message ?? String(e) };
  }
}

/** Comprueba la API local oficial con los transportes disponibles, sin buscar otros destinos. */
export async function diagnoseConnection(
  transports: Transport[],
  libraryPath: string,
): Promise<Diagnosis> {
  let lib: string;
  try {
    lib = validateLibraryPath(libraryPath);
  } catch (error) {
    return { probes: [], verdict: (error as Error).message };
  }
  const url = new URL(ZOTERO_LOCAL_API_URL);
  const port = url.port;
  const probes: Probe[] = [];
  for (const transport of transports) {
    probes.push(await probe(transport, url.hostname, "ping", ZOTERO_LOCAL_API_URL, ZOTERO_HEADERS));
    probes.push(await probe(transport, url.hostname, "api", `${ZOTERO_LOCAL_API_URL}${lib}/items?limit=1`, ZOTERO_HEADERS));
  }

  const working = probes.find((p) => p.kind === "api" && p.status === 200);
  if (working) {
    const viaNode = working.transport !== transports[0]?.name;
    const parts = [t(`Funciona con ${ZOTERO_LOCAL_API_URL} usando ${working.transport}.`, `Connected to ${ZOTERO_LOCAL_API_URL} using ${working.transport}.`)];
    if (viaNode) parts.push(t("El plugin usa esa vía automáticamente cuando la de Obsidian falla.", "The plugin uses that transport automatically when the Obsidian transport fails."));
    return { probes, workingBaseUrl: ZOTERO_LOCAL_API_URL, workingTransport: working.transport, verdict: parts.join(" ") };
  }

  const answered = probes.find((p) => p.status !== undefined);
  if (answered) {
    const api = probes.find((p) => p.kind === "api" && p.status !== undefined && p.host === answered.host);
    if (api?.status === 403) {
      return {
        probes,
        verdict:
          t("Zotero está abierto, pero la API local está desactivada. Actívala en Zotero > Ajustes > Avanzado > «Permitir que otras aplicaciones de este equipo se comuniquen con Zotero» y reintenta.", "Zotero is open, but the local API is disabled. In Zotero > Settings > Advanced, enable “Allow other applications on this computer to communicate with Zotero” and try again."),
      };
    }
    if (api?.status === 404) {
      return {
        probes,
        verdict: t("Zotero responde, pero no encuentra la biblioteca. Revisa la ruta (users/0) o actualiza a Zotero 7, que es el que incluye la API local.", "Zotero responded but could not find the library. Check the path (users/0) or update to Zotero 7, which includes the local API."),
      };
    }
    return { probes, verdict: t(`Algo responde en el puerto ${port}, pero la API local devolvió el estado ${api?.status ?? "desconocido"}.`, `Something responded on port ${port}, but the local API returned status ${api?.status ?? "unknown"}.`) };
  }

  const errors = probes.map((p) => p.error ?? "");
  if (errors.every((e) => REFUSED.test(e))) {
    return {
      probes,
      verdict:
        t(`Nada escucha en el puerto ${port} (conexión rechazada en todas las pruebas). Causas probables: Zotero está cerrado o su servidor local está desactivado.`, `Nothing is listening on port ${port} (all tests reported a refused connection). Zotero is likely closed or its local server is disabled.`),
    };
  }
  if (errors.some((e) => EMPTY.test(e))) {
    return {
      probes,
      verdict:
        t(
        `Algo escucha en el puerto ${port}, pero cierra la conexión sin responder. Eso no es lo que hace Zotero cuando funciona. Causas probables: otro programa ocupa ese puerto, un antivirus o proxy intercepta el tráfico local, o Zotero está bloqueado. ` +
          "Comprueba qué proceso usa el puerto (en Windows: netstat -ano | findstr 23119, y luego tasklist /FI \"PID eq <número>\"), prueba http://localhost:23119/api/ en el navegador y reinicia Zotero.",
        `Something is listening on port ${port}, but it closes the connection without responding. Another program may be using the port, antivirus software or a proxy may be intercepting local traffic, or Zotero may be unresponsive. ` +
          "Check which process is using the port (on Windows, run netstat -ano | findstr 23119, then tasklist /FI \"PID eq <number>\"), try http://localhost:23119/api/ in your browser, and restart Zotero.",
      ),
    };
  }
  if (errors.some((e) => TIMEOUT.test(e))) {
    return { probes, verdict: t(`La conexión al puerto ${port} se queda sin respuesta (tiempo agotado). Puede ser un cortafuegos o que Zotero esté bloqueado.`, `The connection to port ${port} timed out. A firewall may be blocking it, or Zotero may be unresponsive.`) };
  }
  return { probes, verdict: t("No se pudo conectar y los errores no encajan con un caso conocido; mira el detalle de cada prueba.", "Could not connect. The errors do not match a known case. See the details of each test.") };
}

export function renderDiagnosis(d: Diagnosis): string {
  const rows = d.probes.map(
    (p) =>
      `- ${p.transport} · ${p.host} · ${p.kind === "ping" ? t("servidor", "server") : t("API local", "local API")}: ${
        p.status !== undefined ? t(`respuesta ${p.status}`, `response ${p.status}`) : t(`sin respuesta (${p.error})`, `no response (${p.error})`)
      }`,
  );
  return [t("# Diagnóstico de conexión con Zotero", "# Zotero connection diagnosis"), "", `**${d.verdict}**`, "", ...rows, ""].join("\n");
}
