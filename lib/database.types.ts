export type DeliveryState = 'queued' | 'sending' | 'accepted' | 'failed' | 'unknown'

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
      santa_join_email: { Args: { invite_token: string; guest_name: string; guest_wishlist: string; email: string | null }; Returns: string | null }
      santa_own_wishlist: { Args: { guest_token: string }; Returns: { exchange_name: string; wishlist: string }[] }
      santa_edit_wishlist: { Args: { guest_token: string; new_wishlist: string }; Returns: boolean }
      santa_wishlist: { Args: { guest_token: string }; Returns: { exchange_name: string; recipient_name: string | null; wishlist: string | null }[] }
      santa_draw: { Args: { owner: string; exchange: string }; Returns: 'ok' | 'drawn' | 'missing' | 'too_few' }
      santa_claim_email: {
        Args: { exchange: string | null; only_email: string | null }
        Returns: { giver_id: string; email: string; private_token: string }[]
      }
      santa_reserve_invite_email: {
        Args: { owner: string; exchange: string; recipient: string }
        Returns: { status: 'ok' | 'closed' | 'duplicate' | 'limited'; reservation: string | null; invite_token: string | null }[]
      }
      santa_release_invite_email: { Args: { owner: string; reservation: string }; Returns: undefined }
      santa_rename_exchange: { Args: { owner: string; exchange: string; exchange_name: string }; Returns: boolean }
      santa_delete_exchange: { Args: { owner: string; exchange: string }; Returns: boolean }
      santa_finish_email: { Args: { giver: string; result: DeliveryState; message_id: string | null }; Returns: undefined }
    }
  }
}
