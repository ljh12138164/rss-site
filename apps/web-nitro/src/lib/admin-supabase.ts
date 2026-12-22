import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
let browserClient: SupabaseClient | undefined

export function createAdminBrowserClient() {
  if (!url || !key) throw new Error('Supabase is not configured')
  browserClient ??= createClient(url, key)
  return browserClient
}
