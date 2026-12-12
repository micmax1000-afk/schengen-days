import { useLanguage } from "../i18n/LanguageContext";
import LanguageSwitcher from "./LanguageSwitcher";

export default function Header() {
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
        <div className="app-header__controls">
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
