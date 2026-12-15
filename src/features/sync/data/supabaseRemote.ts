import type { SupabaseClient } from '@supabase/supabase-js';

import type { PullCursor, RemoteSource } from './pullEngine';
import type { RemoteSink, SyncTable } from './syncEngine';

type Client = Pick<SupabaseClient, 'from'>;

/** PostgREST logic-tree values must be quoted when they contain reserved characters (":", "+", ","). */
const quote = (v: string) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function createSupabaseSink(client: Client): RemoteSink {
  return {
    upsert: async (table, rows) => {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      // Never include row data in errors (it may be health data).
      if (error) throw new Error(`${table}: ${error.code ?? 'error'}`);
    },
  };
}

export function createSupabaseSource(client: Client): RemoteSource {
  return {
    fetchPage: async (table: SyncTable, after: PullCursor, limit: number) => {
      const ts = quote(after.ts);
      const { data, error } = await client
        .from(table)
        .select('*')
        .or(`server_updated_at.gt.${ts},and(server_updated_at.eq.${ts},id.gt.${quote(after.id)})`)
        .order('server_updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      if (error) throw new Error(`${table}: ${error.code ?? 'error'}`);
      return (data ?? []) as Record<string, unknown>[];
    },
  };
}
