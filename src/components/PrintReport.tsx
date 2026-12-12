import {
  ComplianceStatus,
  Trip,
  isOngoing,
  sortTripsDesc,
  todayISO,
  tripDuration,
} from "../utils/calculator";
import { useLanguage } from "../i18n/LanguageContext";

interface Props {
  trips: Trip[];
  status: ComplianceStatus;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Report dei viaggi per la stampa/PDF: nascosto a schermo, è l'unico
 * contenuto mostrato da @media print. Il pulsante PDF in TripList lo
 * copia in una finestra di stampa; se window.open è bloccato (WebView
 * Android), il fallback è window.print() su questa pagina, dove il CSS
 * di stampa lascia visibile solo questa sezione.
 */
export default function PrintReport({ trips, status }: Props) {
  const { t } = useLanguage();
  const today = todayISO();
  const sorted = sortTripsDesc(trips);
  const totalDays = sorted.reduce((sum, trip) => {
    // Viaggio futuro senza uscita: durata non definita, escluso dal totale.
    if (isOngoing(trip) && trip.entry > today) return sum;
    return sum + Math.max(0, tripDuration(trip));
  }, 0);

  return (
    <section className="print-report" aria-hidden="true">
      <h1>{t.appTitle}</h1>
      <h2>
        {t.appSubtitle} — {t.tripsTitle} ({formatDate(today)})
      </h2>
      <table>
        <thead>
          <tr>
            <th>{t.entryDate}</th>
            <th>{t.exitDate}</th>
            <th>{t.daysUnit}</th>
            <th>{t.note}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((trip) => {
            const futureWithoutExit = isOngoing(trip) && trip.entry > today;
            return (
              <tr key={trip.id}>
                <td>{formatDate(trip.entry)}</td>
                <td>
                  {futureWithoutExit
                    ? t.plannedLabel
                    : isOngoing(trip)
                      ? t.ongoingLabel
                      : formatDate(trip.exit!)}
                </td>
                <td>{futureWithoutExit ? "—" : tripDuration(trip)}</td>
                <td>{trip.note ?? ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="print-report__total">
        {t.totalLast180}: {status.used} / 90 · {t.daysRemaining}: {status.remaining} ·{" "}
        {t.tripsTitle}: {totalDays} {t.daysUnit}
      </p>
      <p className="print-report__note">{t.disclaimer}</p>
    </section>
  );
}
