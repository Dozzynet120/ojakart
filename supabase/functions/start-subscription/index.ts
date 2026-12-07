import { clients } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/http.ts'

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  const appUrl = Deno.env.get('APP_URL')
  const { service, userClient } = clients(request)
  if (!secret || !appUrl) return json({ error: 'Subscription payments are not configured yet.' }, 503)
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'Sign in to start a subscription.' }, 401)
  let input: { shop_id?: string; plan_code?: string }
  try { input = await request.json() } catch { return json({ error: 'Invalid request.' }, 400) }
  if (!input.shop_id || !input.plan_code) return json({ error: 'Select a shop and plan.' }, 400)
  const [{ data: shop }, { data: plan }] = await Promise.all([
    service.from('shops').select('id,owner_id,name,review_status,is_published').eq('id', input.shop_id).eq('owner_id', user.id).maybeSingle(),
    service.from('subscription_plans').select('code,name,price_ngn,paystack_plan_code,is_available').eq('code', input.plan_code).maybeSingle(),
  ])
  if (!shop) return json({ error: 'Shop not found.' }, 404)
  if (shop.review_status !== 'approved' || !shop.is_published) return json({ error: 'Your shop must be approved before starting paid billing.' }, 403)
  if (!plan?.is_available || !plan.price_ngn || plan.code === 'free') return json({ error: 'This paid plan is unavailable.' }, 400)
  let planCode = plan.paystack_plan_code
  if (!planCode) {
    const response = await fetch('https://api.paystack.co/plan', { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `OjaKart ${plan.name}`, amount: Math.round(Number(plan.price_ngn) * 100), interval: 'monthly', currency: 'NGN', description: plan.name }) })
    const result = await response.json()
    if (!response.ok || !result.status || !result.data?.plan_code) return json({ error: 'Paystack could not create the billing plan.' }, 502)
    planCode = result.data.plan_code
    const { error } = await service.from('subscription_plans').update({ paystack_plan_code: planCode }).eq('code', plan.code)
    if (error) return json({ error: 'Could not save the Paystack plan reference.' }, 500)
  }
  const initialized = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, plan: planCode, callback_url: `${appUrl.replace(/\/$/, '')}/?billing=return`, metadata: { shop_id: shop.id, plan_code: plan.code, owner_id: user.id } }),
  })
  const result = await initialized.json()
  if (!initialized.ok || !result.status || !result.data?.authorization_url) return json({ error: 'Paystack could not start checkout.' }, 502)
  const { error: referenceError } = await service.from('subscription_checkout_refs').insert({ reference: result.data.reference, shop_id: shop.id, owner_id: user.id, plan_code: plan.code, customer_email: user.email?.toLowerCase() })
  if (referenceError) return json({ error: 'Could not save the checkout record. Please try again.' }, 500)
  return json({ authorization_url: result.data.authorization_url })
})
