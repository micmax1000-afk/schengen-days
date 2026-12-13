import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { LANGUAGES, Lang } from "../i18n/translations";

/**
 * Selettore lingua custom: pulsante compatto "🌐 Auto ▾" / "🌐 IT ▾" con
 * menu a tendina proprio. Il <select> nativo in WebView Android troncava
 * l'etichetta ("A...") per via di padding e freccia di sistema.
 */
interface Props {
  /** "header": pill compatta. "settings": riga piena nelle impostazioni. */
  variant?: "header" | "settings";
}

export default function LanguageSwitcher({ variant = "header" }: Props) {
  const { selection, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (value: Lang | "system") => {
    setLang(value);
    setOpen(false);
  };

  return (
    <div className={`language-switcher language-switcher--${variant}`} ref={ref}>
      <button
        type="button"
        className="language-switcher__button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.systemLanguage}
        title={t.systemLanguage}
      >
        <span aria-hidden="true">🌐</span>
        <span>{selection === "system" ? "Auto" : selection.toUpperCase()}</span>
        <span className="language-switcher__chevron" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <ul className="language-switcher__menu" role="listbox">
          <li>
            <button
              type="button"
              role="option"
              aria-selected={selection === "system"}
              className={selection === "system" ? "is-selected" : ""}
              onClick={() => choose("system")}
            >
              <span>🌐 {t.systemLanguage}</span>
              {selection === "system" && <span aria-hidden="true">✓</span>}
            </button>
          </li>
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={selection === l.code}
                className={selection === l.code ? "is-selected" : ""}
                onClick={() => choose(l.code)}
              >
                <span>
                  {l.code.toUpperCase()} · {l.label}
                </span>
                {selection === l.code && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
