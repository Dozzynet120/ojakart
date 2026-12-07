import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'
import { json } from '../_shared/http.ts'

async function sign(raw: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  return diff === 0
}

async function signatureMatches(raw: string, request: Request) {
  const currentTime = Math.floor(Date.now() / 1000)
  const modern = request.headers.get('paystack-signature') || ''
  const signingSecret = Deno.env.get('PAYSTACK_WEBHOOK_SECRET')
  if (modern && signingSecret) {
    let timestamp = ''
    const signatures: string[] = []
    for (const part of modern.split(',')) {
      const separator = part.indexOf('=')
      if (separator < 0) continue
      const key = part.slice(0, separator).trim()
      const value = part.slice(separator + 1).trim()
      if (key === 't') timestamp = value
      if (key === 'v1') signatures.push(value.slice(value.indexOf(':') + 1))
    }
    const seconds = Number(timestamp)
    if (/^\d+$/.test(timestamp) && Math.abs(currentTime - seconds) <= 300) {
      const expected = await sign(`${timestamp}.${raw}`, signingSecret)
      if (signatures.some((value) => /^[0-9a-f]{128}$/.test(value) && constantTimeEqual(value, expected))) return true
    }
  }
  const legacy = request.headers.get('x-paystack-signature') || ''
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  if (legacy && secret && /^[0-9a-f]{128}$/.test(legacy)) return constantTimeEqual(legacy, await sign(raw, secret))
  return false
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!secret || !url || !serviceKey) return json({ error: 'Webhook is not configured.' }, 503)
  const raw = await request.text()
  if (!await signatureMatches(raw, request)) return json({ error: 'Invalid signature.' }, 401)
  let event: { event?: string; data?: Record<string, unknown> }
  try { event = JSON.parse(raw) } catch { return json({ error: 'Invalid payload.' }, 400) }
  const data = event.data || {}
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  if (event.event === 'subscription.create') {
    const subscriptionCode = String(data.subscription_code || '')
    const emailToken = String(data.email_token || '')
    if (subscriptionCode && emailToken) {
      let shopId: string | null = null
      const { data: current } = await db.from('shop_subscriptions').select('shop_id').eq('paystack_subscription_code', subscriptionCode).maybeSingle()
      shopId = current?.shop_id || null
      const customer = data.customer as Record<string, unknown> | undefined
      const providerPlan = data.plan as Record<string, unknown> | undefined
      const email = String(customer?.email || '').toLowerCase()
      const planCode = String(providerPlan?.plan_code || '')
      if (!shopId && email && planCode) {
        const { data: plan } = await db.from('subscription_plans').select('code').eq('paystack_plan_code', planCode).maybeSingle()
        if (plan) {
          const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
          const { data: pendingCheckout } = await db.from('subscription_checkout_refs').select('reference,shop_id').eq('customer_email', email).eq('plan_code', plan.code).is('paystack_subscription_code', null).gte('created_at', since).order('created_at', { ascending: false }).limit(1).maybeSingle()
          if (pendingCheckout) {
            shopId = pendingCheckout.shop_id
            await db.from('subscription_checkout_refs').update({ paystack_subscription_code: subscriptionCode }).eq('reference', pendingCheckout.reference)
          }
        }
      }
      if (shopId) await db.from('shop_subscriptions').update({ paystack_subscription_code: subscriptionCode }).eq('shop_id', shopId)
      await db.from('shop_subscription_tokens').upsert({ paystack_subscription_code: subscriptionCode, shop_id: shopId, paystack_email_token: emailToken, updated_at: new Date().toISOString() }, { onConflict: 'paystack_subscription_code' })
    }
  }
  if (event.event === 'charge.success') {
    const reference = String(data.reference || '')
    if (!reference) return json({ ok: true })
    const verified = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${secret}` } })
    const check = await verified.json()
    const payment = check.data
    const metadata = payment?.metadata || {}
    if (!check.status || payment?.status !== 'success') return json({ ok: true })
    const { data: duplicate } = await db.from('shop_subscriptions').select('id').eq('last_payment_reference', reference).maybeSingle()
    if (duplicate) return json({ ok: true })
    const { data: checkout } = await db.from('subscription_checkout_refs').select('shop_id,owner_id,plan_code').eq('reference', reference).maybeSingle()
    let shopId = checkout?.shop_id as string | undefined
    let planCode = checkout?.plan_code as string | undefined
    const paystackSubscriptionCode = String(payment.subscription_code || payment.subscription?.subscription_code || '')
    if (!checkout && paystackSubscriptionCode) {
      const { data: current } = await db.from('shop_subscriptions').select('shop_id,plan_code').eq('paystack_subscription_code', paystackSubscriptionCode).maybeSingle()
      if (current) { shopId = current.shop_id; planCode = current.plan_code }
    }
    if (!shopId || !planCode) return json({ ok: true })
    const [{ data: shop }, { data: plan }] = await Promise.all([
      db.from('shops').select('id,owner_id,review_status,is_published').eq('id', shopId).maybeSingle(),
      db.from('subscription_plans').select('code,price_ngn').eq('code', planCode).maybeSingle(),
    ])
    if (!shop || (checkout && shop.owner_id !== checkout.owner_id) || (checkout && metadata.owner_id && metadata.owner_id !== checkout.owner_id) || (checkout && metadata.plan_code && metadata.plan_code !== checkout.plan_code) || !plan || shop.review_status !== 'approved' || !shop.is_published || payment.currency !== 'NGN' || Number(payment.amount) !== Math.round(Number(plan.price_ngn) * 100)) return json({ ok: true })
    const { data: applied, error } = await db.rpc('apply_verified_shop_payment', { p_shop_id: shop.id, p_plan_code: plan.code, p_reference: reference, p_paystack_subscription_code: paystackSubscriptionCode || null })
    if (error || !applied) return json({ error: 'Could not activate subscription.' }, 500)
    if (paystackSubscriptionCode) {
      await db.from('subscription_checkout_refs').update({ paystack_subscription_code: paystackSubscriptionCode }).eq('reference', reference)
      await db.from('shop_subscription_tokens').update({ shop_id: shop.id }).eq('paystack_subscription_code', paystackSubscriptionCode)
    }
  }
  if (event.event === 'invoice.payment_failed') {
    const code = String((data.subscription as Record<string, unknown> | undefined)?.subscription_code || '')
    if (code) await db.from('shop_subscriptions').update({ status: 'past_due' }).eq('paystack_subscription_code', code)
  }
  if (event.event === 'subscription.disable') {
    const code = String(data.subscription_code || '')
    if (code) await db.from('shop_subscriptions').update({ status: 'active', cancel_at_period_end: true }).eq('paystack_subscription_code', code)
  }
  if (event.event === 'subscription.not_renew') {
    const code = String(data.subscription_code || '')
    if (code) await db.from('shop_subscriptions').update({ cancel_at_period_end: true }).eq('paystack_subscription_code', code)
  }
  return json({ ok: true })
})
