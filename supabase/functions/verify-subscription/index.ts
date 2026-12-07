import { clients } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  const { service, userClient } = clients(request)
  if (!secret) return json({ error: 'Payment verification is not configured.' }, 503)
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Sign in to verify this payment.' }, 401)
  let reference: string
  try { reference = String((await request.json()).reference || '') } catch { return json({ error: 'Invalid request.' }, 400) }
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(reference)) return json({ error: 'Invalid payment reference.' }, 400)
  const verified = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` } })
  const result = await verified.json()
  if (!verified.ok || !result.status || result.data?.status !== 'success') return json({ error: 'Payment is not confirmed yet.' }, 402)
  const payment = result.data
  const metadata = payment.metadata || {}
  const { data: checkout } = await service.from('subscription_checkout_refs').select('shop_id,owner_id,plan_code').eq('reference', reference).maybeSingle()
  if (!checkout || checkout.owner_id !== user.id || (metadata.owner_id && metadata.owner_id !== user.id) || (metadata.shop_id && metadata.shop_id !== checkout.shop_id) || (metadata.plan_code && metadata.plan_code !== checkout.plan_code)) return json({ error: 'This payment does not match your shop account.' }, 403)
  const { data: alreadyApplied } = await service.from('shop_subscriptions').select('id').eq('last_payment_reference', reference).maybeSingle()
  if (alreadyApplied) return json({ ok: true, status: 'active' })
  const [{ data: shop }, { data: plan }] = await Promise.all([
    service.from('shops').select('id,owner_id').eq('id', checkout.shop_id).eq('owner_id', user.id).maybeSingle(),
    service.from('subscription_plans').select('code,price_ngn').eq('code', checkout.plan_code).maybeSingle(),
  ])
  if (!shop || !plan || Number(payment.amount) !== Math.round(Number(plan.price_ngn) * 100) || payment.currency !== 'NGN') return json({ error: 'Payment details do not match the selected plan.' }, 403)
  const subscriptionCode = String(payment.subscription_code || payment.subscription?.subscription_code || '') || null
  const { data: applied, error } = await service.rpc('apply_verified_shop_payment', { p_shop_id: shop.id, p_plan_code: plan.code, p_reference: reference, p_paystack_subscription_code: subscriptionCode })
  if (error || !applied) return json({ error: 'Payment is confirmed but subscription update failed. Please contact support.' }, 500)
  return json({ ok: true, status: 'active' })
})
