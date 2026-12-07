import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

async function hash(value: string) {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return response({ error: 'Use POST.' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const hashSalt = Deno.env.get('CONTACT_HASH_SALT')
  if (!url || !serviceKey || !hashSalt) return response({ error: 'Contact tracking is not configured.' }, 503)

  let input: { shop_id?: unknown; product_id?: unknown; contact_type?: unknown }
  try { input = await request.json() } catch { return response({ error: 'Invalid JSON.' }, 400) }
  const shopId = typeof input.shop_id === 'string' ? input.shop_id : ''
  const productId = typeof input.product_id === 'string' ? input.product_id : null
  const contactType = input.contact_type
  if (!/^[0-9a-f-]{36}$/i.test(shopId) || (productId && !/^[0-9a-f-]{36}$/i.test(productId)) || !['whatsapp', 'call', 'directions'].includes(String(contactType))) {
    return response({ error: 'Invalid contact details.' }, 400)
  }

  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const visitorHash = await hash(`${hashSalt}:${forwarded}`)
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: shop, error: shopError } = await db.from('shops').select('id').eq('id', shopId).eq('is_published', true).eq('review_status', 'approved').maybeSingle()
  if (shopError || !shop) return response({ error: 'Shop not found.' }, 404)

  if (productId) {
    const { data: product } = await db.from('products').select('id').eq('id', productId).eq('shop_id', shopId).eq('is_active', true).eq('in_stock', true).maybeSingle()
    if (!product) return response({ error: 'Listing not found.' }, 404)
  }

  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString()
  const { count } = await db.from('contact_events').select('id', { count: 'exact', head: true }).eq('visitor_hash', visitorHash).gte('created_at', since)
  if ((count || 0) >= 20) return response({ error: 'Please try again later.' }, 429)

  const { error: insertError } = await db.from('contact_events').insert({ shop_id: shopId, product_id: productId, contact_type: contactType, visitor_hash: visitorHash })
  if (insertError) return response({ error: 'Could not record contact.' }, 500)
  return response({ ok: true })
})
