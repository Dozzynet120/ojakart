import { clients } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const { service, userClient } = clients(request)
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Sign in first.' }, 401)
  const { data: admin } = await service.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle()
  if (!admin) return json({ error: 'Administrator access required.' }, 403)
  let input: { shop_id?: string; decision?: string }
  try { input = await request.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  if (!input.shop_id || !['approve', 'reject'].includes(String(input.decision))) return json({ error: 'Choose a shop and review decision.' }, 400)
  const approved = input.decision === 'approve'
  const { error } = await service.from('shops').update({ review_status: approved ? 'approved' : 'rejected', is_published: approved, verified_at: approved ? new Date().toISOString() : null }).eq('id', input.shop_id)
  if (error) return json({ error: 'Could not save the review decision.' }, 500)
  return json({ ok: true })
})
