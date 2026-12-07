import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

export function clients(request: Request) {
  const url = Deno.env.get('SUPABASE_URL')!
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  if (!publicKey) throw new Error('Supabase public key is missing from Edge Function environment.')
  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || ''
  const userClient = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  return { service, userClient, token }
}
