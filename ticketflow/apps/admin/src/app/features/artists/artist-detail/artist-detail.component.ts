import {
  Component,
  OnInit,
  inject,
  signal,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ArtistsService, UpsertArtistDto } from '../artists.service';
import { AuthService } from '@ticketflow/data-access';
import type { ArtistType, ArtistWithType } from '@ticketflow/models';
import { SpinnerComponent, ToastService } from '@ticketflow/shared-ui';

const DEFAULT_AVATAR_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrCXDt1QV1bgAGA29SBWwMNjVDKXv95mSTzbRwEcwSLZOWuuZ21kl8vMECTJ_MnTtQ1BU8RfDB1b1dmDFmKIh5U48u-SuihSgpB-oasUDxLlIOytE7knOPulDk3tdaySINGC-unm7MLabIXuxaJbLF6WV1dn_J5EbwOpNpLlQXMlWIin_ME8_j76OcDE452ycLREaKo45RuVXXa3Yo8IB9Fdx8a7iyKPkg2ECLTvm5Jo_aVuqIeSXMmKKQEOUwg';

const DEFAULT_GALLERY_URLS = [
  'https://lh3.googleusercontent.com/aida/ALJJyrCxylyEqorBjDdDuRJQYRTOonmhgrYG8GiACVwIe0xNpYvvnYSi4iSukxJB_VMbmEo7BC0yAHNB9ax3ImD8yBelWxw-8FYhtjHmL_PIyq99Iq3ryqvV624mZXq7eHyube8ooi7z0jhcapiZICEDGSnjqvPbSSBWlLJOvpFeZRStHyeitncTd87cE0HNjCm7wnESDTQGb31BVRP1kDr2aXVOxrxFywNZSUzraQT87MOro4bu8b_x',
  'https://lh3.googleusercontent.com/aida/ALJJyrAYyM9noYSfd43JFLqIr_t9BgygAppvMU9ZFJxAVmaO-HQrH0nyAJNvm911xBQ8sVWN5xnWFLKdKbzINZ8Aw_DcRlFMvtNN2SFXnrNzeeNWVV9F2UOM14x4m6x_r-8j5YAHmYsRD84Uj9NdJbYLtx4li_1biZzHQXdsovuFQfWZqsjariN3KH8fhQwP17UNKY0_1FIebS5zyOp1AYFvGaaVdwS0QsPMIn0p9TzxDsthKZjTAfb-2rQVjg',
  'https://lh3.googleusercontent.com/aida/ALJJyrCrRz__kLpc_ANyUtjQbNpoitMd_AM3nP9feB4x-o7HYP5kB5OhjgPVJWBEGCy1b696xXSz4CQjPOk2tauQsJ1UFByDvkhK1b7NjRjHq3FVKvhODg9ABsNLzMgv_y5SX10YKmJpH2BpC59gLqrhYLfWu5tU1zmr3kw3KAX8uzYSv2pCVmwTsHVrF9c_1kAlJE8a_kxMtC3YHWMy6qru_ezYGmSysPvXOwL2BVK3OMWmObi5W8OCxOg',
];

@Component({
  selector: 'app-artist-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SpinnerComponent],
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
          [disabled]="isSaving()"
          (click)="saveProfile()"
          class="hidden lg:inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-tertiary text-light-on-tertiary font-label text-label-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change disabled:opacity-60"
        >
          <tf-spinner *ngIf="isSaving()" size="sm"></tf-spinner>
          <span id="save-profile-label">
            {{ saveSuccessLabel() ? '¡Perfil guardado!' : (isSaving() ? 'Guardando...' : 'Guardar Perfil') }}
          </span>
        </button>
      </div>

      <!-- Loading State -->
      <div *ngIf="isLoading()" class="py-20 flex flex-col items-center justify-center gap-3">
        <tf-spinner size="lg"></tf-spinner>
        <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Cargando perfil del artista...
        </p>
      </div>

      <!-- Profile Identity & Bio -->
      <div *ngIf="!isLoading()" class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">

        <!-- Left Column: Identity, Bio, Gallery -->
        <section class="lg:col-span-7 bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
          <div class="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <img
              [src]="photoPreviewUrl()"
              [alt]="'Foto de perfil de ' + artistName"
              class="w-20 h-20 rounded-full object-cover border-2 border-light-secondary shrink-0"
            />
            <div class="flex flex-col gap-1.5">
              <div class="flex items-center gap-2">
                <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {{ artistName || 'Los Blenders' }}
                </h2>
                <span class="inline-flex items-center gap-1 bg-light-tertiary-container text-light-on-tertiary-container px-2.5 py-0.5 rounded-full font-label text-label-sm">
                  <i class="fa-solid fa-circle-check text-xs" aria-hidden="true"></i>
                  <span>Verificado</span>
                </span>
              </div>
              <input
                #avatarInput
                type="file"
                accept="image/*"
                class="hidden"
                (change)="onAvatarPicked($event)"
              />
              <button
                type="button"
                (click)="triggerAvatarPicker()"
                class="self-start px-3.5 py-1.5 rounded-md border border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary font-label text-label-sm hover:bg-light-primary-container/50 transition-colors"
              >
                <span>Cambiar foto</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Nombre artístico</span>
              <input
                type="text"
                [(ngModel)]="artistName"
                name="artistName"
                placeholder="Los Blenders"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>

            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Tipo de artista</span>
              <select
                *ngIf="artistTypes().length > 0"
                [(ngModel)]="selectedArtistTypeId"
                name="artistTypeId"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option *ngFor="let t of artistTypes()" [value]="t.id">
                  {{ t.name }}
                </option>
              </select>
              <select
                *ngIf="artistTypes().length === 0"
                name="artistTypeFallback"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option>Músico / Banda</option>
                <option>Comediante (Stand Up)</option>
                <option>Teatro / Artes Escénicas</option>
                <option>Conferencista</option>
              </select>
            </label>
          </div>

          <label class="flex flex-col gap-1">
            <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Biografía</span>
            <textarea
              rows="3"
              [(ngModel)]="artistDescription"
              name="artistDescription"
              class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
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
                class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>+ Agregar foto</span>
              </button>
            </div>
            <div class="grid grid-cols-3 gap-gutter-sm">
              <div
                *ngFor="let url of galleryDisplayUrls(); let idx = index"
                class="relative group rounded-md overflow-hidden"
              >
                <img
                  [src]="url"
                  alt="Foto de galería del artista"
                  class="w-full h-24 object-cover rounded-md"
                />
                <button
                  *ngIf="galleryDisplayUrls().length > 1"
                  type="button"
                  (click)="removeGalleryItem(idx)"
                  aria-label="Eliminar foto de galería"
                  class="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-light-inverse-surface/80 text-light-inverse-on-surface flex items-center justify-center text-xs transition-opacity"
                >
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- Right Column: Contact & Meta Pixel Tracking -->
        <section class="lg:col-span-5 flex flex-col gap-gutter-lg">

          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Contacto y Redes
            </h2>

            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Correo de contacto</span>
              <input
                type="email"
                [(ngModel)]="artistEmail"
                name="artistEmail"
                placeholder="booking@losblenders.mx"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>

            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">WhatsApp / Teléfono</span>
              <input
                type="tel"
                [(ngModel)]="artistPhone"
                name="artistPhone"
                placeholder="+52 55 4192 8830"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </label>
          </div>

          <div class="bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-6 flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between">
              <h2 class="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Meta Pixel &amp; Analítica
              </h2>
              <i class="fa-solid fa-bullseye text-light-primary dark:text-dark-primary" aria-hidden="true"></i>
            </div>

            <label class="flex flex-col gap-1">
              <span class="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Meta Pixel ID</span>
              <input
                type="text"
                [(ngModel)]="metaPixelId"
                name="metaPixelId"
                placeholder="148290384712904"
                class="w-full px-3.5 py-2.5 rounded-md bg-light-surface-variant text-light-on-surface border border-light-outline-variant dark:bg-dark-surface-variant dark:text-dark-on-surface font-mono text-mono-md tabular-nums focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Mide conversiones de tus campañas en Instagram y Facebook.
              </span>
            </label>
          </div>

        </section>

      </div>

    </div>
  `,
})
export class ArtistDetailComponent implements OnInit {
  @ViewChild('avatarInput') avatarInput?: ElementRef<HTMLInputElement>;
  @ViewChild('galleryInput') galleryInput?: ElementRef<HTMLInputElement>;

  private readonly artistsService = inject(ArtistsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly artist = signal<ArtistWithType | null>(null);
  readonly artistTypes = signal<ArtistType[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly saveSuccessLabel = signal(false);

  readonly photoPreviewUrl = signal<string>(DEFAULT_AVATAR_URL);
  readonly existingGalleryUrls = signal<string[]>([...DEFAULT_GALLERY_URLS]);
  readonly pendingGalleryPreviews = signal<string[]>([]);
  private selectedPhotoFile: File | null = null;
  private pendingGalleryFiles: File[] = [];

  // Form fields initialized with prototype values
  artistName = 'Los Blenders';
  selectedArtistTypeId = '';
  artistDescription =
    'Con más de una década en la escena independiente mexicana, Los Blenders han llevado su sonido crudo y melódico de los foros de la CDMX a festivales internacionales.';
  artistEmail = 'booking@losblenders.mx';
  artistPhone = '+52 55 4192 8830';
  metaPixelId = '148290384712904';

  galleryDisplayUrls(): string[] {
    return [...this.existingGalleryUrls(), ...this.pendingGalleryPreviews()];
  }

  async ngOnInit(): Promise<void> {
    await this.loadProfile();
  }

  async loadProfile(): Promise<void> {
    this.isLoading.set(true);
    try {
      const user = this.auth.user();
      const [types, profile] = await Promise.all([
        this.artistsService.getArtistTypes().catch(() => []),
        user ? this.artistsService.getMyArtistProfile(user.id).catch(() => null) : Promise.resolve(null),
      ]);

      this.artistTypes.set(types);
      if (types.length > 0) {
        this.selectedArtistTypeId = types[0].id;
      }

      if (profile) {
        this.artist.set(profile);
        this.artistName = profile.name || 'Los Blenders';
        this.selectedArtistTypeId = profile.artist_type_id || (types[0]?.id ?? '');
        this.artistDescription =
          profile.description ||
          'Con más de una década en la escena independiente mexicana, Los Blenders han llevado su sonido crudo y melódico de los foros de la CDMX a festivales internacionales.';
        this.artistEmail = profile.email || user?.email || 'booking@losblenders.mx';
        this.artistPhone = profile.phone_number || '+52 55 4192 8830';
        this.metaPixelId = profile.meta_pixel_id || '148290384712904';

        if (profile.photo_url) {
          this.photoPreviewUrl.set(profile.photo_url);
        }
        if (profile.gallery_urls && profile.gallery_urls.length > 0) {
          this.existingGalleryUrls.set([...profile.gallery_urls]);
        }
      }
    } catch (err) {
      console.error('Error loading artist profile:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  triggerAvatarPicker(): void {
    this.avatarInput?.nativeElement.click();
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

  triggerGalleryPicker(): void {
    this.galleryInput?.nativeElement.click();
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

    const user = this.auth.user();
    if (!user) {
      this.triggerSavedFeedback();
      return;
    }

    if (!this.artistName.trim()) {
      this.toast.error('Nombre requerido', 'Ingresa el nombre artístico.');
      return;
    }

    this.isSaving.set(true);

    const dto: UpsertArtistDto = {
      name: this.artistName.trim(),
      artist_type_id: this.selectedArtistTypeId || null,
      description: this.artistDescription.trim() || null,
      email: this.artistEmail.trim() || null,
      phone_number: this.artistPhone.trim() || null,
      photo_url: this.photoPreviewUrl(),
      gallery_urls: this.existingGalleryUrls(),
      meta_pixel_id: this.metaPixelId.trim() || null,
      legal_name: this.artist()?.legal_name || null,
      tax_id: this.artist()?.tax_id || null,
      postal_code: this.artist()?.postal_code || null,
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

      this.triggerSavedFeedback();
      await this.loadProfile();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el perfil.';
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
