import { Injectable, inject } from '@angular/core';
import { SupabaseService, optimizeImageToWebp } from '@ticketflow/data-access';
import type { Artist, ArtistType, ArtistWithType } from '@ticketflow/models';
import { STORAGE_BUCKETS } from '@ticketflow/models';

export interface UpsertArtistDto {
  name: string;
  artist_type_id?: string | null;
  description?: string | null;
  tax_id?: string | null;
  legal_name?: string | null;
  postal_code?: string | null;
  email?: string | null;
  phone_number?: string | null;
  photo_url?: string | null;
  gallery_urls?: string[] | null;
  meta_pixel_id?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ArtistsService {
  private readonly supabase = inject(SupabaseService).client;

  /** Fetch the artist profile belonging to the authenticated user via SECURITY DEFINER RPC (S-01) */
  async getMyArtistProfile(_userId?: string): Promise<ArtistWithType | null> {
    const { data, error } = await this.supabase.rpc('get_my_artist_profile');

    if (error) {
      console.error('Error fetching artist profile:', error);
      throw error;
    }

    return (data as ArtistWithType | null) ?? null;
  }

  /** Create an artist profile for the logged in user */
  async createArtistProfile(
    userId: string,
    dto: UpsertArtistDto,
    photoFile?: File,
    galleryFiles?: File[]
  ): Promise<Artist> {
    let photoUrl = dto.photo_url;
    let galleryUrls = [...(dto.gallery_urls || [])];

    if (photoFile) {
      photoUrl = await this.uploadPhoto(photoFile, userId);
    }
    if (galleryFiles && galleryFiles.length > 0) {
      const uploaded = await this.uploadGalleryPhotos(galleryFiles, userId);
      galleryUrls = [...galleryUrls, ...uploaded];
    }

    const { error } = await this.supabase
      .from('artists')
      .insert({
        user_id: userId,
        name: dto.name,
        artist_type_id: dto.artist_type_id || null,
        description: dto.description || null,
        tax_id: dto.tax_id || null,
        legal_name: dto.legal_name || null,
        postal_code: dto.postal_code || null,
        email: dto.email || null,
        phone_number: dto.phone_number || null,
        photo_url: photoUrl || null,
        gallery_urls: galleryUrls,
        meta_pixel_id: dto.meta_pixel_id?.trim() || null,
        created_by: userId,
        updated_by: userId,
      })
      .select('id')
      .single();

    if (error) {
      console.error('Error creating artist profile:', error);
      throw error;
    }

    const created = await this.getMyArtistProfile(userId);
    if (!created) {
      throw new Error('No se pudo recuperar el perfil de artista recién creado.');
    }
    return created as Artist;
  }

  /** Update an existing artist profile */
  async updateArtistProfile(
    artistId: string,
    userId: string,
    dto: UpsertArtistDto,
    photoFile?: File,
    galleryFiles?: File[]
  ): Promise<Artist> {
    let photoUrl = dto.photo_url;
    let galleryUrls = [...(dto.gallery_urls || [])];

    if (photoFile) {
      photoUrl = await this.uploadPhoto(photoFile, userId);
    }
    if (galleryFiles && galleryFiles.length > 0) {
      const uploaded = await this.uploadGalleryPhotos(galleryFiles, userId);
      galleryUrls = [...galleryUrls, ...uploaded];
    }

    const updatePayload: Record<string, unknown> = {
      name: dto.name,
      artist_type_id: dto.artist_type_id || null,
      description: dto.description || null,
      tax_id: dto.tax_id || null,
      legal_name: dto.legal_name || null,
      postal_code: dto.postal_code || null,
      email: dto.email || null,
      phone_number: dto.phone_number || null,
      gallery_urls: galleryUrls,
      meta_pixel_id: dto.meta_pixel_id?.trim() || null,
      updated_by: userId,
    };

    if (photoUrl !== undefined) {
      updatePayload['photo_url'] = photoUrl;
    }

    const { error } = await this.supabase
      .from('artists')
      .update(updatePayload)
      .eq('id', artistId)
      .select('id')
      .single();

    if (error) {
      console.error('Error updating artist profile:', error);
      throw error;
    }

    const updated = await this.getMyArtistProfile(userId);
    if (!updated) {
      throw new Error('No se pudo recuperar el perfil de artista actualizado.');
    }
    return updated as Artist;
  }

  private static readonly ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
  private static readonly IMAGE_CONTENT_TYPES: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };

  private getValidatedImageExtension(file: File): string {
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? (parts.pop() || '').trim().toLowerCase() : '';
    if (!ArtistsService.ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      throw new Error(
        'Formato de imagen no permitido. Solo se aceptan archivos JPG, JPEG, PNG o WEBP.'
      );
    }
    return ext;
  }

  /** Upload multiple gallery photos to Supabase Storage (converted to WebP client-side) */
  async uploadGalleryPhotos(files: File[], userId: string): Promise<string[]> {
    const urls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const rawFile = files[i];
      this.getValidatedImageExtension(rawFile);
      const file = await optimizeImageToWebp(rawFile, { maxWidth: 1600, quality: 0.82 });
      const fileExt = this.getValidatedImageExtension(file);
      const filePath = `${userId}/gallery-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}.${fileExt}`;

      const { error: uploadError } = await this.supabase.storage
        .from(STORAGE_BUCKETS.ARTIST_PHOTOS)
        .upload(filePath, file, {
          upsert: true,
          cacheControl: '31536000',
          contentType: ArtistsService.IMAGE_CONTENT_TYPES[fileExt],
        });

      if (uploadError) {
        console.error('Error uploading gallery photo:', uploadError);
        throw uploadError;
      }

      const {
        data: { publicUrl },
      } = this.supabase.storage
        .from(STORAGE_BUCKETS.ARTIST_PHOTOS)
        .getPublicUrl(filePath);

      urls.push(publicUrl);
    }
    return urls;
  }

  /** Upload artist photo to Supabase Storage (converted to WebP client-side) */
  async uploadPhoto(rawFile: File, userId: string): Promise<string> {
    this.getValidatedImageExtension(rawFile);
    const file = await optimizeImageToWebp(rawFile, { maxWidth: 1200, quality: 0.82 });
    const fileExt = this.getValidatedImageExtension(file);
    const filePath = `${userId}/photo-${Date.now()}.${fileExt}`;

    const { error: uploadError } = await this.supabase.storage
      .from(STORAGE_BUCKETS.ARTIST_PHOTOS)
      .upload(filePath, file, {
        upsert: true,
        cacheControl: '31536000',
        contentType: ArtistsService.IMAGE_CONTENT_TYPES[fileExt],
      });

    if (uploadError) {
      console.error('Error uploading photo:', uploadError);
      throw uploadError;
    }

    const {
      data: { publicUrl },
    } = this.supabase.storage
      .from(STORAGE_BUCKETS.ARTIST_PHOTOS)
      .getPublicUrl(filePath);

    return publicUrl;
  }

  /** Fetch catalog of artist types (banda, solista, dj, etc.) */
  async getArtistTypes(): Promise<ArtistType[]> {
    const { data, error } = await this.supabase
      .from('artist_types')
      .select('*')
      .order('name');

    if (error) {
      console.error('Error fetching artist types:', error);
      return [];
    }

    return (data ?? []) as ArtistType[];
  }
}
