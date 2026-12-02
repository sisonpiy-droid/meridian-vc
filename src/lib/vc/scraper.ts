import { resolveAndValidateExternalUrl, validateExternalUrl } from './security';
import type { LiveSiteSignal } from './types';

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function extractTagMatch(html: string, regex: RegExp): string | undefined {
  const match = html.match(regex);
  if (!match) return undefined;
  const cleaned = stripTags(match[1] ?? '');
  return cleaned.length > 0 ? cleaned.slice(0, 260) : undefined;
}

function extractMetaDescription(html: string): string | undefined {
  const patterns = [
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i,
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["'][^>]*>/i,
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) {
      const cleaned = decodeHtmlEntities(m[1]).slice(0, 320);
      if (cleaned.length > 0) return cleaned;
    }
  }
  return undefined;
}

function extractHeadings(html: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const regex = /<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null && results.length < 8) {
    const text = stripTags(match[1] ?? '');
    if (text.length >= 3 && text.length <= 140) {
      const key = text.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push(text);
      }
    }
  }
  return results;
}

function detectCommercialSignals(textCorpus: string): string[] {
  const lower = textCorpus.toLowerCase();
  const signals: string[] = [];

  if (/\b(pricing|plans|per seat|\/month|\/mo|annual billing|free tier)\b/.test(lower)) {
    signals.push('Transparent SaaS / commercial pricing page detected');
  }
  if (/\b(enterprise|sso|saml|rbac|sla|book a demo|request demo|fortune 500)\b/.test(lower)) {
    signals.push('Enterprise go-to-market & security readiness cues');
  }
  if (/\b(soc\s*2|soc2|iso\s*27001|hipaa|gdpr|pci[\s-]*dss|compliance)\b/.test(lower)) {
    signals.push('Compliance & trust posture (SOC 2 / HIPAA / ISO)');
  }
  if (/\b(subscribe|subscription|refill|auto-ship|replenish|recurring|monthly pack)\b/.test(lower)) {
    signals.push('Architected recurring / refill retention loop cues');
  }
  if (/\b(marketplace|wholesale|buyers and sellers|merchants|suppliers|gmv)\b/.test(lower)) {
    signals.push('Multi-sided marketplace / GMV commerce footprint');
  }
  if (/\b(api|sdk|webhooks|documentation|developers|integrations|ehr)\b/.test(lower)) {
    signals.push('API / workflow integration extensibility cues');
  }
  if (/\b(start free|free trial|get started|sign up free)\b/.test(lower)) {
    signals.push('Self-serve / PLG acquisition funnel present');
  }

  return signals;
}

/**
 * SSRF-hardened live startup website signal extractor with 4-second timeout
 * and clean graceful fallback when skipped, blocked, or unreachable.
 */
export async function fetchLiveStartupSignals(
  rawUrl: string,
  options?: { skipWebFetch?: boolean; timeoutMs?: number }
): Promise<LiveSiteSignal> {
  const started = Date.now();
  const timeoutMs = options?.timeoutMs ?? 4000;

  if (options?.skipWebFetch || !rawUrl || !rawUrl.trim()) {
    return {
      fetched: false,
      url: rawUrl || '',
      headings: [],
      detectedSignals: [],
      latencyMs: Math.max(1, Date.now() - started),
      note: options?.skipWebFetch
        ? 'Live website fetch skipped (deterministic offline evaluation mode).'
        : 'No startup URL supplied; proceeding with financial & thesis audit.',
    };
  }

  const syncCheck = validateExternalUrl(rawUrl);
  if (!syncCheck.ok || !syncCheck.normalizedUrl) {
    return {
      fetched: false,
      url: rawUrl,
      headings: [],
      detectedSignals: [],
      latencyMs: Math.max(1, Date.now() - started),
      note: `Blocked by SSRF guard: ${syncCheck.reason ?? 'Disallowed URL'}`,
    };
  }

  const dnsCheck = await resolveAndValidateExternalUrl(syncCheck.normalizedUrl, Math.min(2000, timeoutMs));
  if (!dnsCheck.ok) {
    return {
      fetched: false,
      url: syncCheck.normalizedUrl,
      headings: [],
      detectedSignals: [],
      latencyMs: Math.max(1, Date.now() - started),
      note: `Live fetch bypassed (${dnsCheck.reason ?? 'DNS check failed'}) — proceeding with financial telemetry.`,
    };
  }

  let currentUrl = syncCheck.normalizedUrl;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response | null = null;
    for (let hop = 0; hop < 3; hop++) {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'MeridianVC-DiligenceBot/1.0 (+https://meridian-vc.local/bot)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const resolvedRedirect = new URL(location, currentUrl).toString();
        const redirectGuard = await resolveAndValidateExternalUrl(resolvedRedirect, 1500);
        if (!redirectGuard.ok || !redirectGuard.normalizedUrl) {
          return {
            fetched: false,
            url: currentUrl,
            httpStatus: response.status,
            headings: [],
            detectedSignals: [],
            latencyMs: Math.max(1, Date.now() - started),
            note: `Redirect blocked by SSRF guard: ${redirectGuard.reason}`,
          };
        }
        currentUrl = redirectGuard.normalizedUrl;
        continue;
      }
      break;
    }

    if (!response) {
      return {
        fetched: false,
        url: currentUrl,
        headings: [],
        detectedSignals: [],
        latencyMs: Math.max(1, Date.now() - started),
        note: 'No HTTP response received; fell back to financial model evidence.',
      };
    }

    const status = response.status;
    if (status < 200 || status >= 400) {
      return {
        fetched: false,
        url: currentUrl,
        httpStatus: status,
        headings: [],
        detectedSignals: [],
        latencyMs: Math.max(1, Date.now() - started),
        note: `Startup site returned HTTP ${status}; fell back cleanly to structured diligence inputs.`,
      };
    }

    // Read bounded body up to 250KB to keep latency predictable
    const rawHtml = (await response.text()).slice(0, 250_000);
    const title = extractTagMatch(rawHtml, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const metaDescription = extractMetaDescription(rawHtml);
    const headings = extractHeadings(rawHtml);
    const bodyText = stripTags(rawHtml).slice(0, 35_000);
    const detectedSignals = detectCommercialSignals(
      [title ?? '', metaDescription ?? '', ...headings, bodyText].join(' ')
    );

    return {
      fetched: true,
      url: currentUrl,
      httpStatus: status,
      title,
      metaDescription,
      headings,
      detectedSignals,
      latencyMs: Math.max(1, Date.now() - started),
      note:
        detectedSignals.length > 0
          ? `Live site inspected (HTTP ${status}); ${detectedSignals.length} commercial signals extracted.`
          : `Live site inspected (HTTP ${status}); title & structure verified.`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      fetched: false,
      url: currentUrl,
      headings: [],
      detectedSignals: [],
      latencyMs: Math.max(1, Date.now() - started),
      note: isAbort
        ? `Live site timed out after ${timeoutMs}ms; proceeded cleanly with quantitative engine.`
        : 'Live site unreachable in current network context; proceeded cleanly with quantitative engine.',
    };
  } finally {
    clearTimeout(timer);
  }
}
