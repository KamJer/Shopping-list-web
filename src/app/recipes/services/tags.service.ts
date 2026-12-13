import { Injectable, signal, Signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class TagsService {
  private readonly url = '/tags';
  private readonly textHeaders = new HttpHeaders({ 'Content-Type': 'text/plain' });

  private readonly tagsState = signal<string[]>([]);

  /** Reactive tags list — single source of truth for all components. */
  readonly tags: Signal<string[]> = this.tagsState.asReadonly();

  constructor(private http: HttpClient) {}

  /**
   * Loads the tags list from the server and updates the reactive state.
   *
   * The cache-busting query param prevents the browser from serving a stale
   * cached response for `/tags` (before the nginx proxy fix, this URL returned
   * the SPA index.html, which browsers heuristically cache).
   */
  getAll(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}?t=${Date.now()}`).pipe(
      tap(tags => {
        if (Array.isArray(tags)) {
          this.tagsState.set(tags);
        }
      })
    );
  }

  create(tag: string): Observable<string> {
    // responseType 'text': the endpoint answers with Content-Type text/plain and a
    // raw (non-JSON) body — the default JSON parser would fail on the 2xx response.
    return this.http
      .post(this.url, tag, { headers: this.textHeaders, responseType: 'text' })
      .pipe(
        tap(saved => {
          if (!saved) {
            return;
          }
          this.tagsState.update(tags =>
            this.containsTag(tags, saved) ? tags : [...tags, saved]
          );
        })
      );
  }

  update(oldTag: string, newTag: string): Observable<string> {
    const encoded = encodeURIComponent(oldTag);
    return this.http
      .put(`${this.url}/${encoded}`, newTag, {
        headers: this.textHeaders,
        responseType: 'text'
      })
      .pipe(
        tap(saved => {
          if (!saved) {
            return;
          }
          this.tagsState.update(tags => tags.map(t => (t === oldTag ? saved : t)));
        })
      );
  }

  delete(tag: string): Observable<void> {
    const encoded = encodeURIComponent(tag);
    return this.http.delete<void>(`${this.url}/${encoded}`).pipe(
      tap(() => {
        this.tagsState.update(tags => tags.filter(t => t !== tag));
      })
    );
  }

  /** True when the reactive list already contains the tag (case-/whitespace-insensitive). */
  contains(tag: string): boolean {
    return this.containsTag(this.tagsState(), tag);
  }

  /** Case- and whitespace-insensitive membership check (matches DB collation). */
  private containsTag(tags: string[], candidate: string): boolean {
    const normalized = candidate.trim().toLowerCase();
    return tags.some(t => t.trim().toLowerCase() === normalized);
  }
}
