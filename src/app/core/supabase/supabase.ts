import { InjectionToken } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sessionStore } from './session-storage';

/**
 * Supabase project settings.
 *
 * The publishable key is meant to be public: it ships in every browser bundle. Company data is
 * protected by row-level security in the database (see supabase/migrations), which only lets
 * signed-in staff read or change anything. Never put the secret / service_role key here.
 */
export const SUPABASE_URL = 'https://rqtsjylaedtuzeiimlhn.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Oz1rMGIUh47gxnD-w21K7Q_WBgonBIc';

/** Returns the one Supabase client of the app. */
export type SupabaseLoader = () => Promise<SupabaseClient>;

/**
 * The Supabase library is downloaded as its own chunk on first use (the route guards ask for it
 * straight away), which keeps the startup bundle small. Tests replace the loader with a fake.
 */
export const SUPABASE = new InjectionToken<SupabaseLoader>('SUPABASE', {
  providedIn: 'root',
  factory: () => {
    let client: Promise<SupabaseClient> | undefined;
    return () =>
      (client ??= import('@supabase/supabase-js').then(({ createClient }) =>
        // The session goes to localStorage or sessionStorage, following "Remember me".
        createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { storage: sessionStore } }),
      ));
  },
});
