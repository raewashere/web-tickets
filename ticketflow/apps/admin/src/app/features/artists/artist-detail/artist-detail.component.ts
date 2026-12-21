import {
  Component,
  OnInit,
  inject,
  signal,
  ElementRef,
  viewChild
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ArtistsService, UpsertArtistDto } from '../artists.service';
import { AuthService } from '@ticketflow/data-access';
import type { ArtistType, ArtistWithType } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

@Component({
  selector: 'app-artist-detail',
  standalone: true,
  imports: [FormsModule, RouterModule, SpinnerComponent],
  template: `
    <div class="flex flex-col gap-gutter-xl">
    
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 class="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Perfil del Artista
          </h1>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Esta información se muestra públicamente en tus eventos de boletocoqueto.com.
          </p>
        </div>
    
        <button
          id="save-profile-btn"
          type="button"
          [disabled]="isSaving() || isLoading()"
          (click)="saveProfile()"
          class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg font-bold hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-opacity disabled:opacity-60 self-start sm:self-auto"
          >
          @if (isSaving()) {
            <tf-spinner size="sm" />
          }
          <span id="save-profile-label">
            {{ saveSuccessLabel() ? '¡Perfil guardado!' : (isSaving() ? 'Guardando...' : 'Guardar Perfil') }}
          </span>
        </button>
      </div>
    
      <!-- Error Alert -->
      @if (errorMessage()) {
        <div
          class="p-4 rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm flex items-center justify-between gap-3"
          >
          <div class="flex items-center gap-2.5">
            <i class="fa-solid fa-triangle-exclamation shrink-0" aria-hidden="true"></i>
            <span>{{ errorMessage() }}</span>
          </div>
          <button type="button" (click)="errorMessage.set(null)" class="text-xs font-bold underline">
            Cerrar
          </button>
        </div>
      }
    
      <!-- Loading State -->
      @if (isLoading()) {
        <div class="py-20 flex flex-col items-center justify-center gap-3">
          <tf-spinner size="lg" />
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Cargando perfil del artista...
          </p>
        </div>
      }
    
      <!-- Profile Identity & Bio -->
      @if (!isLoading()) {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          <!-- Left Column: Identity, Bio, Gallery -->
          <section class="lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              @if (photoPreviewUrl()) {
                <img
                  [src]="photoPreviewUrl()!"
                  [alt]="'Foto de perfil de ' + (artistName || 'artista')"
                  class="w-20 h-20 rounded-full object-cover border-2 border-light-secondary shrink-0"
                  />
              }
              @if (!photoPreviewUrl()) {
                <div
                  class="w-20 h-20 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary flex items-center justify-center font-headline text-2xl font-bold border-2 border-light-secondary shrink-0"
                  >
                  {{ (artistName || 'A').charAt(0).toUpperCase() }}
                </div>
              }
              <div class="flex flex-col gap-1.5">
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {{ artistName || 'Completa tu nombre artístico' }}
                </h2>
                @if (artist()?.artist_types?.name) {
                  <p class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {{ artist()?.artist_types?.name }}
                  </p>
                }
                <input
                  #avatarInput
                  type="file"
                  accept="image/*"
                  class="hidden"
                  (change)="onAvatarPicked($event)"
                  />
                <div class="flex items-center gap-2 mt-1">
                  <button
                    type="button"
                    (click)="triggerAvatarPicker()"
                    class="px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors"
                    >
                    {{ photoPreviewUrl() ? 'Cambiar foto' : 'Subir foto' }}
                  </button>
                  @if (photoPreviewUrl()) {
                    <button
                      type="button"
                      (click)="removeAvatar()"
                      class="px-3 py-1.5 rounded-md text-light-error dark:text-dark-error font-label text-label-sm hover:bg-light-error-container/40 transition-colors"
                      >
                      Quitar
                    </button>
                  }
                </div>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre artístico *</span>
                <input
                  type="text"
                  [(ngModel)]="artistName"
                  name="artistName"
                  required
                  minlength="2"
                  placeholder="Ej. Banda o proyecto artístico"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Tipo de artista *</span>
                <select
                  [(ngModel)]="selectedArtistTypeId"
                  name="artistTypeId"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  >
                  <option value="">Selecciona una categoría</option>
                  @for (t of artistTypes(); track t) {
                    <option [value]="t.id">
                      {{ t.name }}
                    </option>
                  }
                </select>
              </label>
            </div>
            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Biografía</span>
              <textarea
                rows="4"
                [(ngModel)]="artistDescription"
                name="artistDescription"
                placeholder="Cuéntale a tu público sobre tu trayectoria, estilo y proyectos..."
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              ></textarea>
            </label>
            <!-- Multi-photo Gallery -->
            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Galería de fotos</span>
                <input
                  #galleryInput
                  type="file"
                  multiple
                  accept="image/*"
                  class="hidden"
                  (change)="onGalleryFilesPicked($event)"
                  />
                <button
                  type="button"
                  (click)="triggerGalleryPicker()"
                  class="font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary hover:underline"
                  >
                  + Agregar fotos
                </button>
              </div>
              @if (galleryDisplayUrls().length > 0) {
                <div class="grid grid-cols-3 gap-gutter-sm">
                  @for (url of galleryDisplayUrls(); track url; let idx = $index) {
                    <div
                      class="relative group rounded-md overflow-hidden border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                      >
                      <button
                        type="button"
                        (click)="lightboxPhoto.set(url)"
                        aria-label="Ver foto de galería del artista"
                        class="block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                        >
                        <img
                          [src]="url"
                          alt="Foto de galería del artista"
                          class="w-full h-24 object-cover cursor-pointer group-hover:scale-105 transition-transform duration-200"
                          />
                      </button>
                      <button
                        type="button"
                        (click)="removeGalleryItem(idx)"
                        aria-label="Eliminar foto de galería"
                        class="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-light-inverse-surface/85 text-light-inverse-on-surface flex items-center justify-center text-xs transition-opacity"
                        >
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                      </button>
                    </div>
                  }
                </div>
              }
              @if (galleryDisplayUrls().length === 0) {
                <div
                  class="p-6 text-center rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                  Aún no has subido fotos a tu galería pública.
                </div>
              }
            </div>
          </section>
          <!-- Right Column: Contact, Fiscal Data & Meta Pixel -->
          <section class="lg:col-span-5 flex flex-col gap-gutter-lg">
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Contacto y Booking
              </h2>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo de contacto</span>
                <input
                  type="email"
                  [(ngModel)]="artistEmail"
                  name="artistEmail"
                  placeholder="contacto@tuproyecto.com"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">WhatsApp / Teléfono</span>
                <input
                  type="tel"
                  [(ngModel)]="artistPhone"
                  name="artistPhone"
                  placeholder="+52 55 0000 0000"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
            </div>
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Datos Fiscales (Opcional)
              </h2>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Razón Social / Nombre Fiscal</span>
                <input
                  type="text"
                  [(ngModel)]="legalName"
                  name="legalName"
                  placeholder="Razón social o nombre completo"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
              </label>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">RFC</span>
                  <input
                    type="text"
                    [(ngModel)]="taxId"
                    name="taxId"
                    maxlength="13"
                    placeholder="XAXX010101000"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md uppercase focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                </label>
                <label class="flex flex-col gap-1">
                  <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Código Postal</span>
                  <input
                    type="text"
                    [(ngModel)]="postalCode"
                    name="postalCode"
                    maxlength="5"
                    placeholder="06700"
                    class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                </label>
              </div>
            </div>
            <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
              <div class="flex items-center justify-between">
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Meta Pixel &amp; Analítica
                </h2>
                <i class="fa-solid fa-bullseye text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
              </div>
              <label class="flex flex-col gap-1">
                <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Meta Pixel ID (14-17 dígitos)</span>
                <input
                  type="text"
                  [(ngModel)]="metaPixelId"
                  name="metaPixelId"
                  placeholder="Ej. 123456789012345"
                  class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface dark:border-dark-outline-variant font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Opcional. Mide conversiones de tus campañas en Instagram y Facebook.
                </span>
              </label>
            </div>
          </section>
        </div>
      }
    
    </div>
    
    <!-- Gallery Lightbox Modal -->
    @if (lightboxPhoto()) {
      <div
        role="dialog"
        aria-modal="true"
        class="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
        <button
          type="button"
          aria-label="Cerrar vista previa"
          (click)="lightboxPhoto.set(null)"
          class="fixed inset-0 w-full h-full cursor-default"
        ></button>
        <div class="relative z-10 max-w-3xl w-full flex flex-col items-center">
          <button
            type="button"
            (click)="lightboxPhoto.set(null)"
            aria-label="Cerrar vista previa"
            class="self-end mb-2 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
          <img [src]="lightboxPhoto()!" alt="Foto ampliada" class="max-h-[80vh] w-auto rounded-lg object-contain shadow-2xl" />
        </div>
      </div>
    }
    `,
})
export class ArtistDetailComponent implements OnInit {
  readonly avatarInput = viewChild<ElementRef<HTMLInputElement>>('avatarInput');
  readonly galleryInput = viewChild<ElementRef<HTMLInputElement>>('galleryInput');

  private readonly artistsService = inject(ArtistsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly artist = signal<ArtistWithType | null>(null);
  readonly artistTypes = signal<ArtistType[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly saveSuccessLabel = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly lightboxPhoto = signal<string | null>(null);

  readonly photoPreviewUrl = signal<string | null>(null);
  readonly existingGalleryUrls = signal<string[]>([]);
  readonly pendingGalleryPreviews = signal<string[]>([]);
  private selectedPhotoFile: File | null = null;
  private pendingGalleryFiles: File[] = [];

  artistName = '';
  selectedArtistTypeId = '';
  artistDescription = '';
  artistEmail = '';
  artistPhone = '';
  metaPixelId = '';
  legalName = '';
  taxId = '';
  postalCode = '';

  galleryDisplayUrls(): string[] {
    return [...this.existingGalleryUrls(), ...this.pendingGalleryPreviews()];
  }

  async ngOnInit(): Promise<void> {
    await this.auth.waitForAuthReady();
    await this.loadProfile();
  }

  async loadProfile(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const user = this.auth.user();
      const [types, profile] = await Promise.all([
        this.artistsService.getArtistTypes(),
        user ? this.artistsService.getMyArtistProfile(user.id) : Promise.resolve(null),
      ]);

      this.artistTypes.set(types);

      if (profile) {
        this.artist.set(profile);
        this.artistName = profile.name || '';
        this.selectedArtistTypeId = profile.artist_type_id || '';
        this.artistDescription = profile.description || '';
        this.artistEmail = profile.email || '';
        this.artistPhone = profile.phone_number || '';
        this.metaPixelId = profile.meta_pixel_id || '';
        this.legalName = profile.legal_name || '';
        this.taxId = profile.tax_id || '';
        this.postalCode = profile.postal_code || '';
        this.photoPreviewUrl.set(profile.photo_url || null);
        this.existingGalleryUrls.set(profile.gallery_urls ? [...profile.gallery_urls] : []);
      } else {
        this.artist.set(null);
        this.artistEmail = user?.email || '';
        if (types.length > 0 && !this.selectedArtistTypeId) {
          this.selectedArtistTypeId = types[0].id;
        }
      }
    } catch (err: unknown) {
      console.error('Error loading artist profile:', err);
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el perfil del artista.';
      this.errorMessage.set(msg);
    } finally {
      this.isLoading.set(false);
    }
  }

  triggerAvatarPicker(): void {
    this.avatarInput()?.nativeElement.click();
  }

  onAvatarPicked(event: globalThis.Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.selectedPhotoFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      this.photoPreviewUrl.set(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  removeAvatar(): void {
    this.selectedPhotoFile = null;
    this.photoPreviewUrl.set(null);
    const avatarInput = this.avatarInput();
    if (avatarInput?.nativeElement) {
      avatarInput.nativeElement.value = '';
    }
  }

  triggerGalleryPicker(): void {
    this.galleryInput()?.nativeElement.click();
  }

  onGalleryFilesPicked(event: globalThis.Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const files = Array.from(input.files);
    this.pendingGalleryFiles.push(...files);

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        this.pendingGalleryPreviews.update((list) => [...list, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });

    input.value = '';
  }

  removeGalleryItem(index: number): void {
    const existingCount = this.existingGalleryUrls().length;
    if (index < existingCount) {
      this.existingGalleryUrls.update((list) => list.filter((_, i) => i !== index));
    } else {
      const pendingIdx = index - existingCount;
      this.pendingGalleryFiles.splice(pendingIdx, 1);
      this.pendingGalleryPreviews.update((list) => list.filter((_, i) => i !== pendingIdx));
    }
  }

  async saveProfile(): Promise<void> {
    if (this.isSaving()) return;
    this.errorMessage.set(null);

    const user = this.auth.user();
    if (!user) {
      this.errorMessage.set('Debes iniciar sesión para guardar tu perfil.');
      return;
    }

    if (this.artistName.trim().length < 2) {
      this.errorMessage.set('Ingresa un nombre artístico de al menos 2 caracteres.');
      return;
    }

    if (this.artistTypes().length > 0 && !this.selectedArtistTypeId) {
      this.errorMessage.set('Selecciona un tipo de artista.');
      return;
    }

    const emailTrim = this.artistEmail.trim();
    if (emailTrim && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      this.errorMessage.set('El correo electrónico de contacto no tiene un formato válido.');
      return;
    }

    const pixelTrim = this.metaPixelId.trim();
    if (pixelTrim && !/^\d{14,17}$/.test(pixelTrim)) {
      this.errorMessage.set('El Meta Pixel ID debe contener entre 14 y 17 dígitos numéricos.');
      return;
    }

    this.isSaving.set(true);

    const dto: UpsertArtistDto = {
      name: this.artistName.trim(),
      artist_type_id: this.selectedArtistTypeId || null,
      description: this.artistDescription.trim() || null,
      email: emailTrim || null,
      phone_number: this.artistPhone.trim() || null,
      photo_url: this.selectedPhotoFile ? this.artist()?.photo_url ?? null : this.photoPreviewUrl(),
      gallery_urls: this.existingGalleryUrls(),
      meta_pixel_id: pixelTrim || null,
      legal_name: this.legalName.trim() || null,
      tax_id: this.taxId.trim().toUpperCase() || null,
      postal_code: this.postalCode.trim() || null,
    };

    try {
      const current = this.artist();
      if (current?.id) {
        await this.artistsService.updateArtistProfile(
          current.id,
          user.id,
          dto,
          this.selectedPhotoFile || undefined,
          this.pendingGalleryFiles
        );
      } else {
        await this.artistsService.createArtistProfile(
          user.id,
          dto,
          this.selectedPhotoFile || undefined,
          this.pendingGalleryFiles
        );
      }

      this.selectedPhotoFile = null;
      this.pendingGalleryFiles = [];
      this.pendingGalleryPreviews.set([]);

      this.toast.success('Perfil guardado', 'Tus cambios se guardaron correctamente.');
      this.triggerSavedFeedback();
      await this.loadProfile();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el perfil.';
      this.errorMessage.set(msg);
      this.toast.error('Error al guardar', msg);
    } finally {
      this.isSaving.set(false);
    }
  }

  private triggerSavedFeedback(): void {
    this.saveSuccessLabel.set(true);
    setTimeout(() => this.saveSuccessLabel.set(false), 2000);
  }
}
