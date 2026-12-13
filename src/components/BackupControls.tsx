import { useRef, useState } from "react";
import { useLanguage } from "../i18n/LanguageContext";
import { todayISO } from "../utils/calculator";
import { ImportResult } from "../utils/useLocalTrips";

interface Props {
  exportTrips: () => string;
  importTrips: (json: string) => ImportResult;
}

export default function BackupControls({ exportTrips, importTrips }: Props) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Nell'app Android download via <a download> e Web Share API non
  // funzionano nella WebView (stesso problema del PDF): si scrive il
  // file con Capacitor Filesystem e si apre il foglio di condivisione
  // di sistema, da cui salvare in Download/Drive o inviare.
  const shareNative = async (json: string, filename: string) => {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return false;
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);
    const written = await Filesystem.writeFile({
      path: filename,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: filename, files: [written.uri] });
    return true;
  };

  const handleExport = async () => {
    const json = exportTrips();
    const filename = `stampdays-backup-${todayISO()}.json`;
    try {
      if (await shareNative(json, filename)) return;
    } catch (err) {
      if (err instanceof Error && /cancel/i.test(err.message)) return;
      setMessage({ type: "error", text: t.importError });
      return;
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const json = exportTrips();
    const filename = `stampdays-backup-${todayISO()}.json`;
    try {
      if (await shareNative(json, filename)) return;
    } catch (err) {
      if (err instanceof Error && /cancel/i.test(err.message)) return;
      setMessage({ type: "error", text: t.importError });
      return;
    }
    const file = new File([json], filename, { type: "application/json" });
    let shared = false;
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "StampDays — backup" });
        shared = true;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        shared = true;
      }
    }
    if (!shared) void handleExport();
  };

  const handleImportClick = () => {
    if (!window.confirm(t.importConfirm)) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importTrips(String(reader.result));
      setMessage(
        result.ok
          ? {
              type: "success",
              text: result.discarded > 0 ? t.importDiscarded(result.discarded) : t.importSuccess,
            }
          : { type: "error", text: t.importError }
      );
    };
    reader.readAsText(file);
  };

  return (
    <section className="backup">
      <div className="backup__head">
        <span className="backup__icon" aria-hidden="true">🛡</span>
        <div>
          <h2 className="backup__title">{t.backupTitle}</h2>
          <p className="backup__hint">{t.backupHint}</p>
        </div>
      </div>
      <div className="backup__actions">
        <button type="button" onClick={handleExport} className="backup__export">
          ↓ {t.exportShort}
        </button>
        <button type="button" onClick={handleShare} className="backup__share">
          ↗ {t.shareShort}
        </button>
        <button type="button" onClick={handleImportClick} className="backup__import">
          ↑ {t.importBackup}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json,text/plain"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
      </div>
      {message && (
        <p className={`backup__message backup__message--${message.type}`}>{message.text}</p>
      )}
      <p className="backup__tip">{t.backupTip}</p>
    </section>
  );
}
