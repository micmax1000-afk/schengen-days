# Play Console — checklist foldable / schermi grandi (v2.4.2)

Stato al 12/12/2026, branch `fix/essential-summary-and-warnings`.
Contesto: da agosto 2026 Play richiede target API 36 per gli aggiornamenti;
Android 16 su schermi con smallest width ≥600dp ignora le restrizioni di
orientamento/ridimensionabilità (l'app deve riempire il display e gestire
rotazione, fold/unfold e multi-window); da aprile 2027 è atteso il baseline
adaptive Tier 3 con screenshot foldable per gli aggiornamenti.

## Fatto nel codice

- [x] `targetSdk`/`compileSdk` 36, `minSdk` 24 (`android/variables.gradle`)
- [x] Nessun lock di orientamento; `configChanges` completo nel manifest
      (orientation, screenSize, smallestScreenSize, screenLayout, density,
      uiMode, locale, keyboard...): rotazione e fold/unfold non ricreano
      l'activity
- [x] `android:resizeableActivity="true"` esplicito e `<supports-screens>`
      small/normal/large/xlarge + anyDensity nel manifest
- [x] Nessun opt-out `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`
- [x] `windowSoftInputMode="adjustResize"`: la tastiera ridimensiona la
      WebView invece di coprire il form
- [x] Layout adattivo (`src/style.css`):
  - <600px colonna singola (telefono, foldable chiuso, split stretto)
  - ≥600px contenitore 760px, tipografia summary scalata con `clamp`
  - ≥840px due colonne reali: riepilogo+form | viaggi, calendario,
    simulazione, backup (foldable aperto, tablet)
  - ≥1200px contenitore max 1280px, colonne 480px + resto
  - landscape con altezza ridotta e multi-window stretto: tutto
    scrollabile, nessun contenuto tagliato
  - posture via media query dove supportate:
    `horizontal-viewport-segments: 2` (libro: gap centrale pari alla
    cerniera), `vertical-viewport-segments: 2` (tabletop: riepilogo nel
    segmento superiore), `device-posture: folded`; fallback innocuo
    dove non supportate
- [x] Edge-to-edge: `viewport-fit=cover` + `env(safe-area-inset-*)` su
      contenitore, `100dvh` con fallback `100vh`
- [x] Stato preservato a fold/unfold/rotazione/resize: viaggi in
      localStorage, bozza form e date di simulazione in sessionStorage
      (sopravvivono anche a un eventuale reload della WebView)
- [x] Input tastiera/mouse: `:focus-visible` chiari, target touch ≥44px,
      hover disattivato su touch, `prefers-reduced-motion` rispettato
- [x] RTL (arabo/ebraico): layout con proprietà logiche, colonne grid
      che si specchiano da sole
- [x] Librerie native: nessuna `.so` nel repo né in `@capacitor/*`
      installato; dipendenze AndroidX usate (appcompat, coordinatorlayout,
      core-splashscreen) sono Java/Kotlin. Resta la verifica sull'AAB
      finale (sotto), perché solo quello è definitivo per i 16KB

## Da fare con account Play Console / su dispositivo (utente)

- [ ] **Screenshot foldable e tablet** da caricare in Play Console
      (scheda Store → elementi grafici → screenshot per schermi grandi /
      pieghevoli). Verificare in console dimensioni e formati accettati
      al momento dell'upload; produrre comunque PNG/JPEG senza trasparenza
      alla risoluzione nativa del dispositivo/emulatore, almeno:
  - foldable aperto, riepilogo con viaggio registrato (layout due colonne)
  - foldable aperto, calendario + simulazione
  - tablet o foldable in landscape
  - telefono (già previsti in `store-listing.md`, ancora da fare)
- [ ] **Test su emulatore/dispositivo**: Pixel Fold (chiuso, aperto libro,
      tabletop), tablet, telefono; per ciascuno: rotazione, fold/unfold
      con form compilato a metà (la bozza deve restare), multi-window
      split 50/50 e finestra libera ridimensionata, tastiera aperta sul
      form date, lingue ar/he (RTL) a due colonne
- [ ] **Edge-to-edge su dispositivo**: barra di stato/navigazione non
      coprono header, pulsante principale e footer; contrasto icone di
      sistema sullo sfondo dell'app
- [ ] **Predictive back**: con target 36 è attivo di default; provare il
      gesto indietro da ogni schermata/stato (form in modifica, simulazione)
      e verificare che non chiuda l'app in modo inatteso. Nessun opt-out
      presente nel manifest: se serve, va deciso dopo il test
- [ ] **16KB page size**: analizzare l'AAB finale (Android Studio →
      Analyze APK / bundletool) e confermare assenza di `.so` non
      allineate a 16KB; se compaiono librerie native da dipendenze
      transitive, aggiornarle a versioni compatibili
- [ ] **Build Android firmata**: in questo ambiente mancano Java e Android
      SDK, quindi `assembleDebug`/AAB non sono stati eseguiti qui;
      generarli da Android Studio o CI e provare l'AAB su traccia interna
      prima della produzione
- [ ] Dichiarazioni in console coerenti con la nuova versione (scheda
      store, screenshot aggiornati al nuovo riepilogo, note di rilascio
      2.4.2) e rigenerazione degli screenshot social con il vecchio
      riepilogo "83 TI RESTANO"

## Note

- Release 2.4.2, versionCode 20402 (schema: versione codificata come
  2*10000 + 3*100 + 5): ripristina grafica e icona StampDays pubblicate,
  sopra la 2.3.3 già presente su Play Console.
- Nessun test di componente UI: layout verificato da build/typecheck e
  analisi CSS; la prova visiva su emulatore resta nella checklist sopra.
