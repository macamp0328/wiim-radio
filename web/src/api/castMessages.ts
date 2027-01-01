// What a phone and the TV say to each other while casting (#334). Both ends import this file: the
// phone's cast machine (`castMachine.ts`) and the TV's own page.
//
// Google promises no delivery, so every message is built to be lost, repeated, late or out of order:
// a phone sends its latest wish and never a history, and the TV sends the whole of its state.
//
// What the TV does with it:
//   - It answers every message with its `state`, and sends that to every phone whenever it changes.
//   - A `want` whose `n` is not above what it holds for that `client` in `acks` changes nothing.
//     Any other is taken up, and `acks[client]` becomes its `n`, even when it changes no sound (the
//     station is on already) or cannot be done (a station it does not know is `failed`).
//   - A phone that has only said `hello` stands in `acks` with 0.
//   - `rev` goes up with every change, a new entry in `acks` included.

export const CAST_CHANNEL = 'urn:x-cast:com.impressivelyadequate.onair';
/** The version this build speaks. */
export const CAST_VERSION = 1;
/** The oldest TV page this phone can work with. An older one has to be cast to afresh. */
export const OLDEST_TV = 1;

/** Which station the phone wants. By name: a slot can change owners (#257). Null is silence. */
export interface Want {
  type: 'want';
  v: number;
  client: string;
  /** Goes up with every wish of this phone's, over a reload too. */
  n: number;
  name: string | null;
}

/** "What are you doing?" */
export interface Hello {
  type: 'hello';
  v: number;
  client: string;
}

export type PhoneMessage = Want | Hello;

/**
 * "What have your streams done?", for finding a fault on a real TV. No phone of ours says it, and
 * whoever does takes no part: the answer, `{type: 'trail', lines}`, goes to them alone.
 */
export const asksForTrail = (message: unknown): boolean => open(message)?.type === 'trail';

/**
 * `lost`: the stream dropped and it is being got back. `failed`: the tries are over. `paused`: from
 * the TV's own side. Only `silent` has no station.
 */
export type TvStatus = 'silent' | 'tuning' | 'playing' | 'lost' | 'failed' | 'paused';

export interface TvState {
  type: 'state';
  v: number;
  /** When this TV page started, in ms: a later start is a newer page, which counts afresh. */
  boot: number;
  /** An answer with a lower one than the last is late, and is ignored. */
  rev: number;
  name: string | null;
  status: TvStatus;
  /** By phone, the `n` of the last wish taken up. */
  acks: Record<string, number>;
  /** More than one phone has taken part since the start, also when one is no longer in `acks`. */
  others: boolean;
}

const STATUSES: readonly string[] = ['silent', 'tuning', 'playing', 'lost', 'failed', 'paused'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isName = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Google hands a message over as text or as an object, by which end it is. */
function open(message: unknown): Record<string, unknown> | null {
  let value = message;
  if (typeof message === 'string') {
    try {
      value = JSON.parse(message);
    } catch {
      return null;
    }
  }
  return isRecord(value) ? value : null;
}

/** The TV's state, or null for anything that is not one. */
export function readTvState(message: unknown): TvState | null {
  const said = open(message);
  if (said?.type !== 'state') return null;
  const { v, boot, rev, name, status, acks, others } = said;
  if (!isCount(v) || !isCount(boot) || !isCount(rev) || !isRecord(acks)) return null;
  if (typeof status !== 'string' || !STATUSES.includes(status)) return null;
  const silent = status === 'silent';
  if (!silent && !isName(name)) return null;
  return {
    type: 'state',
    v,
    boot,
    rev,
    name: silent ? null : (name as string),
    status: status as TvStatus,
    acks: Object.fromEntries(
      Object.entries(acks).filter((entry): entry is [string, number] => isCount(entry[1])),
    ),
    // Unsaid, there may be some: then nobody's music is ended.
    others: others !== false,
  };
}

/** A phone's message, or null for anything that is not one. */
export function readPhoneMessage(message: unknown): PhoneMessage | null {
  const said = open(message);
  if (!said || !isCount(said.v) || !isName(said.client)) return null;
  // A Stop has no name by the time it is here: Chrome on Android takes every null out of a message on its way.
  const { v, client, n, name = null } = said;
  if (said.type === 'hello') return { type: 'hello', v, client };
  if (said.type !== 'want' || !isCount(n) || (name !== null && !isName(name))) return null;
  return { type: 'want', v, client, n, name };
}
