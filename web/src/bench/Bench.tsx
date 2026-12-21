import { benchPages, type FoundBench } from './discover';
import './bench.css';

function Piece({ page }: { page: FoundBench }) {
  return (
    <section className="bench-piece" aria-label={page.title}>
      <h2>
        <a href={`#/bench/${page.id}`}>{page.title}</a>
      </h2>
      {page.states.map((state) => (
        <figure className="bench-state" key={state.name}>
          <figcaption>{state.name}</figcaption>
          {state.render()}
        </figure>
      ))}
    </section>
  );
}

/** `#/bench` lists the pieces, `#/bench/<id>` shows one in each state, `#/bench/all` shows every piece. */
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
      {id ? <p role="alert">No piece called "{id}".</p> : null}
    </div>
  );
}
