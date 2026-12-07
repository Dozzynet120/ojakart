import { X } from 'lucide-react'

export type LegalPage = 'privacy' | 'terms'

export default function LegalModal({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const privacy = page === 'privacy'
  return (
    <div className="modal-backdrop legal-backdrop" onMouseDown={onClose}>
      <section className="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-title" onMouseDown={(event) => event.stopPropagation()}>
        <button className="icon-button modal-close" aria-label="Close" onClick={onClose}><X size={19} /></button>
        <p className="eyebrow">OJAKART · MVP DRAFT</p>
        <h2 id="legal-title">{privacy ? 'Privacy, in plain language' : 'Using OjaKart'}</h2>
        <p className="legal-intro">{privacy ? 'We aim to collect only what this local discovery service needs.' : 'OjaKart helps shoppers discover local businesses and contact sellers directly.'}</p>
        {privacy ? <div className="legal-copy">
          <h3>Information we use</h3><p>Public browsing does not require an account. If you register as a merchant, Supabase Auth stores your email address and account credentials. Shop and product details you submit are used to publish your business after review.</p>
          <h3>Search and saved items</h3><p>Your selected neighbourhood is used to filter local listings. Saved items are kept in this browser. The current site does not ask for precise device location.</p>
          <h3>Contact activity</h3><p>When a shopper opens WhatsApp, calls, or requests directions from a live listing, OjaKart may record the shop, listing and contact type for merchant analytics. The MVP hashes the network address for basic rate limiting; it does not store shopper message contents or bank details.</p>
          <h3>Questions</h3><p>For privacy questions, contact <a href="mailto:hello@ojakart.com">hello@ojakart.com</a>. This draft should be reviewed and updated with the final company details and data-retention process before public launch.</p>
        </div> : <div className="legal-copy">
          <h3>For shoppers</h3><p>Listing prices and availability can change. Contact the seller to confirm details before travelling or purchasing. OjaKart does not take payments or guarantee a seller’s products or services in this MVP.</p>
          <h3>For merchants</h3><p>Provide accurate business, product, price and availability information, and update it when it changes. Shops and listings may be reviewed, hidden or removed if information is misleading or violates applicable law.</p>
          <h3>Discovery and promotions</h3><p>Paid promotions, if enabled later, will be identified as sponsored. A subscription cannot guarantee placement in Google Search or Google Maps.</p>
          <h3>Contact</h3><p>Questions about these terms can be sent to <a href="mailto:hello@ojakart.com">hello@ojakart.com</a>. These MVP terms need local legal review and final business details before launch.</p>
        </div>}
        <button className="button button-dark legal-done" onClick={onClose}>Got it</button>
      </section>
    </div>
  )
}
