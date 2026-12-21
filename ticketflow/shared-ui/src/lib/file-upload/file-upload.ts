import { Component, input, linkedSignal, output } from '@angular/core';


@Component({
  selector: 'tf-file-upload',
  standalone: true,
  imports: [],
  template: `
    <div
      role="button"
      tabindex="0"
      [class]="
        isDragging
          ? 'relative border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer border-primary'
          : 'relative border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer border-dark/20'
      "
      (dragover)="onDragOver($event)"
      (dragleave)="isDragging = false"
      (drop)="onDrop($event)"
      (click)="fileInput.click()"
      (keydown.enter)="fileInput.click()"
      (keydown.space)="$event.preventDefault(); fileInput.click()"
      >
      <input
        #fileInput
        type="file"
        class="sr-only"
        [accept]="accept()"
        (change)="onFileChange($event)"
        />
    
      @if (!previewUrl()) {
        <div class="text-3xl text-dark/40 mb-2">
          <i class="fa-solid fa-cloud-arrow-up"></i>
        </div>
        <p class="text-dark font-medium">{{ label() }}</p>
        <p class="text-dark/50 text-sm mt-1">{{ hint() }}</p>
      }
    
      @if (previewUrl(); as preview) {
        <img
          [src]="preview"
          [alt]="label()"
          class="max-h-32 mx-auto rounded-lg object-cover mb-2"
          />
        <p class="text-sm text-dark/60">Click to change</p>
      }
    </div>
    
    @if (activeError(); as err) {
      <p class="text-xs text-error mt-1">{{ err }}</p>
    }
    `,
})
export class FileUploadComponent {
  readonly label = input('Upload file');
  readonly hint = input('Drag & drop or click to browse');
  readonly accept = input('image/*');
  readonly maxSizeMb = input(5);
  readonly previewUrl = input<string | null>();
  readonly error = input<string>();
  readonly activeError = linkedSignal(() => this.error());
  readonly fileSelected = output<File>();

  isDragging = false;

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = true;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
    const file = event.dataTransfer?.files[0];
    if (file) this.handleFile(file);
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.handleFile(file);
  }

  private handleFile(file: File): void {
    if (file.size > this.maxSizeMb() * 1024 * 1024) {
      this.activeError.set(`File too large. Max size is ${this.maxSizeMb()}MB.`);
      return;
    }
    this.activeError.set(undefined);
    this.fileSelected.emit(file);
  }
}
