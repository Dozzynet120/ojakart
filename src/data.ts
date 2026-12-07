export type Category = 'Groceries' | 'Fashion' | 'Home & living' | 'Electronics' | 'Beauty' | 'Food & drink'

export type ProductCard = {
  id: string
  shopId: string
  name: string
  category: Category
  price: number | null
  priceType: 'fixed' | 'quote'
  imageUrl: string
  shopName: string
  address?: string
  area: string
  distanceKm: number | null
  confirmed: string
  whatsapp: string
  phone?: string | null
  verified: boolean
  demo?: boolean
  description?: string
}

export const categories: { name: Category; icon: string; count: string }[] = [
  { name: 'Groceries', icon: '🥑', count: 'Fresh picks nearby' },
  { name: 'Fashion', icon: '✳', count: 'Made to be found' },
  { name: 'Home & living', icon: '⌂', count: 'Make it feel like home' },
  { name: 'Electronics', icon: '⌁', count: 'Useful tech, close by' },
  { name: 'Beauty', icon: '✿', count: 'Little things, big glow' },
  { name: 'Food & drink', icon: '◒', count: 'A good meal is near' },
]

export const demoProducts: ProductCard[] = [
  { id: 'p1', shopId: 's1', name: 'Fresh market basket', category: 'Groceries', price: 8500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1734255026082-82fdc81991f0?auto=format&fit=crop&w=900&q=85', shopName: 'The Green Basket', area: 'Yaba', address: 'Yaba, Lagos', distanceKm: 0.8, confirmed: 'Today, 9:12 am', whatsapp: '2348012345678', verified: false, demo: true, description: 'A colourful mix of seasonal produce sourced from local growers.' },
  { id: 'p2', shopId: 's2', name: 'Handwoven everyday tote', category: 'Fashion', price: 14500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85', shopName: 'Moyo Studio', area: 'Surulere', address: 'Surulere, Lagos', distanceKm: 2.1, confirmed: 'Today, 8:40 am', whatsapp: '2348023456789', verified: false, demo: true, description: 'A sturdy, handwoven carry-all for everyday errands.' },
  { id: 'p3', shopId: 's3', name: 'Soft cotton bedding set', category: 'Home & living', price: 28500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=900&q=85', shopName: 'House of Nook', area: 'Ikeja', address: 'Ikeja, Lagos', distanceKm: 3.4, confirmed: 'Today, 10:05 am', whatsapp: '2348034567890', verified: false, demo: true, description: 'Soft, breathable cotton bedding in calming neutral tones.' },
  { id: 'p4', shopId: 's4', name: 'Wireless headphones', category: 'Electronics', price: 42000, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=85', shopName: 'Plug Point', area: 'Ojuelegba', distanceKm: 1.3, confirmed: 'Today, 9:48 am', whatsapp: '2348045678901', verified: false, demo: true, description: 'Comfort-fit wireless headphones with a clear, balanced sound.' },
  { id: 'p5', shopId: 's5', name: 'Everyday glow skincare set', category: 'Beauty', price: 19500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1741136253270-0f39741b9eb3?auto=format&fit=crop&w=900&q=85', shopName: 'Dew & Co.', area: 'Yaba', distanceKm: 1.7, confirmed: 'Yesterday, 4:30 pm', whatsapp: '2348056789012', verified: false, demo: true, description: 'A gentle daily routine for hydrated, happy skin.' },
  { id: 'p6', shopId: 's6', name: 'Small-batch chin chin', category: 'Food & drink', price: 3500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1621939514649-280e2aa2f6e0?auto=format&fit=crop&w=900&q=85', shopName: 'Aunty Titi’s Kitchen', area: 'Alagomeji', distanceKm: 0.5, confirmed: 'Today, 8:15 am', whatsapp: '2348067890123', verified: false, demo: true, description: 'Crunchy, golden, freshly made in small batches.' },
  { id: 'p7', shopId: 's7', name: 'Leather crossbody bag', category: 'Fashion', price: 32000, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=85', shopName: 'Moyo Studio', area: 'Surulere', distanceKm: 2.1, confirmed: 'Today, 8:40 am', whatsapp: '2348023456789', verified: false, demo: true, description: 'A minimal, locally finished leather bag with room for the essentials.' },
  { id: 'p8', shopId: 's8', name: 'Freshly baked sourdough loaf', category: 'Food & drink', price: 6500, priceType: 'fixed', imageUrl: 'https://images.unsplash.com/photo-1780644804493-6ac6238e7ecf?auto=format&fit=crop&w=900&q=85', shopName: 'Sunday Crumb', area: 'Yaba', distanceKm: 1.1, confirmed: 'Today, 7:25 am', whatsapp: '2348078901234', verified: false, demo: true, description: 'Slow-fermented loaf with a crisp crust and tender centre.' },
]

export const formatNaira = (value: number) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency: 'NGN', maximumFractionDigits: 0,
}).format(value)
