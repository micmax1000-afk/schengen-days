import { useLanguage } from "../i18n/LanguageContext";
import { LANGUAGES } from "../i18n/translations";

export default function LanguageSwitcher() {
  const { selection, setLang, t } = useLanguage();

  return (
    <select
      className="language-switcher"
      value={selection}
      onChange={(e) => setLang(e.target.value as typeof selection)}
      aria-label={t.systemLanguage}
      title={t.systemLanguage}
    >
      <option value="system">🌐 Auto</option>
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.code.toUpperCase()} · {l.label}
        </option>
      ))}
    </select>
  );
}
