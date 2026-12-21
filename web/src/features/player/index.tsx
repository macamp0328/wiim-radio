import { Stub } from '../../theme';

// Stub from #63. The session that builds this piece (#72) replaces the files in this folder.
// The default export is mounted on the deck out of sight (the This phone audio lives here).
export default function Player() {
  return <Stub name="player" issue="#72" />;
}

// The House or This phone switch in the header, top right (slot "player-switch"). The shell mounts
// it by this fixed name; #72 draws it and keeps the name.
export function PlayerSwitch() {
  return <Stub name="player-switch" issue="#72" compact />;
}
