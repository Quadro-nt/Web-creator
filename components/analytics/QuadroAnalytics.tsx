import Script from 'next/script';

export const GA4_MEASUREMENT_ID = 'G-5749XSN78R';
export const CLARITY_PROJECT_ID = 'xnrgiq9sfr';

const PRIVATE_PATH_RE = /^\/(studio|editor|login|signup|onboarding|sso|api)(\/|$)/i;

export function isQuadroProductionHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === 'quadro-nt.com' || h.endsWith('.quadro-nt.com');
}

export function isTrackablePublicPath(pathname: string): boolean {
  const p = pathname.trim() || '/';
  return !PRIVATE_PATH_RE.test(p);
}

export function buildQuadroAnalyticsSnippet(): string {
  return `(function(){
  try {
    var h = (window.location.hostname || '').toLowerCase();
    if (h !== 'quadro-nt.com' && !h.endsWith('.quadro-nt.com')) return;
    var p = window.location.pathname || '/';
    if (/^\\/(studio|editor|login|signup|onboarding|sso|api)(\\/|$)/i.test(p)) return;
    var accepted = false;
    try {
      var raw = window.localStorage.getItem('quadro_cookie_consent_v1');
      var parsed = raw ? JSON.parse(raw) : null;
      accepted = Boolean(parsed && parsed.status === 'accepted');
    } catch (e) {}
    var state = accepted ? 'granted' : 'denied';
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      ad_storage: state,
      ad_user_data: state,
      ad_personalization: state,
      analytics_storage: state,
      personalization_storage: state,
      functionality_storage: 'granted',
      security_storage: 'granted'
    });
    window.gtag('set', 'ads_data_redaction', !accepted);
    window.gtag('set', 'url_passthrough', true);
    if (!document.getElementById('quadro-ga4-gtag')) {
      var ga = document.createElement('script');
      ga.id = 'quadro-ga4-gtag';
      ga.async = true;
      ga.src = 'https://www.googletagmanager.com/gtag/js?id=${GA4_MEASUREMENT_ID}';
      document.head.appendChild(ga);
      window.gtag('js', new Date());
      window.gtag('config', '${GA4_MEASUREMENT_ID}');
    }
    if (!document.getElementById('quadro-clarity')) {
      window.clarity = window.clarity || function(){ (window.clarity.q = window.clarity.q || []).push(arguments); };
      var cl = document.createElement('script');
      cl.id = 'quadro-clarity';
      cl.async = true;
      cl.src = 'https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}';
      document.head.appendChild(cl);
    }
    window.clarity('consent', accepted);
  } catch (e) {}
})();`;
}

export function QuadroAnalytics() {
  return (
    <Script id="quadro-ga4-clarity" strategy="afterInteractive">
      {buildQuadroAnalyticsSnippet()}
    </Script>
  );
}

export default QuadroAnalytics;
