import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { KundliApi } from './kundli-api.service';

/** Admin only (the server enforces the role). Shows no birth details. */
@Component({
  selector: 'app-kundli-admin', standalone: true, imports: [DatePipe], encapsulation: ViewEncapsulation.None, styleUrls: ['./kundli-tokens.css'],
  template: `
  <main class="kundli">
    <h1>Kundli admin</h1>
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (data(); as d) {
      <p>Saved: {{ d.totals.saved }} · Guardian declarations: {{ d.totals.guardian_declarations }} · Reports ready: {{ d.totals.reports_ready }} · Failed: {{ d.totals.reports_failed }}</p>
      <div class="scroll"><table>
        <thead><tr><th>Record</th><th>User</th><th>Created</th><th>Updated</th><th>Notice</th></tr></thead>
        <tbody>@for (r of d.items; track r.id) {
          <tr><td>{{ r.id }}</td><td>{{ r.user_id }}</td><td>{{ r.created_at | date: 'dd-MM-yyyy HH:mm' }}</td><td>{{ r.updated_at | date: 'dd-MM-yyyy HH:mm' }}</td><td>{{ r.notice_version }}</td></tr> }</tbody>
      </table></div>
      <button type="button" class="secondary" [disabled]="d.page === 1" (click)="load(d.page - 1)">Previous</button>
      <button type="button" class="secondary" [disabled]="d.items.length < d.page_size" (click)="load(d.page + 1)">Next</button>
    }
  </main>`,
})
export class AdminListComponent {
  private readonly api = inject(KundliApi);
  readonly data = signal<any>(null);
  readonly error = signal('');
  constructor() { void this.load(1); }
  async load(page: number): Promise<void> {
    try { this.data.set(await this.api.get(`admin/kundli?page=${page}`)); }
    catch { this.error.set('अनुमति नहीं है · Not allowed.'); }
  }
}
