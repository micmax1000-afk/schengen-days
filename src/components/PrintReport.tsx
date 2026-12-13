import { useEffect, useState } from "react";
import {
  ComplianceStatus,
  Trip,
  isOngoing,
  sortTripsDesc,
  todayISO,
  tripDuration,
} from "../utils/calculator";
import { useLanguage } from "../i18n/LanguageContext";
import { savePdf } from "../utils/pdfReport";

interface Props {
  trips: Trip[];
  status: ComplianceStatus;
  onClose: () => void;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Anteprima report viaggi a tutto schermo, dentro l'app: si chiude con
 * il pulsante Chiudi, con Esc o con il tasto Indietro di Android
 * (pushState + popstate). "Salva PDF" genera un vero file PDF e lo
 * condivide/salva tramite il sistema. Prima il pulsante PDF apriva una
 * finestra di stampa: nella WebView non si salvava e non si tornava
 * indietro.
 */
export default function PrintReport({ trips, status, onClose }: Props) {
  const { t, isRtl } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const today = todayISO();
  const sorted = sortTripsDesc(trips);
  const totalDays = sorted.reduce((sum, trip) => {
    if (isOngoing(trip) && trip.entry > today) return sum;
    return sum + Math.max(0, tripDuration(trip));
  }, 0);

  useEffect(() => {
    window.history.pushState({ stampdaysReport: true }, "");
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.history.back();
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const rows = sorted.map((trip) => {
    const futureWithoutExit = isOngoing(trip) && trip.entry > today;
    return {
      id: trip.id,
      entry: formatDate(trip.entry),
      exit: futureWithoutExit
        ? t.plannedLabel
        : isOngoing(trip)
          ? t.ongoingLabel
          : formatDate(trip.exit!),
      days: futureWithoutExit ? "—" : String(tripDuration(trip)),
      note: trip.note ?? "",
    };
  });
  const totalLine = `${t.totalLast180}: ${status.used} / 90 · ${t.daysRemaining}: ${status.remaining} · ${t.tripsTitle}: ${totalDays} ${t.daysUnit}`;

  const handleSave = async () => {
    setSaving(true);
    setSaveError(false);
    try {
      await savePdf(
        {
          title: t.appTitle,
          subtitle: `${t.appSubtitle} — ${t.tripsTitle} (${formatDate(today)})`,
          headers: [t.entryDate, t.exitDate, t.daysUnit, t.note],
          rows: rows.map((r) => [r.entry, r.exit, r.days, r.note]),
          totalLine,
          note: t.disclaimer,
          rtl: isRtl,
        },
        `stampdays-viaggi-${today}.pdf`
      );
    } catch (err) {
      // Annullamento da parte dell'utente: nessun messaggio.
      const name = err instanceof Error ? err.name : "";
      const message = err instanceof Error ? err.message : String(err);
      if (name !== "AbortError" && !/cancel/i.test(message)) {
        setSaveError(true);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="report-overlay" role="dialog" aria-modal="true" aria-label={`PDF — ${t.tripsTitle}`}>
      <div className="report-overlay__bar">
        <button
          type="button"
          className="report-overlay__close"
          onClick={() => window.history.back()}
        >
          ← {t.closeLabel}
        </button>
        <span className="report-overlay__title">PDF</span>
        <span className="report-overlay__spacer" aria-hidden="true" />
      </div>
      <div className="report-overlay__body">
        <section className="print-report">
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
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.entry}</td>
                  <td>{r.exit}</td>
                  <td>{r.days}</td>
                  <td>{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="print-report__total">{totalLine}</p>
          <p className="print-report__note">{t.disclaimer}</p>
        </section>
      </div>
      {saveError && (
        <p className="report-overlay__error" role="alert">
          {t.pdfSaveError}
        </p>
      )}
      <div className="report-overlay__actions">
        <button
          type="button"
          className="report-overlay__save"
          onClick={handleSave}
          disabled={saving}
        >
          {t.savePdfLabel}
        </button>
        <button
          type="button"
          className="report-overlay__back"
          onClick={() => window.history.back()}
        >
          {t.closeLabel}
        </button>
      </div>
    </div>
  );
}
