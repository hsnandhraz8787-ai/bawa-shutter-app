import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

/**
 * STANDALONE LOCAL-ONLY STUB
 *
 * Intentionally disconnected from Lovable / Supabase so this separate app
 * NEVER reads, writes, or modifies any data on Lovable.
 * All quotations, bills, GST records, measurements, orders, parties, and
 * settings are stored locally on the user's device with JSON Backup/Restore.
 */
const STANDALONE_MSG = "Standalone offline mode — Lovable cloud disconnected.";

function createChain() {
  const result = { data: null, error: { message: STANDALONE_MSG } };
  const chain: Record<string, unknown> = {};
  const methods = ["select", "insert", "upsert", "update", "delete", "eq", "neq", "order", "limit"];
  for (const m of methods) {
    chain[m] = () => chain;
  }
  chain.maybeSingle = async () => result;
  chain.single = async () => result;
  chain.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve({ data: [], error: { message: STANDALONE_MSG } }).then(resolve, reject);
  return chain;
}

const standaloneStub = {
  from: () => createChain(),
  functions: {
    invoke: async () => ({
      data: null,
      error: { message: "Auto-scan is disabled in standalone mode. Please enter bill details manually." },
    }),
  },
  channel: () => ({
    on() {
      return this;
    },
    subscribe() {
      return this;
    },
  }),
  removeChannel: () => Promise.resolve("ok"),
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => ({
      data: {
        subscription: {
          unsubscribe: () => undefined,
        },
      },
    }),
    signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: STANDALONE_MSG } }),
    signOut: async () => ({ error: null }),
  },
};

export const supabase = standaloneStub as unknown as SupabaseClient<Database>;