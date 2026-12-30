import { closeTo } from '../../shell/useScreenNav';
import { ChevronIcon, Key } from '../../theme';
import { askAgain } from './seen';
import { ROW } from './words';

/** The row of More that brings the letter back (public site only): More closes, and it rises again. */
export function WelcomeRow() {
  return (
    <Key
      className="link-row"
      onClick={() => {
        askAgain();
        closeTo('#/');
      }}
    >
      <span className="link-row-icon">
        <LetterIcon />
      </span>
      <span className="link-row-text">
        <span className="link-row-title">{ROW.title}</span>
        <span className="link-row-sub">{ROW.sub}</span>
      </span>
      <span className="link-row-go">
        <ChevronIcon size={16} />
      </span>
    </Key>
  );
}

/** A written page, in the line of the icon set (theme/icons.tsx). */
function LetterIcon() {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="var(--icon, var(--ink))"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 3.5h14v17H5zM9 8.5q1.5-1.5 3 0t3 0M9 12.5h6M9 16.5h3" />
    </svg>
  );
}
