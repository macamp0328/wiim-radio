import { Stub } from '../../theme';

// Stub from #63. The session that builds this piece (#76) replaces the files in this folder.
export default function More() {
  return <Stub name="more" issue="#76" />;
}

// The More key in the header, top right (slot "more-key"). It is a link to #/more. The shell mounts
// it by this fixed name; #76 draws it with <KeyLink depth="low" href="#/more"> and keeps the name.
export function MoreKey() {
  return <Stub name="more-key" issue="#76" compact />;
}
