import { useState } from "react";
import {
  ComplianceStatus,
  Trip,
  addDaysISO,
  currentTripProjection,
  expiringWindowDays,
  firstOverLimitDay,
  getSummaryState,
  windowStartISO,
} from "../utils/calculator";
import { useLanguage } from "../i18n/LanguageContext";
import { Lang } from "../i18n/translations";

interface Props {
  status: ComplianceStatus;
  trips: Trip[];
  onEnterToday: () => void;
  onExitToday: () => void;
}

/** Data breve gg/mm/aa, solo per i dettagli. */
function formatShort(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

const RU_MONTHS_GENITIVE = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

/** Data principale con il mese per esteso, nel formato della lingua. */
function formatLong(iso: string, lang: Lang, months: string[]): string {
  const [y, m, d] = iso.split("-").map(Number);
  const month = months[m - 1];
  switch (lang) {
    case "en":
      return `${month} ${d}, ${y}`;
    case "zh":
      return `${y}年${m}月${d}日`;
    case "ru":
      return `${d} ${RU_MONTHS_GENITIVE[m - 1]} ${y}`;
    case "es":
    case "pt":
      return `${d} de ${month.toLowerCase()} de ${y}`;
    case "he":
      return `${d} ב${month} ${y}`;
    default:
      return `${d} ${month.toLowerCase()} ${y}`;
  }
}

export default function Summary({ status, trips, onEnterToday, onExitToday }: Props) {
  const { t, lang } = useLanguage();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const state = getSummaryState(trips);
  const { kind } = state;
  const long = (iso: string) => formatLong(iso, lang, t.months);

  const statusText =
    kind === "over"
      ? t.statusOver
      : status.level === "warning"
        ? t.statusWarning
        : status.level === "full" || kind === "waiting" || kind === "lastDay"
          ? t.statusFullShort
          : t.statusOk;
  const statusIcon =
    kind === "over" ? "🔴" : kind === "waiting" || kind === "lastDay" || status.level === "full" ? "🟠" : status.level === "warning" ? "🟡" : "🟢";

  let heroLabel: string;
  let dateLabel: string | null = null;
  let bigDate: string;
  let dateSub: string | null = null;
  let ctaText: string;
  let ctaAction: () => void;

  const scrollToSimulate = () => {
    document.getElementById("simulate-entry")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  switch (kind) {
    case "inside":
      heroLabel = t.heroDaysLeftLabel(state.heroNumber);
      dateLabel = t.leaveBy;
      bigDate = long(state.maxExit ?? state.today);
      dateSub = state.currentStayDay ? t.dayInSchengen(state.currentStayDay) : null;
      ctaText = t.exitedToday;
      ctaAction = onExitToday;
      break;
    case "lastDay":
      heroLabel = t.heroDaysLeftLabel(1);
      bigDate = t.leaveByToday;
      dateSub = state.currentStayDay ? t.dayInSchengen(state.currentStayDay) : null;
      ctaText = t.exitedToday;
      ctaAction = onExitToday;
      break;
    case "waiting": {
      heroLabel = t.daysAvailableToday;
      dateLabel = t.canReenter;
      const isTomorrow = state.nextEntry === addDaysISO(state.today, 1);
      bigDate = isTomorrow ? `${t.tomorrow}, ${long(state.nextEntry)}` : long(state.nextEntry);
      dateSub =
        state.maxExit && state.daysAllowed > 0
          ? t.andStayUntil(long(state.maxExit), state.daysAllowed)
          : null;
      ctaText = t.simulateTitle;
      ctaAction = scrollToSimulate;
      break;
    }
    case "over":
      heroLabel = t.daysAvailableToday;
      if (state.inside) {
        bigDate = t.leaveByToday;
        ctaText = t.exitedToday;
        ctaAction = onExitToday;
      } else {
        dateLabel = t.canReenter;
        const isTomorrow = state.nextEntry === addDaysISO(state.today, 1);
        bigDate = isTomorrow ? `${t.tomorrow}, ${long(state.nextEntry)}` : long(state.nextEntry);
        dateSub =
          state.maxExit && state.daysAllowed > 0
            ? t.andStayUntil(long(state.maxExit), state.daysAllowed)
            : null;
        ctaText = t.simulateTitle;
        ctaAction = scrollToSimulate;
      }
      break;
    default: // outside
      heroLabel = t.daysAvailableToday;
      dateLabel = t.enterTodayUntil;
      bigDate = state.maxExit ? long(state.maxExit) : long(state.today);
      dateSub = state.daysAllowed > 0 ? t.consecutiveDays(state.daysAllowed) : null;
      ctaText = t.enteredToday;
      ctaAction = onEnterToday;
  }

  // Avviso sui pianificati che sforano in futuro: sempre visibile, mai nei dettagli.
  const plannedViolation =
    kind !== "over" ? firstOverLimitDay(trips, addDaysISO(state.today, 1)) : null;
  const projection = currentTripProjection(trips);
  const expiring =
    state.maxExit && state.maxExit > state.today
      ? expiringWindowDays(trips, state.today, state.maxExit)
      : null;

  return (
    <section className={`summary summary--${status.level}`} aria-label={`${state.heroNumber} ${heroLabel}`}>
      <p className={`summary__status summary__status--${status.level}`}>
        <span aria-hidden="true">{statusIcon}</span> {statusText}
      </p>

      <h2 className="summary__hero">
        <span className="summary__hero-number">{state.heroNumber}</span>
        <span className="summary__hero-label">{heroLabel}</span>
      </h2>

      {kind === "over" && (
        <p className="summary__alert" role="alert">
          ⚠️ {t.overLimit(state.used, state.overBy)}
        </p>
      )}

      <hr className="summary__divider" />
      {dateLabel && <p className="summary__date-label">{dateLabel}</p>}
      <p className={`summary__big-date${kind === "lastDay" || (kind === "over" && state.inside) ? " summary__big-date--alert" : ""}`}>
        {bigDate}
      </p>
      {dateSub && <p className="summary__date-sub">{dateSub}</p>}
      {state.limitingTrip?.exit && (
        <p className="summary__planned-note">
          <span aria-hidden="true">📅</span>
          {t.limitedByPlanned(formatShort(state.limitingTrip.entry), formatShort(state.limitingTrip.exit))}
        </p>
      )}

      {plannedViolation && (
        <p className="summary__alert" role="alert">
          ⚠️ {t.plannedOverLimitWarning(long(plannedViolation.date), plannedViolation.used)}
        </p>
      )}

      <button
        type="button"
        className="summary__why"
        aria-expanded={detailsOpen}
        onClick={() => setDetailsOpen((open) => !open)}
      >
        {detailsOpen ? t.hideDetails : t.whyDetails}
      </button>
      {detailsOpen && (
        <div className="summary__details">
          <p>
            {t.detailsUsedPlannedWindow(
              state.used,
              state.planned,
              formatShort(windowStartISO(state.today)),
              formatShort(state.today)
            )}
          </p>
          {expiring && (
            <p>{t.detailsExpiring(expiring.count, formatShort(expiring.from), formatShort(expiring.to))}</p>
          )}
          {projection && (
            <p>
              {t.currentTripProjection(
                formatShort(projection.exitISO),
                projection.used,
                Math.max(0, projection.remaining)
              )}
            </p>
          )}
        </div>
      )}

      <button type="button" className="summary__cta" onClick={ctaAction}>
        {ctaText}
      </button>
    </section>
  );
}
