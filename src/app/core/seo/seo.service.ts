import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export interface SeoPage { title: string; description: string; noindex?: boolean; jsonLd?: object; }
const SITE = 'CIE-3D';

/** Título, descrição, Open Graph, canonical, robots e dados estruturados por página. */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private titleSvc = inject(Title);
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);

  set(p: SeoPage): void {
    const title = p.title ? `${p.title} · ${SITE}` : SITE;
    const origin = this.doc.location.origin;
    const url = origin + this.doc.location.pathname;
    this.titleSvc.setTitle(title);
    const tags: Record<string, string> = {
      description: p.description,
      robots: p.noindex ? 'noindex, nofollow' : 'index, follow',
      'og:title': title, 'og:description': p.description, 'og:type': 'website', 'og:url': url,
      'og:site_name': SITE, 'og:image': origin + '/assets/cie-logo.jpeg', 'og:locale': 'pt_AO',
      'twitter:card': 'summary_large_image',
    };
    for (const [k, v] of Object.entries(tags)) this.meta.updateTag(k.startsWith('og:') ? { property: k, content: v } : { name: k, content: v });
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = this.doc.createElement('link'); link.rel = 'canonical'; this.doc.head.appendChild(link); }
    link.href = url;
    this.doc.getElementById('ld-json')?.remove();
    if (p.jsonLd) {
      const s = this.doc.createElement('script');
      s.id = 'ld-json'; s.type = 'application/ld+json';
      s.textContent = JSON.stringify(p.jsonLd).replace(/</g, '\\u003c'); // evita fechar a tag <script>
      this.doc.head.appendChild(s);
    }
  }
}
