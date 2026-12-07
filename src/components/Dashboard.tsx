import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { ArrowLeft, BadgeCheck, Box, Check, CircleHelp, ExternalLink, MapPin, MessageCircle, Plus, Store, X, ShieldCheck, CreditCard, LocateFixed } from 'lucide-react'
import type { Category, ProductCard } from '../data'
import { categories, demoProducts, formatNaira } from '../data'
import { supabase } from '../lib/supabase'

type Shop = { id: string; name: string; category: string; area: string; city: string; state: string; address: string; description: string; whatsapp: string; phone?: string | null; latitude?: number | null; longitude?: number | null; review_status?: 'pending' | 'approved' | 'rejected' }
type MerchantProduct = { id: string; shop_id: string; name: string; category: string; price: number | null; price_type: 'fixed' | 'quote'; image_url: string | null; in_stock: boolean; is_active: boolean; description: string }
type Plan = { code: string; name: string; description: string; price_ngn: number | null; product_limit: number | null }
type Subscription = { plan_code: string; status: string; ends_at: string | null; cancel_at_period_end: boolean }
type ReviewShop = { id: string; name: string; area: string; category: string; address: string; whatsapp: string; created_at: string }
type Props = { user: User | null; demoMode: boolean; onClose: () => void; onLogout: () => void; onProductAdded: (product: ProductCard) => void }

const demoShopKey = 'ojakart-preview-shop'
const demoProductsKey = 'ojakart-preview-products'

export default function Dashboard({ user, demoMode, onClose, onLogout, onProductAdded }: Props) {
  const [shop, setShop] = useState<Shop | null>(null)
  const [items, setItems] = useState<MerchantProduct[]>([])
  const [loading, setLoading] = useState(!demoMode)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [shopName, setShopName] = useState('')
  const [category, setCategory] = useState<Category>('Groceries')
  const [area, setArea] = useState('Yaba')
  const [whatsapp, setWhatsapp] = useState('')
  const [productName, setProductName] = useState('')
  const [productCategory, setProductCategory] = useState<Category>('Groceries')
  const [price, setPrice] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [contactCount, setContactCount] = useState(0)
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [plans, setPlans] = useState<Plan[]>([])
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [productLimit, setProductLimit] = useState<number | null>(10)
  const [admin, setAdmin] = useState(false)
  const [reviewShops, setReviewShops] = useState<ReviewShop[]>([])
  const [workingShop, setWorkingShop] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      if (demoMode) {
        const rawShop = localStorage.getItem(demoShopKey)
        const rawProducts = localStorage.getItem(demoProductsKey)
        if (rawShop) {
          const loadedShop = JSON.parse(rawShop) as Shop
          if (alive) { setShop(loadedShop); setShopName(loadedShop.name); setCategory(loadedShop.category as Category); setArea(loadedShop.area); setWhatsapp(loadedShop.whatsapp) }
        }
        if (rawProducts && alive) setItems(JSON.parse(rawProducts) as MerchantProduct[])
        setLoading(false)
        return
      }
      if (!supabase || !user) return
      setLoading(true)
      const { data, error: loadError } = await supabase.from('shops').select('*').eq('owner_id', user.id).maybeSingle()
      if (!alive) return
      if (loadError) setError(loadError.message)
      if (data) {
        const loadedShop = data as unknown as Shop
        setShop(loadedShop); setShopName(loadedShop.name); setCategory(loadedShop.category as Category); setArea(loadedShop.area); setWhatsapp(loadedShop.whatsapp); setLatitude(loadedShop.latitude == null ? '' : String(loadedShop.latitude)); setLongitude(loadedShop.longitude == null ? '' : String(loadedShop.longitude))
        const { data: productRows, error: productError } = await supabase.from('products').select('*').eq('shop_id', loadedShop.id).order('created_at', { ascending: false })
        if (productError) setError(productError.message)
        if (productRows) setItems(productRows as unknown as MerchantProduct[])
        const { count } = await supabase.from('contact_events').select('id', { count: 'exact', head: true }).eq('shop_id', loadedShop.id)
        if (alive) setContactCount(count || 0)
        const [{ data: planRows }, { data: subRow }, { data: adminRow }] = await Promise.all([
          supabase.from('subscription_plans').select('code,name,description,price_ngn,product_limit').eq('is_available', true),
          supabase.from('shop_subscriptions').select('plan_code,status,ends_at').eq('shop_id', loadedShop.id).maybeSingle(),
          supabase.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle(),
        ])
        if (alive) { const available = (planRows || []) as Plan[]; setPlans(available); setSubscription(subRow as Subscription | null); setAdmin(Boolean(adminRow)); setProductLimit(available.find((plan) => plan.code === subRow?.plan_code)?.product_limit ?? 10) }
      }
      if (!data) {
        const { data: adminRow } = await supabase.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle()
        if (alive) setAdmin(Boolean(adminRow))
      }
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [demoMode, user])

  async function useShopLocation() {
    if (!navigator.geolocation) { setError('Location is not available in this browser. Enter coordinates from a map instead.'); return }
    setError('Finding your shop location…')
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      setLatitude(coords.latitude.toFixed(6)); setLongitude(coords.longitude.toFixed(6)); setError('')
      if (shop && supabase) {
        const { error: updateError } = await supabase.from('shops').update({ latitude: coords.latitude, longitude: coords.longitude }).eq('id', shop.id)
        if (updateError) setError(updateError.message)
        else setNotice('Shop coordinates saved for accurate distance search.')
      }
    }, () => setError('Could not get the location. Enter coordinates from a map instead.'), { enableHighAccuracy: true, timeout: 12000 })
  }

  async function startSubscription(planCode: string) {
    if (!supabase || !shop) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: payError } = await supabase.functions.invoke('start-subscription', { body: { shop_id: shop.id, plan_code: planCode } })
    if (payError || data?.error || !data?.authorization_url) { setError(data?.error || payError?.message || 'Could not start checkout.'); setSaving(false); return }
    window.location.assign(data.authorization_url)
  }

  async function cancelSubscription() {
    if (!supabase || !shop) return
    if (!window.confirm('Stop the next renewal? Your paid access stays active until the current period ends.')) return
    setSaving(true); setError(''); setNotice('')
    const { data, error: cancelError } = await supabase.functions.invoke('cancel-subscription', { body: { shop_id: shop.id } })
    if (cancelError || data?.error) setError(data?.error || cancelError?.message || 'Could not stop renewal.')
    else { setSubscription((current) => current ? { ...current, cancel_at_period_end: true } : current); setNotice('Renewal stopped. Your current paid period remains active.') }
    setSaving(false)
  }

  async function reviewShop(shopId: string, decision: 'approve' | 'reject') {
    if (!supabase) return
    setWorkingShop(shopId); setError(''); setNotice('')
    const { data, error: reviewError } = await supabase.functions.invoke('moderate-shop', { body: { shop_id: shopId, decision } })
    if (reviewError || data?.error) setError(data?.error || reviewError?.message || 'Review could not be saved.')
    else { setReviewShops((current) => current.filter((item) => item.id !== shopId)); setNotice(`Shop ${decision === 'approve' ? 'approved and published' : 'rejected'}.`) }
    setWorkingShop('')
  }

  useEffect(() => {
    if (!admin || !supabase) return
    let alive = true
    void supabase.from('shops').select('id,name,area,category,address,whatsapp,created_at').eq('review_status', 'pending').order('created_at', { ascending: true }).then(({ data, error: queueError }) => {
      if (!alive) return
      if (queueError) setError(queueError.message)
      setReviewShops((data || []) as ReviewShop[])
    })
    return () => { alive = false }
  }, [admin])

  async function saveShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    const baseSlug = shopName.toLowerCase().trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    if (demoMode) {
      const newShop: Shop = { id: 'preview-shop', name: shopName.trim(), category, area, city: 'Lagos', state: 'Lagos', address: area, description: 'A neighbourhood shop on OjaKart.', whatsapp, latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null, review_status: 'pending' }
      localStorage.setItem(demoShopKey, JSON.stringify(newShop)); setShop(newShop); setNotice('Preview shop saved on this device. Connect Supabase to publish a real shop.')
      setSaving(false); return
    }
    if (!supabase || !user) { setSaving(false); setError('Sign in before creating your shop.'); return }
    try {
      const row = { owner_id: user.id, name: shopName.trim(), slug: `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`, category, area, city: 'Lagos', state: 'Lagos', address: area, description: 'A local shop on OjaKart.', whatsapp, latitude: latitude ? Number(latitude) : null, longitude: longitude ? Number(longitude) : null, is_published: false }
      const { data, error: saveError } = await supabase.from('shops').insert(row).select('*').single()
      if (saveError) throw saveError
      const created = data as unknown as Shop
      setShop(created); setNotice('Shop created. It will appear publicly after the OjaKart team reviews it.')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save your shop.') }
    finally { setSaving(false) }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!shop) return
    setSaving(true); setError(''); setNotice('')
    let image = imageUrl.trim() || demoProducts.find((item) => item.category === productCategory)?.imageUrl || demoProducts[0].imageUrl
    const parsedPrice = price.trim() ? Number(price.replace(/,/g, '')) : null
    if (demoMode) {
      const created: MerchantProduct = { id: `preview-${Date.now()}`, shop_id: shop.id, name: productName.trim(), category: productCategory, price: parsedPrice, price_type: parsedPrice === null ? 'quote' : 'fixed', image_url: image, in_stock: true, is_active: true, description: '' }
      const next = [created, ...items]; setItems(next); localStorage.setItem(demoProductsKey, JSON.stringify(next))
      onProductAdded({ id: created.id, shopId: shop.id, name: created.name, category: created.category as Category, price: created.price, priceType: created.price_type, imageUrl: image, shopName: shop.name, area: shop.area, distanceKm: null, confirmed: 'Just now', whatsapp: shop.whatsapp, verified: false, description: '' })
      setNotice('Preview listing added. It is saved on this device only.'); setProductName(''); setPrice(''); setImageUrl(''); setSaving(false); return
    }
    if (!supabase) { setSaving(false); setError('Backend connection is not configured.'); return }
    try {
      if (imageFile && user) {
        const extension = imageFile.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
        const objectPath = `${user.id}/${crypto.randomUUID()}.${extension}`
        const { data: uploaded, error: uploadError } = await supabase.storage.from('product-images').upload(objectPath, imageFile, { contentType: imageFile.type, upsert: false })
        if (uploadError) throw uploadError
        image = supabase.storage.from('product-images').getPublicUrl(uploaded.path).data.publicUrl
      }
      const { data, error: saveError } = await supabase.from('products').insert({ shop_id: shop.id, name: productName.trim(), category: productCategory, price: parsedPrice, price_type: parsedPrice === null ? 'quote' : 'fixed', image_url: image, in_stock: true, is_active: true }).select('*').single()
      if (saveError) throw saveError
      const created = data as unknown as MerchantProduct
      setItems((current) => [created, ...current])
      onProductAdded({ id: created.id, shopId: shop.id, name: created.name, category: created.category as Category, price: created.price, priceType: created.price_type, imageUrl: created.image_url || image, shopName: shop.name, area: shop.area, distanceKm: null, confirmed: 'Just now', whatsapp: shop.whatsapp, phone: shop.phone, verified: false })
      setNotice('Product saved. It will appear publicly once your shop is approved and published.')
      setProductName(''); setPrice(''); setImageUrl(''); setImageFile(null)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save this product.') }
    finally { setSaving(false) }
  }

  async function toggleStock(product: MerchantProduct) {
    if (demoMode) {
      const next = items.map((item) => item.id === product.id ? { ...item, in_stock: !item.in_stock } : item)
      setItems(next); localStorage.setItem(demoProductsKey, JSON.stringify(next)); return
    }
    if (!supabase) return
    const { error: updateError } = await supabase.from('products').update({ in_stock: !product.in_stock }).eq('id', product.id)
    if (updateError) setError(updateError.message)
    else setItems((current) => current.map((item) => item.id === product.id ? { ...item, in_stock: !item.in_stock } : item))
  }

  return (
    <div className="dashboard-shell">
      <header className="dashboard-topbar">
        <button className="back-link" onClick={onClose}><ArrowLeft size={17} />Back to OjaKart</button>
        <a className="brand brand-small" href="#top" aria-label="OjaKart home"><img className="brand-icon-image" src="/ojakart-mark.svg" alt="" /><span>oja<span className="brand-accent">Kart</span></span></a>
        <div className="dashboard-user"><span>{demoMode ? 'Preview merchant' : user?.email}</span>{!demoMode && <button className="text-button" onClick={onLogout}>Sign out</button>}</div>
      </header>
      <main className="dashboard-main">
        <div className="dashboard-heading"><div><p className="eyebrow">Merchant workspace</p><h1>Make your shop easier to find.</h1><p>Manage your OjaKart presence and keep neighbours in the know.</p></div><span className="dashboard-badge"><Store size={16} />{demoMode ? 'Preview mode' : 'Merchant account'}</span></div>
        {demoMode && <div className="preview-notice"><CircleHelp size={17} /><span>This is a local preview. Connect your Supabase project to save real shop listings and customer activity.</span></div>}
        {error && <div className="notice-error">{error}</div>}{notice && <div className="notice-success"><Check size={17} />{notice}</div>}
        {loading ? <div className="dashboard-loading">Loading your workspace…</div> : <>
          {admin && <section className="dashboard-panel moderation-panel"><div className="panel-heading"><div><span className="step-pill"><ShieldCheck size={16} /></span><div><h2>Shop review queue</h2><p>Only pending shop profiles appear here.</p></div></div></div>{reviewShops.length ? <div className="review-list">{reviewShops.map((item) => <article className="review-list-item" key={item.id}><div><strong>{item.name}</strong><span>{item.category} · {item.area}</span><small>{item.address || 'No street address'} · WhatsApp {item.whatsapp}</small></div><div className="review-actions"><button className="button button-outline" disabled={workingShop === item.id} onClick={() => void reviewShop(item.id, 'reject')}>Reject</button><button className="button button-orange" disabled={workingShop === item.id} onClick={() => void reviewShop(item.id, 'approve')}>{workingShop === item.id ? 'Saving…' : 'Approve & publish'}</button></div></article>)}</div> : <p>No shops are waiting for review.</p>}</section>}
          <section className="dashboard-stats">
            <article><span className="stat-icon stat-orange"><Store size={19} /></span><small>Shop profile</small><strong>{shop?.review_status === 'approved' ? 'Published' : shop ? 'In review' : 'Not set up'}</strong></article>
            <article><span className="stat-icon stat-green"><Box size={19} /></span><small>Products listed</small><strong>{items.length}</strong></article>
            <article><span className="stat-icon stat-blue"><MessageCircle size={18} /></span><small>Customer contacts</small><strong>{contactCount}</strong></article>
            <article><span className="stat-icon stat-blue"><BadgeCheck size={19} /></span><small>Verification</small><strong>{shop?.review_status === 'approved' ? 'Approved' : 'Review pending'}</strong></article>
          </section>
          {!shop ? <section className="dashboard-panel">
            <div className="panel-heading"><div><span className="step-pill">01</span><div><h2>Set up your shop</h2><p>Start with the details customers use to find and contact you.</p></div></div></div>
            <form className="merchant-form" onSubmit={saveShop}>
              <label>Shop name<input required value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="e.g. Adunni Home Store" /></label>
              <div className="form-grid"><label>What do you sell?<select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{categories.map((item) => <option key={item.name}>{item.name}</option>)}</select></label><label>Neighbourhood<input required value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Yaba" /></label></div>
              <label>WhatsApp number<input required value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="234 800 000 0000" /></label>
              <div className="location-entry"><div><strong>Shop coordinates</strong><small>Needed for accurate nearby ranking. Location is saved with this shop profile.</small></div><button type="button" className="button button-outline" onClick={() => void useShopLocation()}><LocateFixed size={15} />Use this device</button></div>
              <div className="form-grid"><label>Latitude<input type="number" step="any" min="-90" max="90" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="6.5244" /></label><label>Longitude<input type="number" step="any" min="-180" max="180" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="3.3792" /></label></div>
              <button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : 'Create shop profile'}<ArrowLeft className="arrow-flip" size={17} /></button>
            </form>
          </section> : <>
            <section className="shop-status-panel"><div className="shop-status-icon"><Store size={21} /></div><div className="shop-status-copy"><span className="status-kicker">Your shop</span><h2>{shop.name}</h2><p><MapPin size={14} />{shop.area}, {shop.city}{shop.review_status !== 'approved' && <span className="status-dot">·</span>} {shop.review_status === 'approved' ? 'Approved and ready' : 'Waiting for review'}</p></div><span className={`review-chip ${shop.review_status === 'approved' ? 'review-approved' : ''}`}>{shop.review_status === 'approved' ? 'Approved' : 'Pending review'}</span></section>
            <section className="dashboard-panel location-edit-panel"><div><h2>Shop location</h2><p>Nearby results use these coordinates to calculate straight-line distance.</p></div><button type="button" className="button button-outline" onClick={() => void useShopLocation()}><LocateFixed size={15} />Update from this device</button><div className="form-grid"><label>Latitude<input type="number" step="any" min="-90" max="90" value={latitude} onChange={(e) => setLatitude(e.target.value)} onBlur={() => { if (shop && supabase && latitude && longitude) void supabase.from('shops').update({ latitude: Number(latitude), longitude: Number(longitude) }).eq('id', shop.id).then(({ error: e }) => e ? setError(e.message) : setNotice('Shop coordinates saved.')) }} /></label><label>Longitude<input type="number" step="any" min="-180" max="180" value={longitude} onChange={(e) => setLongitude(e.target.value)} onBlur={() => { if (shop && supabase && latitude && longitude) void supabase.from('shops').update({ latitude: Number(latitude), longitude: Number(longitude) }).eq('id', shop.id).then(({ error: e }) => e ? setError(e.message) : setNotice('Shop coordinates saved.')) }} /></label></div></section>
            <section className="dashboard-panel billing-panel"><div className="panel-heading"><div><span className="step-pill"><CreditCard size={16} /></span><div><h2>Subscription & listing limit</h2><p>{subscription ? `${subscription.plan_code} · ${subscription.status}${subscription.cancel_at_period_end ? ' · renewal stopped' : ''}` : 'Free plan'} · {items.length} of {productLimit ?? 'unlimited'} products used</p></div></div></div><div className="plan-cards">{plans.filter((plan) => plan.code !== 'free').map((plan) => { const active = subscription?.status === 'active' || subscription?.status === 'past_due'; return <article key={plan.code}><strong>{plan.name}</strong><p>{plan.description}</p><span>{plan.price_ngn == null ? 'Price not set' : `${formatNaira(plan.price_ngn)} / month`}</span><small>Up to {plan.product_limit ?? 'unlimited'} active product listings</small><button className="button button-orange" disabled={saving || active || !shop || shop.review_status !== 'approved'} onClick={() => void startSubscription(plan.code)}>{subscription?.plan_code === plan.code && subscription.status === 'active' ? 'Current plan' : active ? 'Available after current plan' : saving ? 'Opening checkout…' : 'Choose plan'}</button></article> })}</div>{subscription?.status === 'active' && !subscription.cancel_at_period_end && <button className="button button-outline cancel-plan-button" disabled={saving} onClick={() => void cancelSubscription()}>{saving ? 'Working…' : 'Stop next renewal'}</button>}{subscription?.cancel_at_period_end && subscription.ends_at && <small className="upload-hint">Paid access is scheduled to end {new Date(subscription.ends_at).toLocaleDateString('en-NG')}.</small>}{shop.review_status !== 'approved' && <small className="upload-hint">Paid plans are available after your shop is approved.</small>}</section>
            <div className="dashboard-columns">
              <section className="dashboard-panel"><div className="panel-heading"><div><span className="step-pill">02</span><div><h2>Add a product</h2><p>Keep prices and availability current.</p></div></div></div>
                <form className="merchant-form" onSubmit={addProduct}>
                  <label>Product name<input required value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="What are you selling?" /></label>
                  <div className="form-grid"><label>Category<select value={productCategory} onChange={(e) => setProductCategory(e.target.value as Category)}>{categories.map((item) => <option key={item.name}>{item.name}</option>)}</select></label><label>Price in naira<input value={price} onChange={(e) => setPrice(e.target.value)} type="number" min="0" step="100" placeholder="Leave blank for quote" /></label></div>
                  <label>Product photo URL <span className="optional-label">(optional)</span><input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Paste an image link" /></label>
                  <label>Or upload a product photo <span className="optional-label">(JPG, PNG or WebP · max 5 MB)</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={demoMode} onChange={(e) => setImageFile(e.target.files?.[0] || null)} />{demoMode && <small className="upload-hint">Photo uploads become available after connecting Supabase.</small>}</label>
                  <button className="button button-orange" disabled={saving || (productLimit !== null && items.filter((item) => item.is_active).length >= productLimit)}><Plus size={17} />{saving ? 'Saving…' : productLimit !== null && items.filter((item) => item.is_active).length >= productLimit ? 'Listing limit reached' : 'Add product listing'}</button>
                  {productLimit !== null && items.filter((item) => item.is_active).length >= productLimit && <small className="upload-hint">Choose a paid plan or deactivate an existing listing to add more products.</small>}
                </form>
              </section>
              <section className="dashboard-panel listing-panel"><div className="panel-heading"><div><span className="step-pill">03</span><div><h2>Your listings</h2><p>{items.length} products in your catalogue</p></div></div></div>
                {items.length ? <div className="merchant-listings">{items.map((item) => <div className="merchant-listing" key={item.id}><img src={item.image_url || demoProducts[0].imageUrl} alt="" /><div className="merchant-listing-copy"><strong>{item.name}</strong><small>{item.price == null ? 'Price on request' : formatNaira(item.price)}</small></div><button className={`stock-switch ${item.in_stock ? 'in-stock' : ''}`} onClick={() => void toggleStock(item)} aria-label={`Mark ${item.name} ${item.in_stock ? 'out of stock' : 'in stock'}`}><span />{item.in_stock ? 'In stock' : 'Sold out'}</button></div>)}</div> : <div className="empty-listings"><Box size={24} /><p>Your products will appear here. Add your first listing to get started.</p></div>}
              </section>
            </div>
            <p className="approval-note"><CircleHelp size={15} />New shops and products are reviewed before appearing in public search. OjaKart does not promise a Google ranking.</p>
          </>}
        </>}
        <footer className="dashboard-footer"><span>OjaKart Merchant Workspace</span><a href="#help">Need a hand? <ExternalLink size={13} /></a></footer>
      </main>
      <button className="dashboard-close-mobile" aria-label="Close workspace" onClick={onClose}><X size={20} /></button>
    </div>
  )
}
