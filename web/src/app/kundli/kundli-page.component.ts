import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { KundliFormComponent } from './kundli-form.component';
import { KundliChartComponent } from './chart.component';
import { KundliApi } from './kundli-api.service';

const DOSHA: Record<string, string> = { manglik: 'मंगल दोष · Manglik', kaal_sarp: 'काल सर्प · Kaal Sarp', pitra: 'पितृ संकेत · Pitra', sade_sati: 'साढ़े साती · Sade Sati' };
const ERRORS: Record<string, string> = {
  validation_error: 'कृपया विवरण जाँचें · Please check the details.',
  rate_limited: 'बहुत सारे अनुरोध; थोड़ी देर बाद कोशिश करें · Too many requests; try again shortly.',
  login_required: 'सहेजने के लिए लॉग-इन करें · Please log in to save.',
};

@Component({
  selector: 'app-kundli-page', standalone: true, imports: [KundliFormComponent, KundliChartComponent, DatePipe, DecimalPipe],
  encapsulation: ViewEncapsulation.None, styleUrls: ['./kundli-tokens.css'],
  template: `
  <main class="kundli">
    <h1>जन्म कुंडली · Kundli</h1>
    <app-kundli-form (calculate)="run($event)" />
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (chart(); as c) {
      @if (c.lagna) { <p>लग्न · Lagna: {{ c.lagna.rashi.name_hi }} ({{ c.lagna.rashi.name_en }}) {{ c.lagna.degree_in_sign | number: '1.2-2' }}°</p> }
      <p><button type="button" class="secondary" (click)="toggleStyle()">{{ style() === 'north' ? 'दक्षिण भारतीय · South Indian' : 'उत्तर भारतीय · North Indian' }}</button></p>
      <div class="charts">
        <app-kundli-chart [model]="c.charts.d1" [style]="style()" title="D1 राशि" />
        <app-kundli-chart [model]="c.charts.d9" [style]="style()" title="D9 नवांश" />
      </div>
      <h2>ग्रह स्थिति · Planet positions</h2>
      <div class="scroll"><table>
        <thead><tr><th>ग्रह</th><th>राशि</th><th>अंश</th><th>नक्षत्र / पाद</th><th>भाव</th><th>वक्री</th></tr></thead>
        <tbody>@for (g of c.grahas; track g.graha) {
          <tr><td>{{ g.name_hi }} · {{ g.name_en }}</td><td>{{ g.rashi.name_hi }}</td><td>{{ g.degree_in_sign | number: '1.2-2' }}°</td>
          <td>{{ g.nakshatra.name_hi }} {{ g.pada }}</td><td>{{ g.house ?? '—' }}</td><td>{{ g.retrograde ? 'व' : '' }}</td></tr> }</tbody>
      </table></div>
      @if (c.dasha_summary) {
        <h2>वर्तमान दशा · Current dasha</h2>
        <ul>@for (d of c.dasha_summary.current; track d.lord + d.start) {
          <li>{{ grahaName(c, d.lord) }}: {{ d.start | date: 'dd-MM-yyyy' : '+0530' }} – {{ d.end | date: 'dd-MM-yyyy' : '+0530' }}</li> }</ul>
      }
      <h2>योग-संकेत · Indicators</h2>
      @for (d of c.doshas; track d.code) {
        <section class="card"><h3>{{ dosha[d.code] ?? d.code }}: {{ d.present ? 'उपस्थित · present' : 'नहीं · not present' }}</h3><p>{{ d.disclaimer }}</p></section>
      }
      <p>
        <button type="button" (click)="pdf()" [disabled]="busy()">निःशुल्क PDF · Free PDF</button>
        @if (!c.minor && role() !== 'guest') { <button type="button" class="secondary" (click)="save()" [disabled]="busy()">सहेजें · Save</button> }
        @if (!c.minor && role() === 'guest') { <span>सहेजने के लिए लॉग-इन करें · Log in to save.</span> }
      </p>
    }
    <p><button type="button" class="secondary" (click)="deleteAll()" [disabled]="busy()">मेरी जानकारी हटाएँ · Delete my data</button></p>
    @if (credit(); as a) {
      <footer><small>{{ a.text }} @if (a.source_url) { <a [href]="a.source_url" rel="noopener" target="_blank">Source code</a> }</small></footer>
    }
  </main>`,
})
export class KundliPageComponent {
  private readonly api = inject(KundliApi);
  readonly dosha = DOSHA;
  readonly chart = signal<any>(null);
  readonly message = signal('');
  readonly busy = signal(false);
  readonly role = signal<'guest' | 'user' | 'admin'>('guest');
  readonly style = signal<'north' | 'south'>('north');
  readonly credit = signal<{ text: string; source_url: string | null } | null>(null);
  private body: Record<string, unknown> | null = null;

  constructor() {
    this.api.me().then(m => this.role.set(m.role)).catch(() => {});
    this.api.get<{ text: string; source_url: string | null }>('attribution').then(a => this.credit.set(a)).catch(() => {});
  }
  toggleStyle(): void { this.style.set(this.style() === 'north' ? 'south' : 'north'); }
  grahaName(c: any, lord: string): string { return c.grahas.find((g: any) => g.graha === lord)?.name_hi ?? lord; }

  private async act(work: () => Promise<void>, done = ''): Promise<void> {
    this.busy.set(true);
    this.message.set('कृपया प्रतीक्षा करें… · Please wait…');
    try { await work(); this.message.set(done); }
    catch (e: any) { this.message.set(ERRORS[e?.error?.error?.code] ?? 'यह नहीं हो सका; फिर कोशिश करें · That did not work; please try again.'); }
    finally { this.busy.set(false); }
  }
  run(body: Record<string, unknown>): void {
    this.body = body;
    this.chart.set(null);
    void this.act(async () => this.chart.set(await this.api.post('kundli/chart', body)));
  }
  pdf(): void { void this.act(() => this.api.pdf(this.body), 'PDF तैयार है · Your PDF is ready.'); }
  save(): void { void this.act(async () => { await this.api.post('kundli/saved', this.body); }, 'सहेज लिया · Saved.'); }
  deleteAll(): void {
    if (!confirm('सहेजी कुंडली और रिपोर्ट हमेशा के लिए हट जाएँगी। · This permanently deletes your saved charts and reports. Continue?')) return;
    void this.act(async () => { await this.api.delete('kundli/my-data'); this.chart.set(null); this.body = null; }, 'हटा दिया गया · Deleted.');
  }
}
