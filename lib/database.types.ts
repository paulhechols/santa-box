export type DeliveryState = 'queued' | 'sending' | 'accepted' | 'delivered' | 'failed' | 'unknown' | 'test'

export type Exchange = {
  id: string
  name: string
  invite: string
  participants: number
  drawn_at: string | null
  delivery: Partial<Record<DeliveryState, number>>
}

export type Database = {
  public: {
    Tables: Record<never, never>
    Views: Record<never, never>
    Functions: {
      santa_create: { Args: { owner: string; exchange_name: string }; Returns: undefined }
      santa_dashboard: { Args: { owner: string }; Returns: Exchange[] }
      santa_invite: { Args: { invite_token: string }; Returns: { name: string; is_open: boolean }[] }
      santa_join: { Args: { invite_token: string; guest_name: string; guest_wishlist: string; phone: string | null }; Returns: string | null }
      santa_wishlist: { Args: { guest_token: string }; Returns: { exchange_name: string; recipient_name: string | null; wishlist: string | null }[] }
      santa_draw: { Args: { owner: string; exchange: string }; Returns: 'ok' | 'drawn' | 'missing' | 'too_few' }
      santa_claim: {
        Args: { sender: string; exchange: string | null; only_phone: string | null; test_only: boolean }
        Returns: { giver_id: string; phone: string; private_token: string }[]
      }
      santa_finish: { Args: { giver: string; result: DeliveryState; message_id: string | null }; Returns: undefined }
      santa_dialpad_receipt: { Args: { message_id: string; result: 'delivered' | 'failed'; event_time: number }; Returns: undefined }
      santa_poll_telnyx: { Args: Record<never, never>; Returns: { provider_id: string }[] }
      santa_telnyx_status: { Args: { message_id: string; result: DeliveryState }; Returns: undefined }
    }
  }
}
