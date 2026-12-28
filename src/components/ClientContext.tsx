"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export interface ClientSummary {
  _id: string;
  name: string;
  slug: string;
  niche?: string;
  brandTone?: string;
  offerSummary?: string;
  whatsappNumber: string;
  igAccountId?: string;
  facebookPageId?: string;
  linkedinOrgId?: string;
  websiteUrl?: string;
  websiteLeadKey: string;
  alertTelegramChatId?: string;
  isActive: boolean;
  isDefault: boolean;
  leadCount: number;
  ruleCount: number;
}

interface ClientContextValue {
  clients: ClientSummary[];
  selectedClientId: string; // "all" or a MongoDB ObjectId string
  setSelectedClientId: (clientId: string) => void;
  selectedClient: ClientSummary | null;
  loading: boolean;
  refreshClients: () => Promise<void>;
}

const STORAGE_KEY = "slb_selected_client_id";

const ClientContext = createContext<ClientContextValue | null>(null);

export function ClientProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [selectedClientId, setSelectedClientIdState] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const setSelectedClientId = useCallback((clientId: string) => {
    setSelectedClientIdState(clientId);
    try {
      window.localStorage.setItem(STORAGE_KEY, clientId);
    } catch {
      // Ignore storage errors in private mode.
    }
  }, []);

  const refreshClients = useCallback(async () => {
    try {
      const response = await fetch("/api/clients", { cache: "no-store" });
      if (!response.ok) return;
      const json = (await response.json()) as {
        ok: boolean;
        items?: ClientSummary[];
      };
      if (!json.ok || !json.items) return;
      setClients(json.items);

      setSelectedClientIdState((prev) => {
        if (prev === "all") return "all";
        return json.items?.some((c) => c._id === prev) ? prev : "all";
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let stored = "all";
    try {
      stored = window.localStorage.getItem(STORAGE_KEY) || "all";
    } catch {
      stored = "all";
    }

    fetch("/api/clients", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !active) return;
        const json = (await response.json()) as {
          ok: boolean;
          items?: ClientSummary[];
        };
        if (!active || !json.ok || !json.items) return;
        setClients(json.items);
        if (stored !== "all" && json.items.some((c) => c._id === stored)) {
          setSelectedClientIdState(stored);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedClient =
    selectedClientId === "all"
      ? null
      : clients.find((client) => client._id === selectedClientId) ?? null;

  return (
    <ClientContext.Provider
      value={{
        clients,
        selectedClientId,
        setSelectedClientId,
        selectedClient,
        loading,
        refreshClients,
      }}
    >
      {children}
    </ClientContext.Provider>
  );
}

export function useSelectedClient(): ClientContextValue {
  const ctx = useContext(ClientContext);
  if (!ctx) {
    throw new Error("useSelectedClient must be used inside ClientProvider");
  }
  return ctx;
}
