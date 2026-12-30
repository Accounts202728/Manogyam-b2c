export type ApprovedVideoProvider = 'YouTube' | 'Vimeo';

export interface ParsedApprovedVideo {
  provider: ApprovedVideoProvider;
  videoId: string;
  watchUrl: string;
  embedUrl: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);

const VIMEO_HOSTS = new Set([
  'vimeo.com',
  'www.vimeo.com',
  'player.vimeo.com',
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID_RE = /^\d{6,12}$/;

/**
 * Parses and validates an approved product video URL strictly against
 * allowlisted video providers (YouTube and Vimeo over HTTPS).
 *
 * Returns:
 *  - `null` if input is empty/undefined (signals "Video coming soon")
 *  - `ParsedApprovedVideo` with canonical non-autoplay watch/embed URLs if valid
 *  - `'INVALID'` if the URL violates protocol, host allowlist, ID syntax, or autoplay rules
 */
export function parseApprovedVideoUrl(
  raw: string | undefined | null
): ParsedApprovedVideo | null | 'INVALID' {
  if (!raw || raw.trim() === '') return null;

  const trimmed = raw.trim();
  if (trimmed.length > 300) return 'INVALID';
  if (/[\s<>'"`\\]/.test(trimmed)) return 'INVALID';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'INVALID';
  }

  // Strictly HTTPS, no embedded credentials, no non-standard ports
  if (parsed.protocol !== 'https:') return 'INVALID';
  if (parsed.username || parsed.password) return 'INVALID';
  if (parsed.port && parsed.port !== '443') return 'INVALID';

  // Reject explicit autoplay parameters
  const autoplayParam = parsed.searchParams.get('autoplay')?.toLowerCase();
  if (autoplayParam === '1' || autoplayParam === 'true') {
    return 'INVALID';
  }

  const host = parsed.hostname.toLowerCase();

  if (YOUTUBE_HOSTS.has(host)) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length === 1) videoId = segs[0];
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/')) {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length === 2) videoId = segs[1];
    } else if (parsed.pathname.startsWith('/shorts/')) {
      const segs = parsed.pathname.split('/').filter(Boolean);
      if (segs.length === 2) videoId = segs[1];
    }

    if (!videoId || !YOUTUBE_ID_RE.test(videoId)) return 'INVALID';

    return {
      provider: 'YouTube',
      videoId,
      watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&autoplay=0&modestbranding=1`,
    };
  }

  if (VIMEO_HOSTS.has(host)) {
    const segs = parsed.pathname.split('/').filter(Boolean);
    let videoId: string | null = null;
    if (host === 'player.vimeo.com') {
      if (segs.length === 2 && segs[0] === 'video') {
        videoId = segs[1];
      }
    } else if (segs.length === 1) {
      videoId = segs[0];
    }

    if (!videoId || !VIMEO_ID_RE.test(videoId)) return 'INVALID';

    return {
      provider: 'Vimeo',
      videoId,
      watchUrl: `https://vimeo.com/${videoId}`,
      embedUrl: `https://player.vimeo.com/video/${videoId}?autoplay=0&dnt=1`,
    };
  }

  return 'INVALID';
}

export function isValidApprovedVideoUrl(raw: string | undefined | null): boolean {
  return parseApprovedVideoUrl(raw) !== 'INVALID';
}

export function normalizeApprovedVideoUrl(
  raw: string | undefined | null
): string | undefined {
  const parsed = parseApprovedVideoUrl(raw);
  if (!parsed || parsed === 'INVALID') return undefined;
  return parsed.watchUrl;
}
