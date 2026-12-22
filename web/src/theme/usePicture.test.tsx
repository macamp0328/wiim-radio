import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePicture } from './usePicture';

function Square({ src }: { src: string }) {
  const { ready, failed, img } = usePicture(src);
  return (
    <div data-testid="square">
      {ready ? null : 'TC'}
      {failed ? null : <img src={src} alt="" data-ready={ready} {...img} />}
    </div>
  );
}

/** The page's one picture, whose decoding ends when the test says so. */
function draw(src = 'a.png') {
  let end = { done: () => {}, fail: () => {} };
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(
    () =>
      new Promise<void>((done, fail) => {
        end = { done, fail: () => fail(new Error('cannot be decoded')) };
      }),
  );
  const { rerender } = render(<Square src={src} />);
  const img = () => screen.getByTestId('square').querySelector('img');
  return {
    square: screen.getByTestId('square'),
    img,
    load: () => act(async () => void fireEvent.load(img() as HTMLImageElement)),
    decoded: () => act(async () => end.done()),
    broken: () => act(async () => end.fail()),
    change: (next: string) => rerender(<Square src={next} />),
  };
}

it('keeps the letters while a loaded picture is still being decoded', async () => {
  const { square, img, load, decoded } = draw();
  await load();
  expect(square).toHaveTextContent('TC');
  expect(img()).toHaveAttribute('data-ready', 'false');
  await decoded();
  expect(square).not.toHaveTextContent('TC');
  expect(img()).toHaveAttribute('data-ready', 'true');
});

it('is painted together with the change that takes the letters away', () => {
  expect(draw().img()).toHaveAttribute('decoding', 'sync');
});

it('keeps the letters for good when the picture cannot be decoded', async () => {
  const { square, img, load, broken } = draw();
  await load();
  await broken();
  expect(square).toHaveTextContent('TC');
  expect(img()).toBeNull();
});

it('takes no answer for the picture before this one', async () => {
  const { square, load, decoded, change } = draw();
  await load();
  change('b.png');
  await decoded();
  expect(square).toHaveTextContent('TC');
});
