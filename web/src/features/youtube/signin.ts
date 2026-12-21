// Can Google sign-in start from the address the page was opened at? Today's server page decides this
// from the request's Host header (`house/dashboard.py`: the `/youtube/setup` route, `_is_local_host`,
// `_is_public_https_host` and `_oauth_redirect_uri`). This is the same rule, read from the address bar.
// It is only about where Google can send the person back to. Whether the page is "in the house" is
// the data layer's `inHouse`, never this.

/** The port the Mac's server always answers on (`PORT` in `house/dashboard.py`). */
export const MAC_PORT = 8377;

/** The parts of `window.location` the rule reads. */
export interface PageAddress {
  protocol: string;
  hostname: string;
  /** The hostname with its port, when the address has one. */
  host: string;
}

export interface SignIn {
  /** False: the screen says "Open on your Mac". */
  canStart: boolean;
  /** The Authorized redirect URI for the Google client: what the server will send to Google. */
  redirectUri: string;
  /** The address to open on the Mac when sign-in cannot start here. */
  macAddress: string;
}

const LOCAL_NAMES = ['localhost', '127.0.0.1'];

/** A domain name out on the internet: the server can be hosted there behind HTTPS. */
function isPublicName(name: string): boolean {
  if (!name.includes('.') || name.endsWith('.local')) return false;
  // Not a bare IP address. (An IPv6 one is bracketed and has colons.)
  return !/^\d{1,3}(\.\d{1,3}){3}$/.test(name) && !name.includes(':');
}

export function signInFrom(address: PageAddress): SignIn {
  const name = address.hostname.toLowerCase();
  const host = address.host.toLowerCase();
  const publicHttps = address.protocol === 'https:' && isPublicName(name);
  const local = LOCAL_NAMES.includes(name);
  let redirectUri = `http://localhost:${MAC_PORT}/oauth/callback`;
  if (publicHttps) redirectUri = `https://${host}/oauth/callback`;
  else if (local) redirectUri = `${address.protocol}//${host}/oauth/callback`;
  return {
    canStart: local || publicHttps,
    redirectUri,
    macAddress: `http://localhost:${MAC_PORT}/youtube/setup`,
  };
}
