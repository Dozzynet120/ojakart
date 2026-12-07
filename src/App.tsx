import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown, Clock3,
  Compass, Heart, LocateFixed, MapPin, Menu, MessageCircle, Search, ShieldCheck,
  Sparkles, Store, X,
} from 'lucide-react'
import AuthModal from './components/AuthModal'
import Dashboard from './components/Dashboard'
import LegalModal, { type LegalPage } from './components/LegalModal'
import ProductModal from './components/ProductModal'
import { categories, demoProducts, formatNaira, type Category, type ProductCard } from './data'
import type { Database } from './lib/database.types'
import { isSupabaseConfigured, supabase } from './lib/supabase'

const photos = {
  hero: 'https://images.unsplash.com/photo-1734255026082-82fdc81991f0?auto=format&fit=crop&w=1500&q=90',
  market: 'https://images.unsplash.com/photo-1665904285523-47c0a6fdfc0e?auto=format&fit=crop&w=1100&q=85',
}

function ProductTile({ product, favorite, onFavorite, onOpen }: { product: ProductCard; favorite: boolean; onFavorite: () => void; onOpen: () => void }) {
  return (
    <article className="product-card">
      <button className="product-image-button" onClick={onOpen} aria-label={`View ${product.name}`}>
        <img src={product.imageUrl} alt={product.name} loading="lazy" />
        <span className="image-category">{product.category}</span>
        {product.demo && <span className="image-demo">Sample</span>}
      </button>
      <button className={`favorite-button ${favorite ? 'is-favorite' : ''}`} aria-label={favorite ? 'Remove from saved items' : 'Save item'} onClick={onFavorite}><Heart size={17} fill={favorite ? 'currentColor' : 'none'} /></button>
      <div className="product-card-copy">
        <div className="product-card-heading"><h3>{product.name}</h3><span>{product.priceType === 'quote' || product.price == null ? 'Ask shop' : formatNaira(product.price)}</span></div>
        <p className="product-shop-name">{product.shopName}{product.verified && <BadgeCheck size={14} />}</p>
        <div className="product-meta"><span><MapPin size={13} />{product.area}{product.distanceKm !== null && <small className="distance-label"> · {product.distanceKm.toFixed(1)} km</small>}</span><i />{product.demo ? <span className="sample-meta">Preview listing</span> : <span><Clock3 size={13} />Updated {product.confirmed}</span>}</div>
        <button className="product-view-link" onClick={onOpen}>View item <ArrowUpRight size={15} /></button>
      </div>
    </article>
  )
}

function Brand({ small = false }: { small?: boolean }) {
  return <a className={`brand ${small ? 'brand-small' : ''}`} href="#top" aria-label="OjaKart home"><img className="brand-icon-image" src="/ojakart-mark.svg" alt="" /><span>oja<span className="brand-accent">Kart</span></span></a>
}

export default function App() {
  const [products, setProducts] = useState<ProductCard[]>(() => {
    const saved = localStorage.getItem('ojakart-preview-cards')
    return saved ? [...JSON.parse(saved) as ProductCard[], ...demoProducts] : demoProducts
  })
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'All'>('All')
  const [area, setArea] = useState('Lagos')
  const [sortMode, setSortMode] = useState<'nearby' | 'recent'>('nearby')
  const [favorites, setFavorites] = useState<string[]>(() => JSON.parse(localStorage.getItem('ojakart-saved') || '[]') as string[])
  const [selectedProduct, setSelectedProduct] = useState<ProductCard | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [legalPage, setLegalPage] = useState<LegalPage | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [backendMessage, setBackendMessage] = useState('')
  const [shopperPosition, setShopperPosition] = useState<{ lat: number; lng: number } | null>(null)
  const [locationNotice, setLocationNotice] = useState('')

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.auth.getSession().then(({ data }) => { if (alive) setUser(data.session?.user ?? null) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    async function loadProducts() {
      if (shopperPosition) {
        const { data, error } = await supabase!.rpc('find_nearby_products', { p_lat: shopperPosition.lat, p_lng: shopperPosition.lng, p_radius_meters: 25000 })
        if (error) { if (alive) setBackendMessage('Nearby search could not be loaded. Check that the location search database update has been applied.'); return }
        if (!alive) return
        const nearby = (data || []).map((row) => ({
          id: row.id, shopId: row.shop_id, name: row.name, category: row.category as Category, price: row.price,
          priceType: row.price_type as 'fixed' | 'quote', imageUrl: row.image_url || demoProducts[0].imageUrl,
          shopName: row.shop_name, area: row.shop_area, address: row.shop_address, distanceKm: row.distance_meters / 1000,
          confirmed: new Date(row.stock_confirmed_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }),
          whatsapp: row.shop_whatsapp, phone: row.shop_phone, verified: row.shop_verified, description: row.description,
        }))
        setProducts(nearby)
        return
      }
      const { data: rawRows, error } = await supabase!.from('products').select('*').eq('is_active', true).eq('in_stock', true).order('stock_confirmed_at', { ascending: false }).limit(48)
      if (error) { if (alive) setBackendMessage('Live listings could not be loaded. Showing the preview catalogue.'); return }
      const rows = (rawRows || []) as unknown as Database['public']['Tables']['products']['Row'][]
      const ids = [...new Set((rows || []).map((row) => row.shop_id))]
      if (!ids.length) { if (alive) setProducts([]); return }
      const { data: rawShops } = await supabase!.from('shops').select('*').in('id', ids).eq('is_published', true).eq('review_status', 'approved')
      if (!alive || !rawShops) return
      const shops = rawShops as unknown as Database['public']['Tables']['shops']['Row'][]
      const joined = (rows || []).flatMap((item) => {
        const shop = shops.find((entry) => entry.id === item.shop_id)
        if (!shop) return []
        return [{
          id: item.id, shopId: item.shop_id, name: item.name, category: item.category as Category,
          price: item.price, priceType: item.price_type, imageUrl: item.image_url || demoProducts[0].imageUrl,
          shopName: shop.name, area: shop.area, address: shop.address, distanceKm: null, confirmed: new Date(item.stock_confirmed_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }),
          whatsapp: shop.whatsapp, phone: shop.phone, verified: Boolean(shop.verified_at), description: item.description,
        }]
      })
      setProducts(joined)
    }
    void loadProducts()
    return () => { alive = false }
  }, [shopperPosition])

  useEffect(() => {
    if (!supabase) return
    const params = new URLSearchParams(window.location.search)
    const reference = params.get('reference') || params.get('trxref')
    if (!reference) return
    void supabase.functions.invoke('verify-subscription', { body: { reference } }).then(({ data, error }) => {
      if (error || data?.error) setBackendMessage('Payment is being confirmed. Your plan will update shortly after Paystack verifies it.')
      else setBackendMessage('Payment confirmed. Your shop subscription is active.')
      params.delete('reference'); params.delete('trxref')
      const suffix = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${suffix ? `?${suffix}` : ''}${window.location.hash}`)
    })
  }, [user])

  function requestShopperLocation() {
    if (!navigator.geolocation) { setLocationNotice('This browser does not provide location access. Enter your neighbourhood instead.'); return }
    setLocationNotice('Finding nearby shops…')
    navigator.geolocation.getCurrentPosition(
      (position) => { setShopperPosition({ lat: position.coords.latitude, lng: position.coords.longitude }); setArea('Nearby'); setLocationNotice('Sorted by straight-line distance from your location.') },
      () => setLocationNotice('Location was not available. You can still search by neighbourhood.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  }

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const locality = area.trim().toLowerCase()
    return products.filter((product) => {
      const matchesText = !normalized || [product.name, product.shopName, product.category, product.area].some((value) => value.toLowerCase().includes(normalized))
      const matchesCategory = category === 'All' || product.category === category
      const matchesArea = shopperPosition || !locality || product.area.toLowerCase().includes(locality) || locality.includes('lagos')
        return matchesText && matchesCategory && matchesArea
    }).sort((a, b) => sortMode === 'nearby' ? (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) : Number(b.confirmed.includes('Today')) - Number(a.confirmed.includes('Today')))
  }, [products, query, category, area, sortMode, shopperPosition])

  function toggleFavorite(id: string) {
    setFavorites((current) => {
      const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
      localStorage.setItem('ojakart-saved', JSON.stringify(next))
      return next
    })
  }

  function openMerchant() {
    setMenuOpen(false)
    if (isSupabaseConfigured && !user) setAuthOpen(true)
    else setDashboardOpen(true)
  }

  function searchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function addProductToGrid(product: ProductCard) {
    setProducts((current) => {
      const next = [product, ...current.filter((item) => item.id !== product.id)]
      if (product.id.startsWith('preview-')) localStorage.setItem('ojakart-preview-cards', JSON.stringify(next.filter((item) => item.id.startsWith('preview-'))))
      return next
    })
  }

  if (dashboardOpen) return <Dashboard user={user} demoMode={!isSupabaseConfigured} onClose={() => setDashboardOpen(false)} onLogout={async () => { await supabase?.auth.signOut(); setUser(null); setDashboardOpen(false) }} onProductAdded={addProductToGrid} />

  return (
    <div className="site-shell" id="top">
      <div className="top-strip"><span><Sparkles size={13} />Good shops are closer than you think.</span><span className="top-strip-right">Made for neighbourhoods across Nigeria <span className="flag-dot">●</span></span></div>
      <header className="site-header">
        <Brand />
        <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`}>
          <a href="#discover" onClick={() => setMenuOpen(false)}>Discover</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#community" onClick={() => setMenuOpen(false)}>Our community</a>
          <button className="mobile-sell-link" onClick={openMerchant}>Sell on OjaKart <ArrowRight size={15} /></button>
        </nav>
        <div className="header-actions">
          <button className="saved-link" onClick={() => { setCategory('All'); setQuery(''); document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }) }}><Heart size={17} />Saved<span>{favorites.length}</span></button>
          <button className="button button-dark header-sell" onClick={openMerchant}><Store size={16} />For businesses</button>
        </div>
        <button className="mobile-menu-button" aria-label="Toggle menu" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button>
      </header>

      {backendMessage && <div className="backend-banner"><CircleHelpIcon />{backendMessage}</div>}
      {!isSupabaseConfigured && <div className="preview-banner"><span className="preview-pulse" />Preview site · Sample shops and products are shown</div>}

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="kicker-line" />LOCAL FINDS. GOOD FEELING.</span>
            <h1>Your neighbourhood,<br /><em>well stocked.</em></h1>
            <p>Find the things you need from the shops around you. See what’s nearby, get a feel for the price, then talk to the seller directly.</p>
            <form className="hero-search" onSubmit={searchSubmit}>
              <label className="hero-search-what"><Search size={20} /><input aria-label="What are you looking for?" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="What are you looking for?" /></label>
              <span className="search-divider" />
              <label className="hero-search-where"><MapPin size={19} /><input aria-label="Neighbourhood" list="lagos-areas" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Neighbourhood" /><datalist id="lagos-areas"><option value="Yaba" /><option value="Surulere" /><option value="Ikeja" /><option value="Ojuelegba" /><option value="Alagomeji" /><option value="Lagos" /></datalist><ChevronDown className="location-chevron" size={15} /></label>
              <button className="button button-orange search-button" aria-label="Search nearby"><Search size={17} /><span>Find nearby</span></button>
            </form>
          <div className="hero-suggestions"><span>Try:</span>{['Fresh food', 'Fashion', 'Home essentials'].map((label, index) => <button key={label} onClick={() => { setQuery(label === 'Fresh food' ? 'food' : label === 'Fashion' ? 'fashion' : 'home'); setCategory(index === 1 ? 'Fashion' : index === 2 ? 'Home & living' : 'All') }}>{label}</button>)}<button onClick={requestShopperLocation}><LocateFixed size={14} />Use my location</button></div>
            {locationNotice && <small className="location-notice">{locationNotice}</small>}
            <div className="hero-trust"><div className="mini-avatars"><span>O</span><span>J</span><span>A</span></div><span>Helping good local businesses get found.</span></div>
          </div>
          <div className="hero-visual" aria-label="Local market produce">
            <div className="hero-photo-frame"><img src={photos.hero} alt="Fresh produce at a neighbourhood market" /></div>
            <div className="hero-photo-caption"><span className="caption-icon"><Compass size={17} /></span><span><strong>A little closer to home</strong><small>Discover around your corner</small></span><ArrowUpRight size={17} /></div>
            <div className="floating-find-card"><span className="floating-badge"><MapPin size={12} />NEAR YOU</span><div className="floating-imgs"><img src={photos.market} alt="" /><img src="https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=200&q=80" alt="" /></div><strong>Good things, close by.</strong><small>From shops in your area</small></div>
            <span className="hero-spark hero-spark-one">✳</span><span className="hero-spark hero-spark-two">✳</span>
          </div>
          <div className="hero-bottom-note"><span>01 / 03</span><span className="hero-scroll-line" /><span>FIND YOUR LOCAL</span><ArrowDownRight size={15} /></div>
        </section>

        <section className="category-section page-section" id="categories">
          <div className="section-title-row"><div><p className="eyebrow">A good place to start</p><h2>What are you <em>in the mood for?</em></h2></div><a className="text-link" href="#discover" onClick={() => setCategory('All')}>See everything <ArrowRight size={15} /></a></div>
          <div className="category-grid">{categories.map((item, index) => <button key={item.name} className={`category-card category-${index}`} onClick={() => { setCategory(item.name); document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' }) }}><span className="category-symbol">{item.icon}</span><span className="category-info"><strong>{item.name}</strong><small>{item.count}</small></span><ArrowUpRight size={16} className="category-arrow" /></button>)}</div>
        </section>

        <section className="discover-section page-section" id="discover">
          <div className="section-title-row discover-title"><div><p className="eyebrow"><span className="tiny-orange-dot" />THE LOCAL LOOKOUT</p><h2>Lovely finds <em>around you.</em></h2><p className="section-subtitle">Real neighbourhood shops. A quicker way to see what’s out there.</p></div><div className="discover-location"><MapPin size={16} /><span>Looking around</span><strong>{shopperPosition ? 'Your location' : area || 'Lagos'}</strong><ChevronDown size={14} /></div></div>
          <div className="filter-row"><div className="filter-tabs"><button className={category === 'All' ? 'active' : ''} onClick={() => setCategory('All')}>Everything</button>{categories.slice(0, 5).map((item) => <button className={category === item.name ? 'active' : ''} key={item.name} onClick={() => setCategory(item.name)}>{item.name}</button>)}</div><button className="sort-button" onClick={() => setSortMode((mode) => mode === 'nearby' ? 'recent' : 'nearby')}><span>Sort:</span>{sortMode === 'nearby' ? 'Closest first' : 'Recently updated'}<ChevronDown size={15} /></button></div>
          <div className="mobile-filter"><button onClick={() => setCategory('All')} className={category === 'All' ? 'active' : ''}>All finds</button>{categories.slice(0, 4).map((item) => <button key={item.name} onClick={() => setCategory(item.name)} className={category === item.name ? 'active' : ''}>{item.name}</button>)}</div>
          {filteredProducts.length ? <div className="product-grid">{filteredProducts.slice(0, 8).map((product) => <ProductTile key={product.id} product={product} favorite={favorites.includes(product.id)} onFavorite={() => toggleFavorite(product.id)} onOpen={() => setSelectedProduct(product)} />)}</div> : <div className="no-results"><span className="no-results-icon"><Search size={24} /></span><h3>No nearby finds yet</h3><p>Try another product or neighbourhood. We’re adding more local shops every day.</p><button className="button button-dark" onClick={() => { setQuery(''); setArea('Lagos'); setCategory('All') }}>Clear filters</button></div>}
          <div className="listing-footer"><span><span className="live-dot" />{isSupabaseConfigured ? 'Live local listings' : 'Preview catalogue'} · {filteredProducts.length} {filteredProducts.length === 1 ? 'find' : 'finds'}</span><button className="button button-outline" onClick={() => { setCategory('All'); setQuery(''); setArea('Lagos') }}>Explore more <ArrowRight size={16} /></button></div>
        </section>

        <section className="local-story page-section" id="how-it-works">
          <div className="story-image-wrap"><img src={photos.market} alt="Fresh produce at a local Lagos market" /><span className="story-image-stamp"><span>GOOD</span><span>THINGS</span><small>grow local</small></span><div className="story-image-caption"><span>NEIGHBOURHOOD NO. 001</span><strong>Yaba, Lagos</strong><MapPin size={16} /></div></div>
          <div className="story-copy"><p className="eyebrow">SHOP LOCAL, FEEL GOOD</p><h2>Big city.<br /><em>Neighbourhood</em><br />heart.</h2><p className="story-lede">Behind every shop is a person, a family, a little dream. OjaKart makes it easier for the good ones around you to be found.</p><div className="story-values"><div><span className="value-number">01</span><span><strong>See what’s nearby</strong><small>Explore independent shops, right in your area.</small></span></div><div><span className="value-number">02</span><span><strong>Get a feel for the price</strong><small>Know what to expect before you step out.</small></span></div><div><span className="value-number">03</span><span><strong>Talk to the seller</strong><small>Ask a question directly over WhatsApp.</small></span></div></div><a className="text-link story-link" href="#discover">Find your neighbourhood <ArrowRight size={16} /></a></div>
        </section>

        <section className="sell-cta page-section" id="community"><div className="sell-cta-pattern" /><div className="sell-cta-content"><span className="cta-icon"><Store size={23} /></span><p className="eyebrow">FOR THE PEOPLE BEHIND THE COUNTER</p><h2>Your shop deserves<br />a <em>little more footfall.</em></h2><p>Show your products to people nearby, share your WhatsApp, and see what gets their attention. Start with a free shop profile.</p><button className="button button-cream" onClick={openMerchant}>Put your shop on the map <ArrowRight size={17} /></button><small>No website needed. Set up when you’re ready.</small></div><div className="cta-side-note"><span>OjaKart for local business</span><ArrowUpRight size={16} /></div></section>

        <section className="how-section page-section"><div className="how-heading"><p className="eyebrow">SIMPLE AS THAT</p><h2>Three little steps.<br /><em>One lovely find.</em></h2><p>We help shoppers and local sellers meet each other in the middle.</p></div><div className="how-steps"><article><span className="how-step-no">01</span><span className="how-step-icon"><Search size={21} /></span><h3>Look around</h3><p>Tell us what you’re looking for and where you are.</p></article><article><span className="how-step-no">02</span><span className="how-step-icon"><LocateFixed size={21} /></span><h3>See nearby shops</h3><p>Browse local products, prices and recently updated listings.</p></article><article><span className="how-step-no">03</span><span className="how-step-icon"><MessageCircle size={21} /></span><h3>Talk to the seller</h3><p>Ask about availability or make a plan to pop by.</p></article></div></section>

        <section className="trust-section page-section"><div className="trust-topline"><p className="eyebrow">A LITTLE TRUST GOES A LONG WAY</p><span><ShieldCheck size={16} />Built around real local shops</span></div><div className="trust-cards"><article><span className="trust-icon trust-icon-peach"><Clock3 size={20} /></span><h3>Freshness you can see</h3><p>Listings show when a seller last confirmed a price or stock status, so you know how current it is.</p></article><article><span className="trust-icon trust-icon-mint"><BadgeCheck size={20} /></span><h3>Verified with care</h3><p>Shops can earn a verified badge after a review by the OjaKart team.</p></article><article><span className="trust-icon trust-icon-blue"><MessageCircle size={20} /></span><h3>Direct, human contact</h3><p>Ask the shop a question directly. No hidden marketplace checkout to figure out.</p></article></div></section>

        <section className="closing-note"><div className="closing-decoration">✳</div><p>Good finds are closer than you think.</p><h2>Meet you at the <em>market.</em></h2><a href="#discover" className="button button-dark">Let’s have a look <ArrowRight size={16} /></a></section>
      </main>

      <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><Brand /><p>Your neighbourhood, well stocked.<br />Made for local discovery in Nigeria.</p><div className="footer-social"><a href="#instagram" aria-label="Instagram">ig</a><a href="#tiktok" aria-label="TikTok">tk</a><a href="#facebook" aria-label="Facebook">f</a></div></div><div className="footer-col"><strong>Explore</strong><a href="#discover">Nearby finds</a><a href="#categories">Categories</a><a href="#how-it-works">How it works</a></div><div className="footer-col"><strong>For business</strong><button onClick={openMerchant}>List your shop</button><a href="#community">Why OjaKart</a><a href="mailto:hello@ojakart.com">Merchant help</a></div><div className="footer-col"><strong>Say hello</strong><a href="mailto:hello@ojakart.com">hello@ojakart.com</a><button onClick={() => setLegalPage('privacy')}>Privacy</button><button onClick={() => setLegalPage('terms')}>Terms</button></div></div><div className="footer-bottom"><span>© 2026 OjaKart. Made for good local finds.</span><span><span className="footer-online-dot" />Here for the neighbourhood</span><a href="#top">Back to top ↑</a></div></footer>

      {selectedProduct && <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSignedIn={() => { setAuthOpen(false); setDashboardOpen(true) }} onLegal={setLegalPage} />}
      {legalPage && <LegalModal page={legalPage} onClose={() => setLegalPage(null)} />}
    </div>
  )
}

function CircleHelpIcon() { return <span className="backend-alert-icon"><Check size={12} /></span> }
