import { isSampleSetName } from '../api';
import { SCREEN_NAMES } from '../shell/routes';
import { benchPages, type FoundBench } from './discover';
import { provideSample } from './provide';
import type { BenchState } from './types';
import './bench.css';

function State({ page, state }: { page: FoundBench; state: BenchState }) {
  const provide = page.provide ?? provideSample;
  return (
    <figure className="bench-state" data-width={state.width ?? 'phone'}>
      <figcaption>
        {state.name}
        {state.sample ? (
          <span className="bench-sample">
            {' '}
            on sample: {state.sample}
            {isSampleSetName(state.sample) ? '' : ' (not a sample set, showing house)'}
          </span>
        ) : null}
      </figcaption>
      <div className="bench-frame">{provide(state.render(), state.sample)}</div>
    </figure>
  );
}

export function Piece({ page }: { page: FoundBench }) {
  return (
    <section className="bench-piece" aria-label={page.title}>
      <h2>
        <a href={`#/bench/${page.id}`}>{page.title}</a>
      </h2>
      <div className="bench-states">
        {page.states.map((state) => (
          <State key={state.name} page={page} state={state} />
        ))}
      </div>
    </section>
  );
}

/**
 * `#/bench` lists the pieces, `#/bench/<id>` shows one in each state, `#/bench/all` shows every
 * piece, each state side by side in a frame as wide as it will really be.
 */
export default function Bench({ id }: { id?: string }) {
  if (id === 'all') {
    return (
      <div className="bench">
        <h1>
          <a href="#/bench">Bench</a>: every piece
        </h1>
        {benchPages.map((page) => (
          <Piece key={page.id} page={page} />
        ))}
      </div>
    );
  }
  const page = benchPages.find((p) => p.id === id);
  if (id && page) {
    return (
      <div className="bench">
        <h1>
          <a href="#/bench">Bench</a>
        </h1>
        <Piece page={page} />
      </div>
    );
  }
  return (
    <div className="bench">
      <h1>Bench</h1>
      <p>One piece at a time, in each of its states. Every piece brings its own page.</p>
      <ul className="bench-list">
        <li>
          <a href="#/bench/all">All pieces</a>
        </li>
        {benchPages.map((p) => (
          <li key={p.id}>
            <a href={`#/bench/${p.id}`}>{p.title}</a>
          </li>
        ))}
      </ul>
      <h2>Every screen</h2>
      <ul className="bench-list bench-routes">
        <li>
          <a href="#/">deck</a>
        </li>
        {SCREEN_NAMES.map((name) => (
          <li key={name}>
            <a href={`#/${name}`}>{name}</a>
          </li>
        ))}
      </ul>
      {id ? <p role="alert">No piece called "{id}".</p> : null}
    </div>
  );
}
