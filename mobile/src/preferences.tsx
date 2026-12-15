import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import type { RideTrip } from "../../shared/ride-api";
import { openingBalance, type DemoCredit } from "../../shared/checkout";

type Receipt = Pick<RideTrip, "id" | "vehicle" | "fare" | "updatedAt"> & { rating?: number; method?: string; status?: string };
type Preferences = {
  credit: DemoCredit;
  name: string;
  heat: boolean;
  routes: boolean;
  endpoints: boolean;
  trails: boolean;
  speed: number;
  preferred: RideTrip["vehicle"];
  history: boolean;
  receipts: Receipt[];
};
export const defaults: Preferences = {
  credit: {balance:openingBalance},
  name: "Guest passenger", heat: true, routes: true, endpoints: true, trails: true,
  speed: 2, preferred: "cab", history: true, receipts: [],
};
const key = "x1.preferences.v1";
const Context = createContext<{
  prefs: Preferences;
  update: (patch: Partial<Preferences>) => void;
  record: (trip: Receipt) => void;
  storageError: boolean;
} | null>(null);

export function PreferencesProvider({ children }: PropsWithChildren) {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (active) setPrefs({ ...defaults, ...(raw ? JSON.parse(raw) : {}) });
    }).catch(() => {
      if (active) { setStorageError(true); setPrefs(defaults); }
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (prefs && !storageError) void AsyncStorage.setItem(key, JSON.stringify(prefs)).catch(() => setStorageError(true));
  }, [prefs, storageError]);
  if (!prefs) return null;
  function update(patch: Partial<Preferences>) {
    setPrefs(current => ({ ...defaults, ...current, ...patch }));
  }
  function record(receipt: Receipt) {
    setPrefs(current => {
      if (!current?.history) return current;
      return { ...current, receipts: [receipt, ...current.receipts.filter(row=>row.id!==receipt.id)].slice(0, 20) };
    });
  }
  return <Context.Provider value={{ prefs, update, record, storageError }}>{children}</Context.Provider>;
}

export function usePreferences() {
  const context = useContext(Context);
  if (!context) throw new Error("Missing preferences provider");
  return context;
}
