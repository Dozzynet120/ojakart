export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; display_name: string; created_at: string; updated_at: string }
        Insert: { id: string; display_name: string; created_at?: string; updated_at?: string }
        Update: { display_name?: string; updated_at?: string }
        Relationships: []
      }
      shops: {
        Row: {
          id: string; owner_id: string; name: string; slug: string; description: string
          category: string; address: string; area: string; city: string; state: string; latitude: number | null; longitude: number | null
          whatsapp: string; phone: string | null; cover_url: string | null; is_published: boolean
          review_status: 'pending' | 'approved' | 'rejected'; verified_at: string | null
          created_at: string; updated_at: string
        }
        Insert: {
          id?: string; owner_id: string; name: string; slug: string; description?: string
          category: string; address?: string; area: string; city?: string; state?: string; latitude?: number | null; longitude?: number | null
          whatsapp: string; phone?: string | null; cover_url?: string | null; is_published?: boolean
        }
        Update: {
          name?: string; slug?: string; description?: string; category?: string; address?: string
          area?: string; city?: string; state?: string; latitude?: number | null; longitude?: number | null; whatsapp?: string; phone?: string | null
          cover_url?: string | null; is_published?: boolean; updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          id: string; shop_id: string; name: string; description: string; category: string
          price: number | null; price_type: 'fixed' | 'quote'; image_url: string | null
          in_stock: boolean; is_active: boolean; stock_confirmed_at: string
          created_at: string; updated_at: string
        }
        Insert: {
          id?: string; shop_id: string; name: string; description?: string; category: string
          price?: number | null; price_type?: 'fixed' | 'quote'; image_url?: string | null
          in_stock?: boolean; is_active?: boolean
        }
        Update: {
          name?: string; description?: string; category?: string; price?: number | null
          price_type?: 'fixed' | 'quote'; image_url?: string | null; in_stock?: boolean
          is_active?: boolean; updated_at?: string
        }
        Relationships: []
      }
      contact_events: {
        Row: {
          id: string; shop_id: string; product_id: string | null; contact_type: 'whatsapp' | 'call' | 'directions'
          visitor_hash: string | null; created_at: string
        }
        Insert: { shop_id: string; product_id?: string | null; contact_type: 'whatsapp' | 'call' | 'directions' }
        Update: never
        Relationships: []
      }
      subscription_plans: {
        Row: { code: string; name: string; description: string; price_ngn: number | null; product_limit: number | null; features: Json; is_available: boolean }
        Insert: never
        Update: never
        Relationships: []
      }
      shop_subscriptions: {
        Row: { id: string; shop_id: string; plan_code: string; status: string; starts_at: string; ends_at: string | null; paystack_subscription_code: string | null; last_payment_reference: string | null; cancel_at_period_end: boolean; created_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      find_nearby_products: { Args: { p_lat: number; p_lng: number; p_radius_meters?: number }; Returns: { id: string; shop_id: string; name: string; description: string; category: string; price: number | null; price_type: string; image_url: string | null; in_stock: boolean; is_active: boolean; stock_confirmed_at: string; shop_name: string; shop_area: string; shop_address: string; shop_whatsapp: string; shop_phone: string | null; shop_verified: boolean; distance_meters: number }[] }
      apply_verified_shop_payment: { Args: { p_shop_id: string; p_plan_code: string; p_reference: string; p_paystack_subscription_code?: string | null }; Returns: boolean }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
