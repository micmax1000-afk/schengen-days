import { useEffect, useState } from "react";
import Header from "./components/Header";
import TripForm from "./components/TripForm";
import TripList from "./components/TripList";
import Summary from "./components/Summary";
import SimulateEntry from "./components/SimulateEntry";
import Settings from "./components/Settings";
import PrintReport from "./components/PrintReport";
import { useLocalTrips } from "./utils/useLocalTrips";
import { getComplianceStatus, simulateStay, isValidTrip, todayISO, tripContaining, Trip } from "./utils/calculator";
import { ThemeSelection, loadTheme, saveTheme, applyTheme } from "./utils/theme";

export default function App() {
  const { trips, addTrip, removeTrip, updateTrip, exportTrips, importTrips } = useLocalTrips();
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [theme, setTheme] = useState<ThemeSelection>(loadTheme);

  // Tema chiaro/scuro: "sistema" segue prefers-color-scheme anche se
  // cambia mentre l'app è aperta.
  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, [theme]);
  // Viaggio simulato: condiviso tra la simulazione e il calendario.
  // Persistito in sessionStorage: se la WebView viene ricaricata a
  // fold/unfold, rotazione o resize multi-window, le date non si perdono.
  const [simEntry, setSimEntry] = useState(() => {
    try {
      return sessionStorage.getItem("sim-entry") ?? "";
    } catch {
      return "";
    }
  });
  const [simExit, setSimExit] = useState(() => {
    try {
      return sessionStorage.getItem("sim-exit") ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("sim-entry", simEntry);
      sessionStorage.setItem("sim-exit", simExit);
    } catch {
      // storage non disponibile: la simulazione resta in memoria
    }
  }, [simEntry, simExit]);
  const status = getComplianceStatus(trips);

  const handleEdit = (trip: Trip) => setEditingTrip(trip);
  const handleCancelEdit = () => setEditingTrip(null);
  const handleUpdate = (
    id: string,
    entry: string,
    exit: string | undefined,
    entryCountry?: string,
    exitCountry?: string,
    note?: string
  ) => {
    updateTrip(id, entry, exit, entryCountry, exitCountry, note);
    setEditingTrip(null);
  };
  const handleSimChange = (entry: string, exit: string) => {
    setSimEntry(entry);
    setSimExit(exit);
  };
  const handleAddPlanned = (entry: string, exit: string) => {
    addTrip(entry, exit);
    setSimEntry("");
    setSimExit("");
  };
  // Giorni da evidenziare nel calendario: il viaggio simulato con la sua
  // uscita, oppure (solo ingresso) fino all'uscita massima consentita.
  const simRange = (() => {
    if (!simEntry) return null;
    if (simExit) return isValidTrip(simEntry, simExit) ? { entry: simEntry, exit: simExit } : null;
    const stay = simulateStay(trips, simEntry);
    return stay.maxExit ? { entry: simEntry, exit: stay.maxExit } : null;
  })();

  // Pulsante principale del riepilogo: registra ingresso/uscita di oggi
  // senza duplicare un viaggio già in corso.
  const handleEnterToday = () => {
    const today = todayISO();
    if (tripContaining(today, trips)) return;
    addTrip(today, undefined);
  };
  const handleExitToday = () => {
    const today = todayISO();
    const current = trips.find(
      (trip) => trip.entry <= today && (!trip.exit || trip.exit > today)
    );
    if (!current) return;
    updateTrip(current.id, current.entry, today, current.entryCountry, current.exitCountry, current.note);
  };

  const handleRemove = (id: string) => {
    if (editingTrip?.id === id) setEditingTrip(null);
    removeTrip(id);
  };

  return (
    <div className="app">
      <Header onOpenSettings={() => setShowSettings(true)} />
      <main className="app__main">
        <div className="app__col app__col--primary">
        <Summary status={status} trips={trips} onEnterToday={handleEnterToday} onExitToday={handleExitToday} />
        <TripForm
          trips={trips}
          onAdd={addTrip}
          editingTrip={editingTrip}
          onUpdate={handleUpdate}
          onCancelEdit={handleCancelEdit}
          simulated={simRange}
        />
        </div>
        <div className="app__col app__col--secondary">
        <TripList
          trips={trips}
          onRemove={handleRemove}
          onEdit={handleEdit}
          editingId={editingTrip?.id}
          remainingDays={status.remaining}
          onShowPdf={() => setShowReport(true)}
        />
        <SimulateEntry
          trips={trips}
          entryDate={simEntry}
          exitDate={simExit}
          onChange={handleSimChange}
          onAddPlanned={handleAddPlanned}
        />
        </div>
      </main>
      {showReport && (
        <PrintReport trips={trips} status={status} onClose={() => setShowReport(false)} />
      )}
      {showSettings && (
        <Settings
          onClose={() => setShowSettings(false)}
          theme={theme}
          onThemeChange={setTheme}
          exportTrips={exportTrips}
          importTrips={importTrips}
        />
      )}
    </div>
  );
}
