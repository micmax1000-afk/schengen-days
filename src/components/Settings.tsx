import { useEffect } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import LanguageSwitcher from "./LanguageSwitcher";
import BackupControls from "./BackupControls";
import { ImportResult } from "../utils/useLocalTrips";
import { ThemeSelection } from "../utils/theme";
import { APP_VERSION } from "../version";

interface Props {
  onClose: () => void;
  theme: ThemeSelection;
  onThemeChange: (theme: ThemeSelection) => void;
  exportTrips: () => string;
  importTrips: (json: string) => ImportResult;
}

const SOURCES = [
  ["officialSourceSchengenArea", "https://home-affairs.ec.europa.eu/policies/schengen/schengen-area_en"],
  ["officialSourceRegulation", "https://eur-lex.europa.eu/eli/reg/2016/399/oj"],
  ["officialCalculatorLink", "https://ec.europa.eu/assets/home/visa-calculator/calculator.htm?lang=en"],
  ["officialSourceEES", "https://travel-europe.europa.eu/en/ees"],
] as const;

/**
 * Impostazioni a tutto schermo, dentro l'app: si chiude con ← Chiudi,
 * Esc o tasto Indietro Android (pushState + popstate, come il report PDF).
 * Contiene lingua, tema, backup, note legali sempre visibili con fonti,
 * disclaimer, privacy e versione: tolti dalla pagina principale.
 */
export default function Settings({ onClose, theme, onThemeChange, exportTrips, importTrips }: Props) {
  const { t, selection } = useLanguage();

  useEffect(() => {
    window.history.pushState({ stampdaysSettings: true }, "");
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

  const themes: { value: ThemeSelection; label: string }[] = [
    { value: "system", label: t.themeSystem },
    { value: "light", label: `☀ ${t.themeLight}` },
    { value: "dark", label: `☾ ${t.themeDark}` },
  ];

  return (
    <div className="settings-overlay" role="dialog" aria-modal="true" aria-label={t.settingsTitle}>
      <div className="settings-overlay__bar">
        <button
          type="button"
          className="settings-overlay__close"
          onClick={() => window.history.back()}
        >
          ← {t.closeLabel}
        </button>
        <span className="settings-overlay__title">{t.settingsTitle}</span>
        <span className="settings-overlay__spacer" aria-hidden="true" />
      </div>
      <div className="settings-overlay__body">
        <div className="settings__row">
          <div className="settings__row-text">
            <span className="settings__row-label">🌐 {t.languageLabel}</span>
            <span className="settings__row-sub">
              {selection === "system" ? t.systemLanguage : selection.toUpperCase()}
            </span>
          </div>
          <LanguageSwitcher variant="settings" />
        </div>

        <div className="settings__block">
          <span className="settings__row-label">{t.themeLabel}</span>
          <div className="settings__seg" role="group" aria-label={t.themeLabel}>
            {themes.map((option) => (
              <button
                key={option.value}
                type="button"
                className={theme === option.value ? "is-on" : ""}
                aria-pressed={theme === option.value}
                onClick={() => onThemeChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <BackupControls exportTrips={exportTrips} importTrips={importTrips} />

        <section className="settings__legal">
          <h2>{t.legalTitle}</h2>
          <p>{t.liabilityDisclaimer}</p>
          <p className="settings__sources-title">{t.officialSourcesTitle}</p>
          <ul className="settings__sources">
            {SOURCES.map(([key, href]) => (
              <li key={key}>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {t[key]}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <p className="settings__notice">⚠️ {t.disclaimer}</p>
        <p className="settings__footer-note">{t.footerNote}</p>
        <p className="settings__privacy">
          <a href="privacy.html" target="_blank" rel="noopener noreferrer">
            {t.privacyLink}
          </a>
        </p>
        <p className="settings__version">StampDays v{APP_VERSION}</p>
      </div>
    </div>
  );
}
