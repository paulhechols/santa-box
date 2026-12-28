import type { GuestExclusions, ReviewRoster } from './draw-exclusions'
import type { ExchangeDetails, ExchangeSettings } from './exchange-details'

export type DeliveryState = 'queued' | 'sending' | 'accepted' | 'failed' | 'unknown'

export type Exchange = {
  id: string
  name: string
  invite: string
  participants: number
  drawn_at: string | null
  delivery: Partial<Record<DeliveryState, number>>
}

export type OrganizerCard = Exchange & {
  details?: ExchangeDetails
  pending_invites?: number
  eligible_reminders?: number
  exclusions_to_review?: number
}

type ExchangeDetailArgs = {
  exchange_name: string; budget: number | null; day: string | null; local_time: string | null;
  zone: string | null; venue: string | null; message: string | null
}

export type Database = {
  public: {
    Tables: Record<never, never>
    Views: Record<never, never>
    Functions: {
      santa_create: { Args: { owner: string; exchange_name: string }; Returns: undefined }
      santa_create_with_id: { Args: { owner: string; exchange_name: string }; Returns: string }
      santa_create_configured_exchange: {
        Args: ExchangeDetailArgs & { owner: string; digest: boolean; reminder: string | null }; Returns: string
      }
      santa_organizer_cards: { Args: { owner: string; only_email: string | null; selected_exchange?: string }; Returns: OrganizerCard[] }
      santa_dashboard: { Args: { owner: string }; Returns: Exchange[] }
      santa_invite: { Args: { invite_token: string }; Returns: { name: string; is_open: boolean }[] }
      santa_join_email: { Args: { invite_token: string; guest_name: string; guest_wishlist: string; email: string | null }; Returns: string | null }
      santa_exchange_details: { Args: { invite_token?: string; guest_token?: string }; Returns: ExchangeDetails | null }
      santa_exchange_settings: { Args: { owner: string; exchange: string }; Returns: ExchangeSettings | null }
      santa_save_details: { Args: { owner: string; exchange: string; exchange_name: string; budget: number | null; day: string | null; local_time: string | null; zone: string | null; venue: string | null; message: string | null }; Returns: boolean }
      santa_save_email_preferences: { Args: { owner: string; exchange: string; digest: boolean; reminder: string | null }; Returns: boolean }
      santa_own_wishlist: { Args: { guest_token: string }; Returns: { exchange_name: string; wishlist: string }[] }
      santa_edit_wishlist: { Args: { guest_token: string; new_wishlist: string }; Returns: boolean }
      santa_claim_wishlist_email: { Args: { only_email: string | null }; Returns: { id: string; email: string; private_token: string }[] }
      santa_recheck_wishlist_email: { Args: { job: string }; Returns: boolean }
      santa_finish_wishlist_email: { Args: { job: string; result: DeliveryState | 'cancelled' }; Returns: undefined }
      santa_wishlist: { Args: { guest_token: string }; Returns: { exchange_name: string; recipient_name: string | null; wishlist: string | null }[] }
      santa_request_guest_recovery: { Args: { email: string }; Returns: { recovery_token: string; exchange_name: string }[] }
      santa_redeem_guest_recovery: { Args: { recovery_token: string }; Returns: string | null }
      santa_draw: { Args: { owner: string; exchange: string }; Returns: 'ok' | 'drawn' | 'missing' | 'too_few' | 'unresolved' | 'impossible' }
      santa_join_with_exclusions: { Args: { invite_token: string; guest_name: string; guest_wishlist: string; email: string; partner: string | null; others: string[] }; Returns: string | null }
      santa_guest_exclusions: { Args: { guest_token: string }; Returns: GuestExclusions | null }
      santa_save_guest_exclusions: { Args: { guest_token: string; partner: string | null; others: string[] }; Returns: boolean }
      santa_review_exclusions: { Args: { owner: string; exchange: string }; Returns: ReviewRoster | null }
      santa_resolve_exclusion: { Args: { owner: string; exchange: string; request: string; target: string | null; skip: boolean }; Returns: boolean }
      santa_add_organizer_exclusion: { Args: { owner: string; exchange: string; giver: string; target: string; both_ways: boolean }; Returns: boolean }
      santa_accept_invitation: { Args: { owner: string; reservation: string }; Returns: boolean }
      santa_queue_reminders: { Args: { owner: string; exchange: string; only_email: string | null }; Returns: number }
      santa_queue_due_updates: { Args: { only_email: string | null }; Returns: undefined }
      santa_claim_update: { Args: { exchange: string | null; only_email: string | null }; Returns: {
        id: string; kind: 'digest' | 'reminder'; email: string; exchange_name: string; invite: string;
        details: ExchangeDetails; joined: string[]; pending: string[];
      }[] }
      santa_finish_update: { Args: { job: string; result: string }; Returns: undefined }
      santa_recheck_update: { Args: { job: string }; Returns: boolean }
      santa_request_assignment_resend: { Args: { owner: string; exchange: string; only_email: string | null }; Returns: number }
      santa_claim_assignment_email: { Args: { exchange: string | null; only_email: string | null }; Returns: {
        giver_id: string; email: string; private_token: string; send_version: number; exchange_name: string; details: ExchangeDetails
      }[] }
      santa_finish_assignment_email: { Args: { giver: string; version: number; result: DeliveryState; message_id: string | null }; Returns: undefined }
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
