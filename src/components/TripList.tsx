import { Trip, tripDuration, sortTripsDesc, isOngoing, simulateStay, todayISO } from "../utils/calculator";
import { useLanguage } from "../i18n/LanguageContext";
import { flagImageUrl } from "../data/schengenCountries";

interface Props {
  trips: Trip[];
  onRemove: (id: string) => void;
  onEdit: (trip: Trip) => void;
  editingId?: string | null;
  /** Giorni rimanenti attuali (calcolati sull'insieme di tutti i viaggi), usati per il conto alla rovescia del viaggio in corso. */
  remainingDays: number;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

export default function TripList({ trips, onRemove, onEdit, editingId, remainingDays }: Props) {
  const { t } = useLanguage();

  if (trips.length === 0) {
    return (
      <section className="trips">
        <h2 className="trips__title">{t.tripsTitle}</h2>
        <p className="trip-list__empty">{t.noTrips}</p>
      </section>
    );
  }

  const sorted = sortTripsDesc(trips);

  // Report PDF: copia la sezione .print-report (nascosta a schermo) in una
  // finestra di stampa dedicata. Nella WebView Android window.open può
  // essere bloccato o restituire null: in quel caso fallback a
  // window.print() sulla pagina corrente, dove @media print mostra solo
  // il report. Nessuna dipendenza aggiuntiva.
  const handlePrintPdf = () => {
    const report = document.querySelector(".print-report");
    const win = window.open("", "_blank");
    if (!win || !report) {
      window.print();
      return;
    }
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>StampDays — PDF</title>` +
        `<style>body{font-family:system-ui,sans-serif;color:#0b1f3a;margin:32px}` +
        `h1{font-size:1.4rem;margin:0 0 2px;color:#00339c}` +
        `h2{font-size:1rem;margin:0 0 14px;color:#5a6b82;font-weight:600}` +
        `table{width:100%;border-collapse:collapse;font-size:.9rem}` +
        `th,td{border-bottom:1px solid #d7e0ee;padding:7px 8px;text-align:start}` +
        `th{color:#00339c}.print-report__total{margin-top:14px;font-weight:700}` +
        `.print-report__note{margin-top:18px;font-size:.75rem;color:#5a6b82}</style>` +
        `</head><body>${report.innerHTML}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <section className="trips">
      <h2 className="trips__title">
        {t.tripsTitle} <span className="trips__count">{trips.length}</span>
        <button
          type="button"
          className="trips__pdf"
          onClick={handlePrintPdf}
          aria-label={`${t.tripsTitle} — PDF`}
        >
          PDF
        </button>
      </h2>
      <ul className="trip-list">
        {sorted.map((trip) => {
          const ongoing = isOngoing(trip);
          const planned = trip.entry > todayISO();
          // Vecchio viaggio futuro senza uscita: non è "in corso", niente
          // durata negativa né conto alla rovescia.
          const futureWithoutExit = planned && ongoing;
          const countdownLevel = remainingDays <= 3 ? "over" : remainingDays <= 20 ? "warning" : "ok";
          let deadlineISO: string | null = null;
          if (ongoing && !futureWithoutExit) {
            const others = trips.filter((t2) => t2.id !== trip.id);
            const sim = simulateStay(others, trip.entry);
            if (!sim.alreadyOverAtEntry) deadlineISO = sim.maxExit;
          }
          return (
            <li
              key={trip.id}
              className={`trip-list__item${planned ? " trip-list__item--planned" : ""}${
                editingId === trip.id ? " trip-list__item--editing" : ""
              }`}
            >
              <div className="trip-list__row">
                <span className="trip-list__main">
                  <span className="trip-list__dates">
                    {formatDate(trip.entry)} → {futureWithoutExit ? t.plannedLabel : ongoing ? t.ongoingLabel : formatDate(trip.exit!)}
                  </span>
                  <span className="trip-list__meta">
                    {(trip.entryCountry || trip.exitCountry) && (
                      <span className="trip-list__flags">
                        {trip.entryCountry && (
                          <img className="trip-list__flag" src={flagImageUrl(trip.entryCountry)} alt={trip.entryCountry} width={20} height={20} />
                        )}
                        {trip.exitCountry && trip.exitCountry !== trip.entryCountry && (
                          <>
                            <span className="trip-list__flag-arrow">→</span>
                            <img className="trip-list__flag" src={flagImageUrl(trip.exitCountry)} alt={trip.exitCountry} width={20} height={20} />
                          </>
                        )}
                      </span>
                    )}
                    {futureWithoutExit ? (
                      <span className="trip-list__days">{t.plannedNeedsExit}</span>
                    ) : (
                      <span className={`trip-list__days${ongoing ? " trip-list__days--ongoing" : ""}`}>
                        {tripDuration(trip)} {t.daysUnit}
                      </span>
                    )}
                    {planned && <span className="trip-list__badge">{t.plannedLabel}</span>}
                  </span>
                </span>
                <button className="trip-list__edit" onClick={() => onEdit(trip)} aria-label={t.editTrip}>
                  ✎
                </button>
                <button
                  className="trip-list__remove"
                  onClick={() => onRemove(trip.id)}
                  aria-label={t.deleteTrip}
                >
                  ✕
                </button>
              </div>
              {ongoing && !futureWithoutExit && (
                <p className={`trip-list__countdown trip-list__countdown--${countdownLevel}`}>
                  {t.countdownPrefix} {Math.max(0, remainingDays)} {t.daysUnit}
                  {deadlineISO && ` (${t.countdownUntil} ${formatDate(deadlineISO)})`}
                </p>
              )}
              {trip.note && <p className="trip-list__note">{trip.note}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
