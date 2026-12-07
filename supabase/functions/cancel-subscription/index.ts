import { clients } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  const { service, userClient } = clients(request)
  if (!secret) return json({ error: 'Subscription management is not configured.' }, 503)
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Sign in first.' }, 401)
  let shopId: string
  try { shopId = String((await request.json()).shop_id || '') } catch { return json({ error: 'Invalid request.' }, 400) }
  const { data: shop } = await service.from('shops').select('id').eq('id', shopId).eq('owner_id', user.id).maybeSingle()
  if (!shop) return json({ error: 'Shop not found.' }, 404)
  const { data: subscription } = await service.from('shop_subscriptions').select('paystack_subscription_code,status').eq('shop_id', shopId).maybeSingle()
  const { data: token } = await service.from('shop_subscription_tokens').select('paystack_email_token').eq('paystack_subscription_code', subscription?.paystack_subscription_code || '').eq('shop_id', shopId).maybeSingle()
  if (!subscription?.paystack_subscription_code || !token?.paystack_email_token) return json({ error: 'Paystack has not provided subscription management details yet. Contact support to stop renewal.' }, 409)
  const response = await fetch('https://api.paystack.co/subscription/disable', {
    method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: subscription.paystack_subscription_code, token: token.paystack_email_token }),
  })
  const result = await response.json()
  if (!response.ok || !result.status) return json({ error: 'Paystack could not stop renewal. Please try again or contact support.' }, 502)
  const { error } = await service.from('shop_subscriptions').update({ cancel_at_period_end: true }).eq('shop_id', shopId)
  if (error) return json({ error: 'Renewal was stopped, but the subscription status could not be saved.' }, 500)
  return json({ ok: true })
})
