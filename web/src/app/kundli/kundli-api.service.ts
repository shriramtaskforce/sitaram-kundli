import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Place { place_id: string; name_en: string; name_hi: string; region: string; lat: number; lon: number; tz: string }

/** All URLs are relative so that they resolve under <base href="/seva/">. */
@Injectable({ providedIn: 'root' })
export class KundliApi {
  private readonly http = inject(HttpClient);
  private session?: Promise<{ role: 'guest' | 'user' | 'admin'; csrf_token: string }>;

  me() {
    return (this.session ??= firstValueFrom(this.http.get<{ role: 'guest' | 'user' | 'admin'; csrf_token: string }>('api/v1/session'))
      .catch(e => { this.session = undefined; throw e; }));
  }
  private async headers() { return new HttpHeaders({ 'x-csrf-token': (await this.me()).csrf_token }); }

  get<T>(path: string) { return firstValueFrom(this.http.get<T>(`api/v1/${path}`)); }
  async post<T>(path: string, body: unknown) { return firstValueFrom(this.http.post<T>(`api/v1/${path}`, body, { headers: await this.headers() })); }
  async delete<T>(path: string) { return firstValueFrom(this.http.delete<T>(`api/v1/${path}`, { headers: await this.headers() })); }

  /** Minors get the PDF at once (nothing stored); adults are queued and polled. */
  async pdf(body: unknown): Promise<void> {
    const res = await firstValueFrom(this.http.post('api/v1/kundli/report', body, { headers: await this.headers(), observe: 'response', responseType: 'blob' }));
    if (res.status === 200) return this.save(URL.createObjectURL(res.body!));
    const { id } = JSON.parse(await res.body!.text());
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const s = await this.get<{ status: string; download_url?: string }>(`kundli/report/${id}`);
      if (s.download_url) return this.save(s.download_url);
      if (s.status === 'failed' || s.status === 'expired') break;
    }
    throw new Error('report_failed');
  }
  private save(url: string): void {
    const a = document.createElement('a');
    a.href = url; a.download = 'janma-kundli.pdf'; a.click();
    if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
