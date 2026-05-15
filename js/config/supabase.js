/**
 * EBS Attendance System — Supabase Client Configuration
 *
 * SETUP INSTRUCTIONS:
 * 1. Go to your Supabase project dashboard
 * 2. Navigate to Settings > API
 * 3. Copy your Project URL and anon/public key
 * 4. Replace the placeholder values below
 */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// ── Configuration ─────────────────────────────────────────
const SUPABASE_URL     = 'https://hyanlahismwqjbpkiyhx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_X7_pIfBu_i2VVtJIiU_2Qw_P3QG5z5-';

if (SUPABASE_URL === 'YOUR_SUPABASE_PROJECT_URL') {
  console.warn('[EBS] Supabase URL not configured. Edit js/config/supabase.js');
}

// ── Client Instance ───────────────────────────────────────
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken:    true,
    persistSession:      true,
    detectSessionInUrl:  true,
    storageKey:          'ebs-auth-session',
  },
  global: {
    headers: {
      'x-application': 'ebs-attendance-v1',
    },
  },
});

export default supabase;
