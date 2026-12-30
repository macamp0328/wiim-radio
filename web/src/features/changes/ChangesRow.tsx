import { LinkRow } from '../../theme';
import './changes.css';
import { unseen } from './seen';
import { ROW, TITLE, UNSEEN } from './words';

/** A sheet with lines on it, drawn like the theme's icons. */
function SheetIcon() {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="var(--ink)"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 3.5h9l5 5v12H5zM9 12.5h6M9 16.5h6" />
    </svg>
  );
}

/** The row in More. Its dot is there while something on the list is new to this device; opening the list takes it off. */
export function ChangesRow() {
  return (
    <LinkRow
      icon={
        <span className="changes-icon">
          <SheetIcon />
          {unseen() ? (
            <span className="changes-dot">
              <span className="visually-hidden">{UNSEEN} </span>
            </span>
          ) : null}
        </span>
      }
      title={TITLE}
      sub={ROW}
      href="#/changes"
    />
  );
}
