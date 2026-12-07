import { Injectable, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { User, Session, AuthError } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import type { RoleType } from '@ticketflow/models';

export interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  roles: RoleType[];
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  /** Internal mutable signal */
  private readonly _state = signal<AuthState>({
    user: null,
    session: null,
    loading: true,
    roles: [],
  });

  // ─── Public read-only signals ──────────────────────────────────────────────
  readonly state = this._state.asReadonly();
  readonly user = computed(() => this._state().user);
  readonly session = computed(() => this._state().session);
  readonly isLoading = computed(() => this._state().loading);
  readonly isAuthenticated = computed(() => this._state().user !== null);
  readonly roles = computed(() => this._state().roles);
  readonly isArtist = computed(() => this._state().roles.includes('artist'));
  readonly isAdmin = computed(() => this._state().roles.includes('admin'));
  readonly isDoorman = computed(() => this._state().roles.includes('doorman'));
  readonly isDoormanOnly = computed(
    () =>
      this._state().roles.includes('doorman') &&
      !this._state().roles.includes('admin') &&
      !this._state().roles.includes('artist')
  );
  readonly avatarUrl = computed<string | null>(() => {
    const u = this._state().user;
    if (!u) return null;
    return (
      (u.user_metadata?.['avatar_url'] as string | undefined) ??
      (u.user_metadata?.['picture'] as string | undefined) ??
      null
    );
  });

  /** Whether Supabase redirected back from a password recovery link */
  private readonly _passwordRecovery = signal(false);
  readonly isPasswordRecovery = this._passwordRecovery.asReadonly();

  constructor() {
    if (
      typeof window !== 'undefined' &&
      (window.location.hash.includes('type=recovery') ||
        window.location.search.includes('type=recovery'))
    ) {
      this._passwordRecovery.set(true);
    }
    this.init();
  }

  // ─── Initialisation ────────────────────────────────────────────────────────

  private async init(): Promise<void> {
    // Rehydrate from an existing session (e.g. after page reload)
    const {
      data: { session },
    } = await this.supabase.client.auth.getSession();

    if (session) {
      const roles = await this.fetchRoles(session.user.id);
      this._state.set({ user: session.user, session, loading: false, roles });
    } else {
      this._state.set({ user: null, session: null, loading: false, roles: [] });
    }

    // React to future auth changes (login, logout, token refresh, password recovery)
    this.supabase.client.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        this._passwordRecovery.set(true);
      } else if (event === 'SIGNED_OUT') {
        this._passwordRecovery.set(false);
      }

      if (session) {
        const roles = await this.fetchRoles(session.user.id);
        this._state.set({ user: session.user, session, loading: false, roles });
      } else {
        this._state.set({
          user: null,
          session: null,
          loading: false,
          roles: [],
        });
      }
    });
  }

  private async fetchRoles(userId: string): Promise<RoleType[]> {
    const { data } = await this.supabase.client
      .from('user_roles')
      .select('role')
      .eq('user_id', userId);
    return (data ?? []).map((r: { role: RoleType }) => r.role);
  }

  /** Re-fetch current user's roles from DB and sync signal state */
  async refreshRoles(): Promise<RoleType[]> {
    const current = this._state();
    if (!current.user) return [];
    const roles = await this.fetchRoles(current.user.id);
    this._state.set({ ...current, roles });
    return roles;
  }

  /** Wait until initial auth check finishes */
  async waitForAuthReady(): Promise<AuthState> {
    if (!this._state().loading) {
      return this._state();
    }
    return new Promise((resolve) => {
      const check = () => {
        if (!this._state().loading) {
          resolve(this._state());
        } else {
          setTimeout(check, 30);
        }
      };
      check();
    });
  }

  /** Get the artist ID associated with the current user if one exists */
  async getCurrentArtistId(): Promise<string | null> {
    const user = this.user();
    if (!user) return null;
    const { data } = await this.supabase.client
      .from('artists')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();
    return data?.id ?? null;
  }

  // ─── Auth actions ──────────────────────────────────────────────────────────

  /** Register a new user and assign them a role after confirmation. */
  async register(
    email: string,
    password: string,
    displayName: string,
    role: RoleType = 'customer'
  ): Promise<{ error: AuthError | null }> {
    const { error } = await this.supabase.client.auth.signUp({
      email,
      password,
      options: { data: { full_name: displayName, display_name: displayName, role } },
    });
    return { error };
  }

  /** Sign in with email + password and immediately hydrate roles before returning. */
  async login(
    email: string,
    password: string
  ): Promise<{ error: AuthError | null }> {
    const { data, error } =
      await this.supabase.client.auth.signInWithPassword({
        email,
        password,
      });
    if (!error && data.session) {
      const roles = await this.fetchRoles(data.session.user.id);
      this._state.set({
        user: data.session.user,
        session: data.session,
        loading: false,
        roles,
      });
    }
    return { error };
  }

  private isSafeRelativePath(path: string | null | undefined): path is string {
    if (!path) return false;
    const trimmed = path.trim();
    return /^\/(?!\/)/.test(trimmed) && !trimmed.includes('\\');
  }

  private clearOfflineEventCaches(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.startsWith('bc_offline_event_')) {
          keysToRemove.push(key);
        } else if (key.startsWith('bc_offline_queue_')) {
          try {
            const parsed = JSON.parse(localStorage.getItem(key) || '[]');
            if (!Array.isArray(parsed) || parsed.length === 0) {
              keysToRemove.push(key);
            }
          } catch {
            keysToRemove.push(key);
          }
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  /** Sign in or register with Google OAuth. */
  async signInWithGoogle(
    role: RoleType = 'customer',
    returnUrl?: string
  ): Promise<{ error: AuthError | null }> {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const safePath = this.isSafeRelativePath(returnUrl) ? returnUrl.trim() : '/';
    const redirectTo = `${origin}${safePath}`;

    const { error } = await this.supabase.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    });
    return { error };
  }

  /** Sign out, clear offline event caches (preserving unsynced queues), and redirect to login page. */
  async logout(): Promise<void> {
    this.clearOfflineEventCaches();
    await this.supabase.client.auth.signOut();
    await this.router.navigate(['/login']);
  }

  /** Send a password recovery email via Supabase Auth. */
  async resetPassword(email: string): Promise<{ error: AuthError | null }> {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await this.supabase.client.auth.resetPasswordForEmail(
      email.trim(),
      origin ? { redirectTo: `${origin}/login` } : undefined
    );
    return { error };
  }

  /** Update password for the currently authenticated recovery session. */
  async updatePassword(newPassword: string): Promise<{ error: AuthError | null }> {
    const { error } = await this.supabase.client.auth.updateUser({
      password: newPassword,
    });
    if (!error) {
      this._passwordRecovery.set(false);
    }
    return { error };
  }

  /** Exit password recovery UI state. */
  clearPasswordRecovery(): void {
    this._passwordRecovery.set(false);
  }

  /** Insert a role for a user (called after registration). */
  async assignRole(
    userId: string,
    role: RoleType
  ): Promise<{ error: unknown }> {
    const { error } = await this.supabase.client
      .from('user_roles')
      .insert({ user_id: userId, role });
    if (!error && this._state().user?.id === userId) {
      await this.refreshRoles();
    }
    return { error };
  }
}

