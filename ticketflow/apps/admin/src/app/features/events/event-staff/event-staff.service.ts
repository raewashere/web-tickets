import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '@ticketflow/data-access';
import type { EventStaffMember, StaffInvitationWithRelations } from '@ticketflow/models';

@Injectable({ providedIn: 'root' })
export class EventStaffService {
  private readonly supabase = inject(SupabaseService).client;

  /**
   * Fetch all staff members assigned to an event with their profiles.
   */
  async getEventStaff(eventId: string): Promise<EventStaffMember[]> {
    const { data, error } = await this.supabase
      .from('event_staff')
      .select('*, profiles:profiles!event_staff_user_id_fkey(id, display_name, avatar_url)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(`Error fetching staff for event ${eventId}:`, error);
      throw error;
    }

    return (data || []) as EventStaffMember[];
  }

  /**
   * Fetch pending email invitations for an event.
   */
  async getEventInvitations(eventId: string): Promise<StaffInvitationWithRelations[]> {
    const { data, error } = await this.supabase
      .from('staff_invitations')
      .select('*, events(id, name, event_date, flyer_url)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(`Error fetching invitations for event ${eventId}:`, error);
      throw error;
    }

    return (data || []) as StaffInvitationWithRelations[];
  }

  /**
   * Create or re-send an invitation to a staff member by email.
   */
  async inviteStaff(
    eventId: string,
    email: string,
    invitedBy?: string
  ): Promise<StaffInvitationWithRelations> {
    const cleanEmail = email.trim().toLowerCase();

    const { data: sessionData } = await this.supabase.auth.getSession();
    if (!sessionData?.session) {
      throw new Error('Tu sesión ha expirado. Recarga la página o inicia sesión nuevamente.');
    }

    // Insert or update the invitation
    const { data, error } = await this.supabase
      .from('staff_invitations')
      .upsert(
        {
          event_id: eventId,
          email: cleanEmail,
          invited_by: invitedBy || null,
          status: 'pending',
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        },
        { onConflict: 'event_id,email' }
      )
      .select('*, events(id, name, event_date, flyer_url)')
      .single();

    if (error) {
      console.error('Error creating staff invitation:', error);
      throw error;
    }

    // Trigger email edge function
    try {
      const { data: edgeRes, error: edgeErr } = await this.supabase.functions.invoke('send-staff-invite', {
        body: {
          eventId,
          email: cleanEmail,
          token: data.token,
          invitedBy,
        },
      });
      if (edgeErr) {
        console.warn('send-staff-invite invocation warning:', edgeErr);
      } else {
        console.log('send-staff-invite response:', edgeRes);
      }
    } catch (edgeErr) {
      console.warn('Edge function send-staff-invite invocation:', edgeErr);
    }

    return data as StaffInvitationWithRelations;
  }

  /**
   * Revoke staff member access from an event.
   */
  async revokeStaff(staffId: string): Promise<void> {
    const { error } = await this.supabase
      .from('event_staff')
      .update({ status: 'revoked' })
      .eq('id', staffId);

    if (error) {
      console.error(`Error revoking staff ${staffId}:`, error);
      throw error;
    }
  }

  /**
   * Remove or cancel an invitation.
   */
  async revokeInvitation(invitationId: string): Promise<void> {
    const { error } = await this.supabase
      .from('staff_invitations')
      .delete()
      .eq('id', invitationId);

    if (error) {
      console.error(`Error revoking invitation ${invitationId}:`, error);
      throw error;
    }
  }

  /**
   * Look up invitation by secure token via SECURITY DEFINER RPC (public for accept-invite page).
   */
  async getInvitationByToken(token: string): Promise<StaffInvitationWithRelations | null> {
    const { data, error } = await this.supabase.rpc('get_staff_invitation_by_token', {
      p_token: token,
    });

    if (error) {
      console.error('Error fetching invitation by token:', error);
      throw error;
    }

    if (!data) return null;
    const row = Array.isArray(data) ? (data[0] ?? null) : data;
    if (!row || typeof row !== 'object' || (row as { found?: boolean }).found === false) {
      return null;
    }
    return row as StaffInvitationWithRelations;
  }

  /**
   * Accept an invitation with the logged-in user account exclusively via SECURITY DEFINER RPC.
   */
  async acceptInvitation(
    token: string,
    _userId?: string
  ): Promise<{ success: boolean; eventId?: string; error?: string }> {
    const { data: rpcRes, error: rpcErr } = await this.supabase.rpc('accept_staff_invitation', {
      p_token: token,
    });

    if (rpcErr) {
      console.error('Error accepting staff invitation:', rpcErr);
      return {
        success: false,
        error: rpcErr.message || 'No fue posible aceptar la invitación.',
      };
    }

    if (!rpcRes) {
      return {
        success: false,
        error: 'No se recibió respuesta al aceptar la invitación.',
      };
    }

    return rpcRes as { success: boolean; eventId?: string; error?: string };
  }
}
