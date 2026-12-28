import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { KundliApi, type Place } from './kundli-api.service';

@Component({
  selector: 'app-kundli-form', standalone: true, imports: [ReactiveFormsModule],
  template: `
  <form [formGroup]="form" (ngSubmit)="submit()">
    <label>नाम (वैकल्पिक) · Name (optional) <input formControlName="name" maxlength="80" autocomplete="off"></label>
    <label>जन्म तिथि · Date of birth <input type="date" formControlName="date" required></label>
    <label>समय की सटीकता · Time accuracy
      <select formControlName="time_accuracy">
        <option value="exact">सही · Exact</option><option value="approximate">अंदाज़न · Approximate</option><option value="unknown">पता नहीं · Unknown</option>
      </select></label>
    @if (form.value.time_accuracy !== 'unknown') { <label>जन्म समय · Time of birth <input type="time" formControlName="time"></label> }
    <label>जन्म स्थान · Place of birth <input formControlName="query" autocomplete="off" (input)="search()" placeholder="अयोध्या / Lucknow"></label>
    @if (results().length) {
      <ul class="places">@for (p of results(); track p.place_id) {
        <li><button type="button" class="secondary" (click)="pick(p)">{{ p.name_hi }}, {{ p.region }}</button></li> }</ul>
      <small>Place data © GeoNames, CC BY 4.0</small>
    }
    @if (place(); as p) { <p>✔ {{ p.name_en }}, {{ p.region }} ({{ p.tz }})</p> }
    <label><input type="checkbox" formControlName="is_minor"> यह 18 वर्ष से कम के बच्चे की कुंडली है · This is for a child under 18</label>
    @if (form.value.is_minor) {
      <label><input type="checkbox" formControlName="guardian_confirmed"> मैं माता-पिता / विधिक अभिभावक हूँ और सहमति देता/देती हूँ। कुछ सहेजा नहीं जाएगा। · I am the parent or legal guardian and I consent. Nothing is saved.</label>
    }
    <label><input type="checkbox" formControlName="consent"> <span lang="hi">मैं कुंडली बनाने के लिए अपनी जन्म तिथि, समय और स्थान SITARAM PATHSHALA TRUST को देने की सहमति देता/देती हूँ। इनका उपयोग केवल कुंडली और उसकी रिपोर्ट के लिए होगा। मैं कभी भी इन्हें हटवा सकता/सकती हूँ।</span><br><span lang="en">I agree to give my birth date, time and place to SITARAM PATHSHALA TRUST to prepare my Kundli and report. They will be used for nothing else. I can have them deleted at any time.</span> (<a href="kundli/privacy">गोपनीयता · Privacy</a>)</label>
    <button type="submit" [disabled]="form.invalid || !place()">कुंडली बनाएँ · Calculate</button>
  </form>`,
})
export class KundliFormComponent {
  @Output() calculate = new EventEmitter<Record<string, unknown>>();
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(KundliApi);
  readonly results = signal<Place[]>([]);
  readonly place = signal<Place | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  readonly form = this.fb.nonNullable.group({
    name: [''], date: ['', Validators.required], time: [''], time_accuracy: ['exact'], query: [''],
    is_minor: [false], guardian_confirmed: [false], consent: [false, Validators.requiredTrue],
  });
  search(): void {
    this.place.set(null);
    clearTimeout(this.timer);
    const q = this.form.controls.query.value.trim();
    this.timer = setTimeout(async () => {
      this.results.set(q.length < 2 ? [] : (await this.api.get<{ results: Place[] }>(`places/search?q=${encodeURIComponent(q)}`)).results);
    }, 300);
  }
  pick(p: Place): void {
    this.place.set(p);
    this.results.set([]);
    this.form.controls.query.setValue(p.name_en);
  }
  submit(): void {
    const v = this.form.getRawValue(), p = this.place()!;
    this.calculate.emit({
      name: v.name || undefined, date: v.date, time: v.time_accuracy === 'unknown' ? null : v.time, time_accuracy: v.time_accuracy,
      place: { place_id: p.place_id, label: `${p.name_hi}, ${p.region}`, lat: p.lat, lon: p.lon, tz: p.tz },
      consent: { version: '2026-12-v1', accepted: v.consent, is_minor: v.is_minor, ...(v.is_minor ? { guardian_confirmed: v.guardian_confirmed } : {}) },
      save: false,
    });
  }
}
