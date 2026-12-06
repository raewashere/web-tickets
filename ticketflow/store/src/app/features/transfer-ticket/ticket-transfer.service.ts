import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';

export type TicketTransferStatus = 'pending' | 'accepted' | 'cancelled' | 'expired';

export interface TicketTransferRecord {
  id: string;
  order_id: string;
  from_user_id: string;
  recipient_email: string;
  recipient_name: string | null;
  token: string;
  status: TicketTransferStatus;
  expires_at: string;
  accepted_by: string | null;
  accepted_at: string | null;
  created_at: string;
}

export interface CreateTransferResult {
  success: boolean;
  transfer?: TicketTransferRecord;
  error?: string;
}

export interface CancelTransferResult {
  success: boolean;
  transfer_id?: string;
  status?: string;
  error?: string;
}

export interface AcceptTransferResult {
  success: boolean;
  order_id?: string;
  transfer_id?: string;
  status?: string;
  error?: string;
}

export interface TransferPreviewItem {
  id: string;
  quantity: number;
  unit_price: number;
  ticket_type_name: string;
}

export interface TransferPreviewData {
  id: string;
  order_id: string;
  from_user_id: string;
  sender_name: string;
  recipient_email: string;
  recipient_name: string | null;
  token: string;
  status: TicketTransferStatus;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  is_expired: boolean;
  can_accept: boolean;
  order: {
    id: string;
    order_number: string;
    status: string;
    total: number;
    checked_in_at: string | null;
    event: {
      id: string;
      name: string;
      event_date: string | null;
      flyer_url: string | null;
      venue_name: string;
      artist_name: string;
    };
    items: TransferPreviewItem[];
  };
}

export interface TransferPreviewResult {
  found: boolean;
  transfer?: TransferPreviewData;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class TicketTransferService {
  private readonly supabase = inject(SupabaseService).client;

  /**
   * Create a 48-hour secure transfer token for an eligible confirmed order.
   */
  async createTransfer(
    orderId: string,
    recipientEmail: string,
    recipientName?: string | null
  ): Promise<CreateTransferResult> {
    const { data, error } = await this.supabase.rpc('create_ticket_transfer', {
      p_order_id: orderId,
      p_recipient_email: recipientEmail.trim(),
      p_recipient_name: recipientName?.trim() || null,
    });

    if (error) {
      console.error('Error calling create_ticket_transfer:', error);
      return { success: false, error: error.message };
    }

    return (data || {
      success: false,
      error: 'No se recibió respuesta del servidor.',
    }) as CreateTransferResult;
  }

  /**
   * Cancel a pending transfer created by the current authenticated user.
   */
  async cancelTransfer(transferId: string): Promise<CancelTransferResult> {
    const { data, error } = await this.supabase.rpc('cancel_ticket_transfer', {
      p_transfer_id: transferId,
    });

    if (error) {
      console.error('Error calling cancel_ticket_transfer:', error);
      return { success: false, error: error.message };
    }

    return (data || {
      success: false,
      error: 'No se pudo cancelar la transferencia.',
    }) as CancelTransferResult;
  }

  /**
   * List active (non-expired) pending transfers initiated by the current user.
   */
  async getMyPendingTransfers(): Promise<TicketTransferRecord[]> {
    const { data, error } = await this.supabase
      .from('ticket_transfers')
      .select('*')
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching pending ticket transfers:', error);
      return [];
    }

    return (data || []) as TicketTransferRecord[];
  }

  /**
   * Fetch safe public preview of a transfer by its cryptographic token.
   */
  async getTransferByToken(token: string): Promise<TransferPreviewResult> {
    const { data, error } = await this.supabase.rpc(
      'get_ticket_transfer_by_token',
      {
        p_token: token.trim(),
      }
    );

    if (error) {
      console.error('Error calling get_ticket_transfer_by_token:', error);
      return {
        found: false,
        error: 'No fue posible consultar esta transferencia.',
      };
    }

    return (data || {
      found: false,
      error: 'Enlace de transferencia no encontrado.',
    }) as TransferPreviewResult;
  }

  /**
   * Accept a pending ticket transfer for the currently authenticated user.
   * Reassigns ownership and rotates the order's public access token.
   */
  async acceptTransfer(
    token: string,
    recipientName?: string | null
  ): Promise<AcceptTransferResult> {
    const payload: { p_token: string; p_name?: string | null } = {
      p_token: token.trim(),
    };
    if (recipientName !== undefined) {
      payload.p_name = recipientName?.trim() || null;
    }

    const { data, error } = await this.supabase.rpc(
      'accept_ticket_transfer',
      payload
    );

    if (error) {
      console.error('Error calling accept_ticket_transfer:', error);
      return { success: false, error: error.message };
    }

    return (data || {
      success: false,
      error: 'No fue posible aceptar la transferencia.',
    }) as AcceptTransferResult;
  }
}
