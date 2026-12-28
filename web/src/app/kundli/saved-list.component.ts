import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { KundliApi } from './kundli-api.service';

interface Item { id: string; name: string | null; date: string; place: string | null }

/** Logged-in users: their own saved charts. Editing uses PUT kundli/saved/:id. */
@Component({
  selector: 'app-kundli-saved', standalone: true, encapsulation: ViewEncapsulation.None, styleUrls: ['./kundli-tokens.css'],
  template: `
  <main class="kundli">
    <h1>सहेजी कुंडली · Saved charts</h1>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @for (k of items(); track k.id) {
      <section class="card"><h3>{{ k.name ?? 'कुंडली' }}</h3><p>{{ k.date }} · {{ k.place }}</p>
        <button type="button" (click)="pdf(k)">PDF</button>
        <button type="button" class="secondary" (click)="remove(k)">हटाएँ · Delete</button></section>
    } @empty { <p>अभी कुछ सहेजा नहीं है · Nothing saved yet.</p> }
  </main>`,
})
export class SavedListComponent {
  private readonly api = inject(KundliApi);
  readonly items = signal<Item[]>([]);
  readonly error = signal('');
  constructor() { void this.load(); }
  private async load(): Promise<void> {
    try { this.items.set((await this.api.get<{ items: Item[] }>('kundli/saved')).items); }
    catch { this.error.set('कृपया लॉग-इन करें · Please log in.'); }
  }
  async pdf(k: Item): Promise<void> {
    try {
      const { birth } = await this.api.get<{ birth: unknown }>(`kundli/saved/${k.id}`);
      await this.api.pdf(birth);
    } catch { this.error.set('PDF नहीं बन सका · The PDF could not be made.'); }
  }
  async remove(k: Item): Promise<void> {
    if (!confirm('हटाएँ? · Delete this chart permanently?')) return;
    await this.api.delete(`kundli/saved/${k.id}`);
    await this.load();
  }
}
