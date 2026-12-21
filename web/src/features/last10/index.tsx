import { Stub } from '../../theme';

// Stub from #63. The session that builds this piece (#74) replaces the files in this folder.
// `slot` is the station's slot from #/last10/<slot>; without it, the playing station's.
export default function Last10({ slot }: { slot?: string }) {
  return <Stub name={slot ? `last10 (slot ${slot})` : 'last10'} issue="#74" />;
}
