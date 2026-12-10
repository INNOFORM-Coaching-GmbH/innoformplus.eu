// Anbindung an die Innoform-Plus-Schnittstelle von E2G (Konzept 11.7, docs/lernpfad-konzept.md in innoform_co).
// Nur lesend, ohne Schlüssel. Wird beim Build abgerufen (statischer Export); ein täglicher Build im Workflow hält die Daten aktuell.
// Antwortet die Schnittstelle nicht mit „ok“ (z. B. 503 „disabled“, solange der Schalter lernpfad_oeffentlich live aus ist),
// bleiben die festen Angaben aus courses.ts und site.ts stehen – die Seite baut immer.
//
// Umgebung:
//   E2G_API=https://e2g-dev.innoform.eu/api/plus   andere Quelle (z. B. Dev); Vorgabe ist die Live-Schnittstelle
//   E2G_API=beispiel                               Beispieldaten aus src/data/e2g-beispiel.json (zum Testen)
//   E2G_API=aus                                    keine Abfrage

import beispiel from '@/data/e2g-beispiel.json';

export type E2gKurs = {
  id: number;
  titel: string;
  code: string;
  paket: boolean;
  preis: { netto: number; statt: number | null; waehrung: string } | null;
  lernzeit_minuten: number;
  stationen: number;
  zugang_monate: number;
  vorschau: { nr: number; titel: string; minuten: number; url: string }[];
  kurse?: unknown[];
  kursleitung: { name: string; position: string; firma: string; kurzprofil: string; bild: string; profil: string }[];
  url: string;
  kaufen: string;
  anfrage: string;
};

const QUELLE = process.env.E2G_API ?? 'https://api.innoform-coaching.de/plus';

let laden: Promise<Map<number, E2gKurs>> | undefined;

async function abrufen(): Promise<Map<number, E2gKurs>> {
  const leer = new Map<number, E2gKurs>();
  if (QUELLE === 'aus') return leer;
  let antwort: unknown;
  if (QUELLE === 'beispiel') antwort = beispiel;
  else {
    try {
      const r = await fetch(QUELLE, { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } });
      if (!r.ok) {
        console.warn(`[e2g-api] ${QUELLE} antwortet ${r.status} – feste Kursdaten bleiben`);
        return leer;
      }
      antwort = await r.json();
    } catch (e) {
      console.warn(`[e2g-api] ${QUELLE} nicht erreichbar (${(e as Error).message}) – feste Kursdaten bleiben`);
      return leer;
    }
  }
  const a = antwort as { status?: string; kurse?: E2gKurs[] };
  if (a?.status !== 'ok' || !Array.isArray(a.kurse)) {
    console.warn(`[e2g-api] unerwartete Antwort von ${QUELLE} – feste Kursdaten bleiben`);
    return leer;
  }
  // Nur Links auf Innoform-Adressen übernehmen
  const sicher = (u: string) => /^https:\/\/([a-z0-9-]+\.)*innoform(-coaching)?\.(de|eu)\//i.test(u);
  const kurse = a.kurse.filter((k) => Number.isInteger(k?.id) && sicher(k.kaufen) && sicher(k.url) && sicher(k.anfrage));
  console.log(`[e2g-api] ${kurse.length} Kurse aus ${QUELLE === 'beispiel' ? 'Beispieldaten' : QUELLE}`);
  return new Map(kurse.map((k) => [k.id, { ...k, vorschau: (k.vorschau ?? []).filter((v) => sicher(v.url)) }]));
}

/** Alle veröffentlichten Kurse aus E2G, je Event-ID; leer, wenn die Schnittstelle nicht verfügbar ist */
export const e2gKurse = () => (laden ??= abrufen());

/** Daten eines Kurses aus E2G, sofern die Schnittstelle ihn liefert */
export const e2gKurs = async (eventId?: number) => (eventId ? (await e2gKurse()).get(eventId) : undefined);
