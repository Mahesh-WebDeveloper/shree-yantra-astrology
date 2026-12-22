import type { Level, Zone, Edit, Brief } from './homePlanner';
import { editLevel, movable, sector } from './homePlanner';

const words: Partial<Record<Zone, RegExp>> = {
  masterBedroom: /master|मुख्य शयन|मास्टर/i,
  bedroom: /bed\s*room|बेड\s*रूम|शयनकक्ष/i,
  livingRoom: /drawing|बैठक|लिविंग|living|hall/i,
  kitchen: /रसोई|किचन|kitchen|rasoi/i,
  studyRoom: /study|office|पढ़ाई|अध्ययन|ऑफिस/i,
  pujaRoom: /पूजा|मंदिर|puja|pooja|mandir/i,
  toilet: /bath|wc|बाथ|शौच|toilet/i,
};
export function interpret(text: string, floor: Level, selected: number): Edit | null {
  const s = text
    .toLowerCase()
    .replace(/master\s*bedroom|मास्टर\s*बेडरूम/g, 'master')
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
  if (
    /\b(not|never|don't|stairs?|parking|gate|passage|meters?|metres?|inches)\b|नहीं|मत |सीढ़|पार्किंग|मुख्य गेट|मीटर|इंच/.test(
      s,
    )
  )
    return null;
  const found = Object.entries(words)
    .filter(([, re]) => re!.test(s))
    .map(([k]) => k);
  const targets = found.map((k) => {
    const ids = floor.rooms.map((r, i) => (r.kind === k ? i : -1)).filter((i) => i >= 0);
    return ids.includes(selected) ? selected : ids.length === 1 ? ids[0] : -1;
  });
  if (targets.includes(-1) || targets.length > 2) return null;
  if (targets.length === 2 && /swap|switch|exchange|बदल|अदला|badal|जगह|शिफ्ट/i.test(s))
    return { from: targets[0], to: targets[1] };
  const from = targets[0] ?? selected;
  if (targets.length > 1 || !floor.rooms[from] || !movable(floor.rooms[from])) return null;
  const delta = /bigger|larger|grow|increase|expand|बड़|बढ़|bada|badha|badi/.test(s)
    ? 1
    : /smaller|shrink|reduce|छोट|कम कर|chota|ghata/.test(s)
      ? -1
      : 0;
  const amount = s.match(/\d+(?:\.\d+)?/)?.[0];
  return delta ? { from, delta: delta * (amount ? Number(amount) : 1) } : null;
}

// The hosted Vastu guide only sees a bounded menu of valid changes.
// Never evaluate generated code or accept model-supplied dimensions.
export function suggestions(b: Brief, floor: Level) {
  const options: { label: string; floor: Level }[] = [];
  floor.rooms.forEach((r, from) => {
    if (!movable(r)) return;
    const name = `${r.kind} #${from + 1} ${sector(b, r)}`;
    for (const delta of [-1, 1]) {
      const changed = editLevel(b, floor, { from, delta });
      if (changed) options.push({ label: `${name} ${delta > 0 ? '+1' : '-1'} ft`, floor: changed });
    }
    for (let to = from + 1; to < floor.rooms.length; to++) {
      const changed = editLevel(b, floor, { from, to });
      const t = floor.rooms[to];
      if (changed)
        options.push({ label: `Swap ${name} with ${t.kind} #${to + 1} ${sector(b, t)}`, floor: changed });
    }
  });
  return options;
}
