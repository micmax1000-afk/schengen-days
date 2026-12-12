import { useState, useEffect, FormEvent } from "react";
import { isValidTrip, Trip, findTripViolation, isFutureEntryWithoutExit } from "../utils/calculator";
import { useLanguage } from "../i18n/LanguageContext";
import { schengenCountries, flagImageUrl } from "../data/schengenCountries";

interface Props {
  trips: Trip[];
  onAdd: (entry: string, exit: string | undefined, entryCountry?: string, exitCountry?: string, note?: string) => void;
  editingTrip?: Trip | null;
  onUpdate?: (
    id: string,
    entry: string,
    exit: string | undefined,
    entryCountry?: string,
    exitCountry?: string,
    note?: string
  ) => void;
  onCancelEdit?: () => void;
}

function formatPreviewDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
}

const DRAFT_KEY = "trip-form-draft";

interface TripDraft {
  entry: string;
  exit: string;
  entryCountry: string;
  exitCountry: string;
  note: string;
}

function loadDraft(): Partial<TripDraft> {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Partial<TripDraft>) : {};
  } catch {
    return {};
  }
}

export default function TripForm({ trips, onAdd, editingTrip, onUpdate, onCancelEdit }: Props) {
  const { t, lang } = useLanguage();
  const countries = schengenCountries(lang);
  // Bozza persistita in sessionStorage: sopravvive a un eventuale reload
  // della WebView a fold/unfold, rotazione o resize multi-window.
  const [draft] = useState(loadDraft);
  const [entry, setEntry] = useState(draft.entry ?? "");
  const [exit, setExit] = useState(draft.exit ?? "");
  const [entryCountry, setEntryCountry] = useState(draft.entryCountry ?? "");
  const [exitCountry, setExitCountry] = useState(draft.exitCountry ?? "");
  const [note, setNote] = useState(draft.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const futureWithoutExit = isFutureEntryWithoutExit(entry, exit || undefined);
  // Avviso (non blocco) se il viaggio farebbe superare i 90/180, tenendo
  // conto anche dei viaggi precedenti e di quelli pianificati più avanti.
  const violation =
    entry && !futureWithoutExit && isValidTrip(entry, exit || undefined)
      ? findTripViolation(trips, { id: editingTrip?.id ?? "__new__", entry, exit: exit || undefined })
      : null;

  useEffect(() => {
    if (editingTrip) return;
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ entry, exit, entryCountry, exitCountry, note })
      );
    } catch {
      // storage non disponibile: la bozza resta in memoria
    }
  }, [entry, exit, entryCountry, exitCountry, note, editingTrip]);

  useEffect(() => {
    if (editingTrip) {
      setEntry(editingTrip.entry);
      setExit(editingTrip.exit ?? "");
      setEntryCountry(editingTrip.entryCountry ?? "");
      setExitCountry(editingTrip.exitCountry ?? "");
      setNote(editingTrip.note ?? "");
      setError(null);
    }
  }, [editingTrip]);

  // Dopo modifica/annullamento si torna alla bozza del nuovo viaggio,
  // se ce n'era una salvata prima di iniziare la modifica.
  const restoreDraft = () => {
    const saved = loadDraft();
    setEntry(saved.entry ?? "");
    setExit(saved.exit ?? "");
    setEntryCountry(saved.entryCountry ?? "");
    setExitCountry(saved.exitCountry ?? "");
    setNote(saved.note ?? "");
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!entry) {
      setError(t.errorBothDates);
      return;
    }
    if (isFutureEntryWithoutExit(entry, exit || undefined)) {
      setError(t.errorFutureNeedsExit);
      return;
    }
    if (!isValidTrip(entry, exit || undefined)) {
      setError(t.errorExitBeforeEntry);
      return;
    }
    const entryC = entryCountry || undefined;
    const exitC = exitCountry || undefined;
    const exitValue = exit || undefined;
    const noteValue = note.trim() || undefined;
    if (editingTrip && onUpdate) {
      onUpdate(editingTrip.id, entry, exitValue, entryC, exitC, noteValue);
      restoreDraft();
    } else {
      onAdd(entry, exitValue, entryC, exitC, noteValue);
      setEntry("");
      setExit("");
      setEntryCountry("");
      setExitCountry("");
      setNote("");
      setError(null);
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignorato
      }
    }
  };

  const handleCancel = () => {
    restoreDraft();
    onCancelEdit?.();
  };

  return (
    <form className="trip-form" onSubmit={handleSubmit}>
      <div className="trip-form__fields">
        <div className="trip-form__column">
          <label>
            {t.entryDate}
            <input type="date" value={entry} onChange={(e) => setEntry(e.target.value)} required />
          </label>
          <label>
            {t.entryCountry}
            <span className="trip-form__country-row">
              {entryCountry && (
                <img src={flagImageUrl(entryCountry)} alt={entryCountry} width={20} height={20} className="trip-form__flag-preview" />
              )}
              <select value={entryCountry} onChange={(e) => setEntryCountry(e.target.value)}>
                <option value="">{t.countryPlaceholder}</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>
        <div className="trip-form__column">
          <label>
            {t.exitDate} <span className="trip-form__optional">({t.ongoingHint})</span>
            <input type="date" value={exit} onChange={(e) => setExit(e.target.value)} />
          </label>
          <label>
            {t.exitCountry}
            <span className="trip-form__country-row">
              {exitCountry && (
                <img src={flagImageUrl(exitCountry)} alt={exitCountry} width={20} height={20} className="trip-form__flag-preview" />
              )}
              <select value={exitCountry} onChange={(e) => setExitCountry(e.target.value)}>
                <option value="">{t.countryPlaceholder}</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
        </div>
      </div>
      <div className="trip-form__fields">
        <label className="trip-form__note-label">
          {t.note}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.notePlaceholder}
            maxLength={140}
          />
        </label>
      </div>
      {(entry || exit || entryCountry || exitCountry) && (
        <div className="trip-form__preview">
          <span className="trip-form__preview-side">
            {entryCountry && (
              <img src={flagImageUrl(entryCountry)} alt={entryCountry} width={18} height={18} />
            )}
            <span>
              {countries.find((c) => c.code === entryCountry)?.name}
              {entryCountry && entry ? " · " : ""}
              {formatPreviewDate(entry)}
            </span>
          </span>
          <span className="trip-form__preview-arrow">—</span>
          <span className="trip-form__preview-side">
            {exitCountry && (
              <img src={flagImageUrl(exitCountry)} alt={exitCountry} width={18} height={18} />
            )}
            <span>
              {countries.find((c) => c.code === exitCountry)?.name}
              {exitCountry && exit ? " · " : ""}
              {formatPreviewDate(exit)}
            </span>
          </span>
        </div>
      )}
      {violation && (
        <div className="trip-form__conflict" role="alert">
          <p>⚠️ {t.tripOverLimitWarning(formatPreviewDate(violation.date), violation.used)}</p>
        </div>
      )}
      {futureWithoutExit && (
        <p className="trip-form__error" role="alert">
          {t.errorFutureNeedsExit}
        </p>
      )}
      {error && <p className="trip-form__error">{error}</p>}
      <div className="trip-form__actions">
        <button type="submit">{violation ? t.saveAnyway : editingTrip ? t.saveChanges : t.add}</button>
        {editingTrip && (
          <button type="button" className="trip-form__cancel" onClick={handleCancel}>
            {t.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
