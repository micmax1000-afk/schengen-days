import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Trip,
  currentTripProjection,
  daysUsedInWindow,
  findFutureConflicts,
  getComplianceStatus,
  isDateInWindow,
  nextAvailableEntry,
  checkTrip,
  plannedDaysAfter,
  simulateStay,
  todayISO,
  findTripViolation,
  firstOverLimitDay,
  getSummaryState,
  isFutureEntryWithoutExit,
  isValidISODate,
  isValidTrip,
  tripDuration,
} from "./calculator";

const trip = (id: string, entry: string, exit?: string): Trip => ({ id, entry, exit });

/** Una data "di calendario" nell'ora locale, come la produce il telefono. */
const local = (iso: string, hour = 12) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, hour);
};

// Node rilegge process.env.TZ a runtime: ripetiamo tutti i test in fusi
// orari diversi, a est e a ovest di Greenwich.
const ORIGINAL_TZ = process.env.TZ;

describe.each(["Europe/Rome", "America/New_York", "Pacific/Auckland", "UTC"])("fuso %s", (tz) => {
  beforeEach(() => {
    process.env.TZ = tz;
  });
  afterEach(() => {
    process.env.TZ = ORIGINAL_TZ;
    vi.useRealTimers();
  });

  it("conta ingresso e uscita inclusi", () => {
    expect(tripDuration(trip("a", "2026-01-01", "2026-01-01"))).toBe(1);
    expect(tripDuration(trip("a", "2026-01-01", "2026-01-10"))).toBe(10);
  });

  it("conta i giorni nella finestra di 180 giorni, riferimento incluso", () => {
    const trips = [trip("a", "2026-01-01", "2026-03-31")];
    expect(daysUsedInWindow(trips, local("2026-03-31"))).toBe(90);
    // A mezzanotte e un minuto o alle 23:59 il giorno resta lo stesso
    expect(daysUsedInWindow(trips, local("2026-03-31", 0))).toBe(90);
    expect(daysUsedInWindow(trips, new Date(2026, 2, 31, 23, 59))).toBe(90);
    // 180° giorno dopo l'ingresso: il 1° gennaio è ancora nella finestra
    expect(daysUsedInWindow(trips, local("2026-06-29"))).toBe(90);
    // Il giorno dopo esce dalla finestra
    expect(daysUsedInWindow(trips, local("2026-06-30"))).toBe(89);
  });

  it("non conta due volte i giorni di viaggi sovrapposti", () => {
    const trips = [trip("a", "2026-01-01", "2026-01-10"), trip("b", "2026-01-05", "2026-01-15")];
    expect(daysUsedInWindow(trips, local("2026-02-01"))).toBe(15);
  });

  it("calcola lo stato di conformità", () => {
    expect(getComplianceStatus([trip("a", "2026-01-01", "2026-03-11")], local("2026-03-11")).level).toBe("ok"); // 70
    expect(getComplianceStatus([trip("a", "2026-01-01", "2026-03-12")], local("2026-03-12")).level).toBe("warning"); // 71
    expect(getComplianceStatus([trip("a", "2026-01-01", "2026-03-30")], local("2026-03-30")).level).toBe("warning"); // 89
    expect(getComplianceStatus([trip("a", "2026-01-01", "2026-03-31")], local("2026-03-31"))).toMatchObject({
      level: "full",
      used: 90,
      remaining: 0,
    });
    expect(getComplianceStatus([trip("a", "2026-01-01", "2026-04-01")], local("2026-04-01")).level).toBe("over"); // 91
  });

  it("isDateInWindow usa il giorno locale", () => {
    expect(isDateInWindow("2026-03-31", local("2026-03-31", 0))).toBe(true);
    expect(isDateInWindow("2025-10-03", local("2026-03-31"))).toBe(true);
    expect(isDateInWindow("2025-10-02", local("2026-03-31"))).toBe(false);
  });

  it("todayISO e i viaggi in corso usano la data locale, anche vicino a mezzanotte", () => {
    vi.useFakeTimers();
    for (const hour of [0, 1, 12, 23]) {
      vi.setSystemTime(local("2026-03-10", hour));
      expect(todayISO()).toBe("2026-03-10");
      expect(tripDuration(trip("a", "2026-03-01"))).toBe(10);
      expect(daysUsedInWindow([trip("a", "2026-03-01")])).toBe(10);
    }
  });

  it("segnala un viaggio futuro che supererebbe il limite", () => {
    const future = trip("f", "2026-04-01", "2026-04-01");
    // 89 giorni + 1 futuro = 90: ok
    expect(findFutureConflicts([future], trip("c", "2026-01-02", "2026-03-31"))).toEqual([]);
    // 90 giorni + 1 futuro = 91: conflitto
    const conflicts = findFutureConflicts([future], trip("c", "2026-01-01", "2026-03-31"));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].used).toBe(91);
  });

  it("proietta i giorni usati alla fine del viaggio in corso", () => {
    const trips = [trip("a", "2026-03-01", "2026-03-20")];
    expect(currentTripProjection(trips, local("2026-03-10"))).toEqual({
      used: 20,
      remaining: 70,
      exitISO: "2026-03-20",
    });
    expect(currentTripProjection(trips, local("2026-03-20"))).toBeNull();
  });

  it("caso reale: 90 giorni dal 15/04 al 13/07, controllo l'11/10", () => {
    const trips = [trip("a", "2026-04-15", "2026-07-13")];
    expect(tripDuration(trips[0])).toBe(90);
    expect(getComplianceStatus(trips, local("2026-10-11"))).toMatchObject({ level: "full", used: 90, remaining: 0 });
    // Il 15/04 esce dalla finestra il 12/10: da quel giorno si può rientrare
    expect(nextAvailableEntry(trips, local("2026-10-11"))).toBe("2026-10-12");
    expect(getComplianceStatus(trips, local("2026-10-12"))).toMatchObject({ level: "warning", used: 89 });
    // Entrando il 12/10 ogni giorno se ne libera uno: si può restare 90 giorni,
    // fino al 09/01/27 (quando il 13/07 esce dalla finestra)
    expect(simulateStay(trips, "2026-10-12")).toMatchObject({ daysAllowed: 90, maxExit: "2027-01-09" });
  });

  it("la simulazione tiene conto dei viaggi già pianificati più avanti", () => {
    // Viaggio pianificato dal 15/12 al 13/01 (30 giorni). Entrando il 12/10
    // si può restare al massimo 60 giorni, fino al 10/12: altrimenti nella
    // finestra che termina il 13/01 si supererebbero i 90 giorni.
    const planned = [trip("p", "2026-12-15", "2027-01-13")];
    expect(simulateStay(planned, "2026-10-12")).toMatchObject({
      daysAllowed: 60,
      maxExit: "2026-12-10",
      limitingTrip: planned[0],
    });
    expect(simulateStay([], "2026-10-12").limitingTrip).toBeNull();
    // Restando fino al 10/12 il viaggio pianificato resta valido
    expect(
      findFutureConflicts(planned, trip("s", "2026-10-12", "2026-12-10"))
    ).toEqual([]);
    expect(findFutureConflicts(planned, trip("s", "2026-10-12", "2026-12-11"))).toHaveLength(1);
  });

  it("il prossimo ingresso non compromette i viaggi pianificati", () => {
    // 60 giorni già fatti + 30 pianificati dal 01/12: in ottobre e novembre
    // non si può aggiungere nemmeno un giorno senza superare il limite il
    // 30/12. Il primo ingresso possibile è l'inizio del viaggio pianificato.
    const trips = [trip("a", "2026-08-01", "2026-09-29"), trip("p", "2026-12-01", "2026-12-30")];
    expect(daysUsedInWindow(trips, local("2026-12-30"))).toBe(90);
    expect(daysUsedInWindow(trips, local("2026-10-12"))).toBe(60);
    expect(nextAvailableEntry(trips, local("2026-10-12"))).toBe("2026-12-01");
  });

  it("verifica un viaggio ipotetico con ingresso e uscita", () => {
    const trips = [trip("a", "2026-08-01", "2026-08-30"), trip("p", "2026-12-15", "2027-01-13")];
    // 30 + 20 + 30 = 80 nella finestra del 13/01: va bene
    expect(checkTrip(trips, "2026-11-01", "2026-11-20")).toEqual({ ok: true, usedAtExit: 50 });
    // 30 + 31 + 30 = 91: non va bene, anche se al rientro (01/12) i giorni usati sono 61
    expect(checkTrip(trips, "2026-11-01", "2026-12-01")).toEqual({ ok: false, usedAtExit: 61 });
  });

  it("conta i giorni pianificati dopo oggi", () => {
    const trips = [trip("a", "2026-08-01", "2026-08-30"), trip("p", "2026-12-15", "2027-01-13"), trip("q", "2026-10-10", "2026-10-14")];
    // 30 a Natale + 13 e 14 ottobre (il 12 è oggi, escluso)
    expect(plannedDaysAfter(trips, local("2026-10-12"))).toBe(32);
    expect(plannedDaysAfter([trip("o", "2026-10-01")], local("2026-10-12"))).toBe(0);
  });

  it("trova il prossimo ingresso disponibile", () => {
    const trips = [trip("a", "2026-01-01", "2026-03-31")];
    expect(nextAvailableEntry([], local("2026-04-01"))).toBe("2026-04-01");
    // Il 1° gennaio esce dalla finestra il 30 giugno
    expect(nextAvailableEntry(trips, local("2026-04-01"))).toBe("2026-06-30");
  });

  it("simula quanto si può restare", () => {
    expect(simulateStay([], "2026-01-01")).toEqual({
      alreadyOverAtEntry: false,
      daysAllowed: 90,
      maxExit: "2026-03-31",
      limitingTrip: null,
    });
    const trips = [trip("a", "2026-01-01", "2026-01-30")]; // 30 giorni
    expect(simulateStay(trips, "2026-02-01")).toMatchObject({ daysAllowed: 60, maxExit: "2026-04-01" });
    expect(simulateStay([trip("a", "2026-01-01", "2026-03-31")], "2026-04-01")).toEqual({
      alreadyOverAtEntry: true,
      daysAllowed: 0,
      maxExit: null,
      limitingTrip: null,
    });
  });

  it("avvisa se un viaggio sfora con uno precedente pianificato", () => {
    const planned = [trip("p", "2027-01-01", "2027-02-19")]; // 50 giorni
    // Altri 50 giorni di fila: il 01/04/27 si arriva a 91/90
    expect(findTripViolation(planned, trip("c", "2027-02-20", "2027-04-10"))).toEqual({
      date: "2027-04-01",
      used: 91,
    });
    // 50 + 40 = 90: nessun avviso
    expect(findTripViolation(planned, trip("c", "2027-02-20", "2027-03-31"))).toBeNull();
    // Sfora anche "all'indietro": candidato prima di un pianificato lungo
    expect(findTripViolation([trip("p", "2027-02-20", "2027-04-10")], trip("c", "2027-01-01", "2027-02-19"))).toEqual({
      date: "2027-04-01",
      used: 91,
    });
  });

  it("trova il primo giorno oltre il limite, anche solo futuro", () => {
    const trips = [trip("a", "2027-01-01", "2027-02-19"), trip("b", "2027-02-20", "2027-04-10")];
    expect(firstOverLimitDay(trips)).toEqual({ date: "2027-04-01", used: 91 });
    expect(firstOverLimitDay(trips, "2026-12-13")).toEqual({ date: "2027-04-01", used: 91 });
    expect(firstOverLimitDay(trips, "2027-04-02")).toEqual({ date: "2027-04-02", used: 92 });
    expect(firstOverLimitDay([trip("a", "2026-06-16", "2026-06-22")], "2026-12-13")).toBeNull();
  });

  it("riconosce l'ingresso futuro senza uscita", () => {
    expect(isFutureEntryWithoutExit("2027-01-01", undefined, "2026-12-12")).toBe(true);
    expect(isFutureEntryWithoutExit("2027-01-01", "2027-01-10", "2026-12-12")).toBe(false);
    expect(isFutureEntryWithoutExit("2026-12-12", undefined, "2026-12-12")).toBe(false);
    expect(isFutureEntryWithoutExit("2026-12-01", undefined, "2026-12-12")).toBe(false);
  });

  it("valida le date ISO in modo stretto", () => {
    expect(isValidISODate("2026-02-31")).toBe(false);
    expect(isValidISODate("2026-02-29")).toBe(false); // 2026 non è bisestile
    expect(isValidISODate("2028-02-29")).toBe(true);
    expect(isValidISODate("hello")).toBe(false);
    expect(isValidISODate("2026-2-3")).toBe(false);
    expect(isValidTrip("hello")).toBe(false);
    expect(isValidTrip("2026-02-31", "2026-03-10")).toBe(false);
    expect(isValidTrip("2026-03-01", "2026-02-31")).toBe(false);
    expect(isValidTrip("2026-03-01")).toBe(true);
  });

  it("stato riepilogo: fuori, dentro, ultimo giorno, attesa, oltre", () => {
    // Fuori: 7 giorni a giugno, oggi 12/12/26 -> 83 disponibili, 90 consecutivi
    const past = [trip("a", "2026-06-16", "2026-06-22")];
    expect(getSummaryState(past, local("2026-12-12"))).toMatchObject({
      kind: "outside",
      heroNumber: 83,
      daysAllowed: 90,
      maxExit: "2027-03-11",
    });
    // Dentro dal 01/12: restabili 79 giorni oggi incluso, fino al 28/02/27
    const inside = [...past, trip("b", "2026-12-01")];
    expect(getSummaryState(inside, local("2026-12-12"))).toMatchObject({
      kind: "inside",
      heroNumber: 79,
      maxExit: "2027-02-28",
      currentStayDay: 12,
    });
    // Ultimo giorno: il numero grande vale 1, non 0
    expect(getSummaryState([trip("a", "2026-09-14")], local("2026-12-12"))).toMatchObject({
      kind: "lastDay",
      heroNumber: 1,
      maxExit: "2026-12-12",
    });
    // Fuori, deve aspettare: 90 giorni 15/04-13/07, controllo 11/10
    expect(getSummaryState([trip("a", "2026-04-15", "2026-07-13")], local("2026-10-11"))).toMatchObject({
      kind: "waiting",
      heroNumber: 0,
      nextEntry: "2026-10-12",
      maxExit: "2027-01-09",
    });
    // Oltre il limite: 95 giorni nella finestra
    expect(getSummaryState([trip("a", "2026-09-09", "2026-12-12")], local("2026-12-12"))).toMatchObject({
      kind: "over",
      heroNumber: 0,
      used: 95,
      overBy: 5,
      inside: true,
    });
  });
});
