/** The address `npm run dev:trial` sends `/api` to: a trial dashboard (`python3 dashboard.py --trial`). */
export const TRIAL_VAR = 'ONAIR_TRIAL_URL';

export function trialTarget(env: Record<string, string | undefined>): string {
  const raw = env[TRIAL_VAR];
  if (!raw) {
    throw new Error(
      `${TRIAL_VAR} is not set. Start a trial dashboard with "python3 dashboard.py --trial", then run ` +
        `"${TRIAL_VAR}=http://127.0.0.1:<port> npm run dev:trial" with the port it prints.`,
    );
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${TRIAL_VAR} is not an address: ${raw}`);
  }
  // Never the live dashboard: a trial dashboard listens on the loopback address on an ephemeral port.
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.port === '') {
    throw new Error(
      `${TRIAL_VAR} must be a trial dashboard on this computer with an explicit port ` +
        `(like http://127.0.0.1:52341), never the live one. Got ${raw}`,
    );
  }
  return url.origin;
}
