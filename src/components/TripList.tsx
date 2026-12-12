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
  onShowPdf: () => void;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

export default function TripList({ trips, onRemove, onEdit, editingId, remainingDays, onShowPdf }: Props) {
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

  return (
    <section className="trips">
      <h2 className="trips__title">
        {t.tripsTitle} <span className="trips__count">{trips.length}</span>
        <button
          type="button"
          className="trips__pdf"
          onClick={onShowPdf}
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
