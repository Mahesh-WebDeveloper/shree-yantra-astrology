import { strToU8, zipSync } from 'fflate';

export const parts = [
  ['architect', 'Architect review', 'आर्किटेक्ट की समीक्षा'],
  ['structure', 'Structural drawings', 'स्ट्रक्चरल ड्रॉइंग'],
  ['services', 'Water and electrical plans', 'पानी और बिजली के नक्शे'],
  ['approvals', 'Site approvals', 'स्थानीय स्वीकृतियाँ'],
] as const;
export type Part = (typeof parts)[number][0];
export const packetLimit = 12 * 1024 * 1024;
export function packet(pdf: Uint8Array, dxf: string, documents: Partial<Record<Part, Uint8Array>>) {
  const files: Record<string, Uint8Array> = {
    'Concept/Plan.pdf': pdf,
    'Concept/Sketch-feet.dxf': strToU8(dxf),
  };
  const rows = [
    'SHREE YANTRA / DESIGN REVIEW',
    '',
    'Concept drawings are unverified and must not be used for construction.',
    'Supplied PDFs are separate, unchecked attachments. Check signatures, site details, revision and approvals directly with the responsible professionals before use.',
    '',
    'Submitted documents',
  ];
  let total = 0;
  for (const [key, label] of parts) {
    const file = documents[key];
    rows.push(label + ' - ' + (file ? 'attached, unverified' : 'missing'));
    if (!file) continue;
    total += file.length;
    if (total > packetLimit || String.fromCharCode(...file.subarray(0, 5)) !== '%PDF-')
      throw Error('Invalid PDF attachment');
    files['Supplied/' + key + '.pdf'] = file;
  }
  files['READ-ME.txt'] = strToU8(rows.join('\r\n'));
  return zipSync(files, { level: 0 });
}
