import { useLanguage } from "../i18n/LanguageContext";

interface Props {
  onOpenSettings: () => void;
}

export default function Header({ onOpenSettings }: Props) {
  const { t } = useLanguage();
  return (
    <header className="app-header">
      <div className="app-header__top">
        <img
          className="app-header__logo"
          src={`${import.meta.env.BASE_URL}icon-192.png`}
          alt=""
          width={52}
          height={52}
        />
        <div className="app-header__text">
          <h1>{t.appTitle}</h1>
          <p>{t.appSubtitle}</p>
        </div>
        <button
          type="button"
          className="app-header__gear"
          onClick={onOpenSettings}
          aria-label={t.settingsTitle}
          title={t.settingsTitle}
        >
          ⚙
        </button>
      </div>
    </header>
  );
}
