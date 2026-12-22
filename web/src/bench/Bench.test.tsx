import { render, screen } from '@testing-library/react';
import { createContext, useContext } from 'react';
import { describe, expect, it } from 'vitest';
import { useOnAir } from '../api';
import Bench, { Piece } from './Bench';
import { benchId, benchPages, type FoundBench } from './discover';
import { type BenchState, defineBench } from './types';

// Drawing every piece in every state takes about 1.5 s on a quiet Mac and 6 s or more when it is
// busy (#164), so that test gets a long limit of its own. The unknown-id check draws nothing big
// and keeps the usual limit, so a slow machine cannot fail it.
const EVERY_PIECE_MS = 30_000;

describe('bench discovery', () => {
  it('turns a file path into an id', () => {
    expect(benchId('../features/bottom-keys/bench.tsx')).toBe('bottom-keys');
    expect(benchId('../theme/bench.tsx')).toBe('theme');
    expect(benchId('../theme/keys/bench.tsx')).toBe('theme-keys');
  });

  it('finds the pages by itself, with no list to edit', () => {
    const ids = benchPages.map((p) => p.id);
    expect(ids).toContain('light');
    expect(ids).toContain('theme');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it(
    'shows every piece on #/bench/all',
    () => {
      render(<Bench id="all" />);
      for (const page of benchPages) {
        expect(screen.getByRole('region', { name: page.title })).toBeInTheDocument();
      }
    },
    EVERY_PIECE_MS,
  );

  it('says so for an unknown id', () => {
    render(<Bench id="nope" />);
    expect(screen.getByRole('alert')).toHaveTextContent('nope');
  });
});

const Data = createContext('none');
function Reads() {
  return <p>data: {useContext(Data)}</p>;
}

describe('bench states', () => {
  it('can wrap a piece in a provider, and name the sample set it is shown against', () => {
    const page: FoundBench = {
      ...defineBench({
        title: 'Reads data',
        provide: (children, sample) => (
          <Data.Provider value={sample ?? 'none'}>{children}</Data.Provider>
        ),
        states: [
          { name: 'Playing', sample: 'playing', render: () => <Reads /> },
          { name: 'Stopped', sample: 'stopped', render: () => <Reads /> },
          { name: 'Unwrapped', render: () => <Reads /> },
        ],
      }),
      id: 'reads',
      path: '../x/bench.tsx',
    };
    render(<Piece page={page} />);
    expect(screen.getAllByText(/^data:/).map((p) => p.textContent)).toEqual([
      'data: playing',
      'data: stopped',
      'data: none',
    ]);
    expect(screen.getByText('Playing').textContent).toContain('on sample: playing');
  });

  it('lets a state wrap itself, since render returns any node', () => {
    const page: FoundBench = {
      ...defineBench({
        title: 'Wraps itself',
        states: [
          {
            name: 'Own provider',
            render: () => (
              <Data.Provider value="mine">
                <Reads />
              </Data.Provider>
            ),
          },
        ],
      }),
      id: 'self',
      path: '../x/bench.tsx',
    };
    render(<Piece page={page} />);
    expect(screen.getByText('data: mine')).toBeInTheDocument();
  });

  it('draws each state in a frame as wide as it will really be', () => {
    const page: FoundBench = {
      ...defineBench({
        title: 'Widths',
        states: [
          { name: 'Phone', render: () => <i /> },
          { name: 'Wide', width: 'wide', render: () => <i /> },
          { name: 'Fit', width: 'fit', render: () => <i /> },
        ],
      }),
      id: 'widths',
      path: '../x/bench.tsx',
    };
    const { container } = render(<Piece page={page} />);
    expect(
      [...container.querySelectorAll('figure')].map((f) => f.getAttribute('data-width')),
    ).toEqual(['phone', 'wide', 'fit']);
  });

  it(
    'shows many states of many pieces at once on #/bench/all',
    () => {
      const { container } = render(<Bench id="all" />);
      const states = container.querySelectorAll('figure.bench-state');
      expect(states.length).toBeGreaterThan(benchPages.length);
    },
    EVERY_PIECE_MS,
  );
});

function Playing() {
  const { playing } = useOnAir();
  return <p>playing: {playing ? playing.name : 'nothing'}</p>;
}

describe('bench default provider', () => {
  const page = (states: BenchState[]): FoundBench => ({
    ...defineBench({ title: 'Sample sets', states }),
    id: 'sets',
    path: '../x/bench.tsx',
  });

  it('shows a state against the sample set it names, and the house when it names none', () => {
    render(
      <Piece
        page={page([
          { name: 'No sample', render: () => <Playing /> },
          { name: 'Stopped', sample: 'stopped', render: () => <Playing /> },
          { name: 'Phone', sample: 'phone', render: () => <Playing /> },
          { name: 'Typo', sample: 'nope', render: () => <Playing /> },
        ])}
      />,
    );
    const lines = screen.getAllByText(/^playing:/).map((p) => p.textContent);
    expect(lines[0]).toMatch(/^playing: (?!nothing)/);
    expect(lines[1]).toBe('playing: nothing');
    expect(lines[2]).toMatch(/^playing: (?!nothing)/);
    expect(lines[3]).toBe(lines[0]);
    expect(screen.getByText('Typo').textContent).toContain('not a sample set');
  });
});
