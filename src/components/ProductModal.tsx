import { BadgeCheck, MapPin, MessageCircle, Navigation, Phone, X } from 'lucide-react'
import type { ProductCard } from '../data'
import { formatNaira } from '../data'
import { supabase } from '../lib/supabase'

type Props = { product: ProductCard; onClose: () => void }

export default function ProductModal({ product, onClose }: Props) {
  async function track(type: 'whatsapp' | 'call' | 'directions') {
    if (supabase && !product.demo) {
      await supabase.functions.invoke('track-contact', { body: { shop_id: product.shopId, product_id: product.id, contact_type: type } }).catch(() => undefined)
    }
  }

  const whatsapp = `https://wa.me/${product.whatsapp}?text=${encodeURIComponent(`Hi ${product.shopName}, I found ${product.name} on OjaKart. Is it available?`)}`
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(product.address || `${product.shopName}, ${product.area}, Lagos, Nigeria`)}`

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="product-modal" role="dialog" aria-modal="true" aria-label={`${product.name} details`} onMouseDown={(e) => e.stopPropagation()}>
        <button className="icon-button modal-close" aria-label="Close" onClick={onClose}><X size={19} /></button>
        <div className="product-modal-image"><img src={product.imageUrl} alt={product.name} /></div>
        <div className="product-modal-copy">
          <div className="product-tags"><span className="tag tag-category">{product.category}</span>{product.verified && <span className="tag tag-verified"><BadgeCheck size={13} />Verified shop</span>}</div>
          <h2>{product.name}</h2>
          <p className="modal-price">{product.priceType === 'quote' || product.price == null ? 'Ask for today’s price' : formatNaira(product.price)}</p>
          <p className="product-description">{product.description || 'Contact this local shop to ask about this product and current availability.'}</p>
          <div className="shop-summary"><span className="shop-avatar"><span>{product.shopName.slice(0, 1)}</span></span><div><strong>{product.shopName}</strong><small><MapPin size={13} />{product.area}{product.distanceKm !== null ? ` · ${product.distanceKm.toFixed(1)} km away` : ''}</small></div></div>
          <div className="contact-actions">
            <a className="button button-whatsapp" href={whatsapp} target="_blank" rel="noreferrer" onClick={() => void track('whatsapp')}><MessageCircle size={17} />Chat on WhatsApp</a>
            {product.phone && <a className="button button-outline" href={`tel:${product.phone}`} onClick={() => void track('call')}><Phone size={16} />Call shop</a>}
            <a className="button button-outline" href={directions} target="_blank" rel="noreferrer" onClick={() => void track('directions')}><Navigation size={16} />Get directions</a>
          </div>
          <p className="listing-note">Prices and availability can change. Please confirm with the shop before travelling.</p>
        </div>
      </section>
    </div>
  )
}
