import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { getDocumentAsync } from 'expo-document-picker';
import { shareAsync } from 'expo-sharing';
import * as Print from 'expo-print';
import { packet, parts, packetLimit } from '../lib/planPacket';
import type { Part } from '../lib/planPacket';
import { Choice, Copy, Row } from './InsightPanel';

type Attachment = { file: File; name: string };
export function PlanPacket({
  hi,
  html,
  dxf,
  disabled,
}: {
  hi: boolean;
  html: () => string;
  dxf: () => string;
  disabled: boolean;
}) {
  const l = (en: string, h: string) => (hi ? h : en);
  const [docs, setDocs] = useState<Partial<Record<Part, Attachment>>>({});
  const [busy, setBusy] = useState(false);
  const [expanded, toggle] = useState(false);
  const count = Object.keys(docs).length;
  async function pick(k: Part) {
    setBusy(true);
    try {
      const result = await getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0],
        file = new File(asset.uri);
      const sum = Object.values(docs).reduce((total, doc) => total + doc.file.size, file.size);
      if (!file.size || sum > packetLimit) throw Error('size');
      setDocs({ ...docs, [k]: { file, name: asset.name } });
    } catch {
      Alert.alert(l('Select PDFs up to 12 MB in total', 'सभी PDF मिलाकर 12 MB तक चुनें'));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      const out = await Print.printToFileAsync({ html: html(), width: 595, height: 842 });
      const loaded: Partial<Record<Part, Uint8Array>> = {};
      for (const [key] of parts) {
        const attachment = docs[key];
        if (attachment) loaded[key] = await attachment.file.bytes();
      }
      const zip = new File(Paths.cache, 'Shree-Yantra-Review-' + Date.now() + '.zip');
      zip.write(packet(await new File(out.uri).bytes(), dxf(), loaded));
      await shareAsync(zip.uri, { mimeType: 'application/zip' });
    } catch {
      Alert.alert(l('Could not prepare ZIP. Check your PDFs.', 'ZIP नहीं बनी। अपनी PDF जाँचें।'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Choice
        label={l('Review package · ZIP', 'समीक्षा पैकेज · ZIP')}
        active={expanded}
        disabled={busy}
        onPress={() => toggle(!expanded)}
      />
      {expanded && (
        <>
          <Copy>
            {l(
              'Includes the plan PDF, DXF and document list. Optionally add PDFs returned by your architect or engineer. Changing the design or closing this panel clears the selection.',
              'नक्शा PDF, DXF और दस्तावेज़ सूची साथ मिलेंगे। आर्किटेक्ट या इंजीनियर से मिली PDF भी जोड़ सकते हैं। डिज़ाइन बदलने या समीक्षा बंद करने पर चयन हटेगा।',
            )}
          </Copy>
          {parts.map(([key, en, h]) => (
            <View key={key} style={{ gap: 3 }}>
              <Row>
                <Choice
                  label={(docs[key] ? '−  ' : '+  ') + l(en, h)}
                  active={!!docs[key]}
                  disabled={busy}
                  onPress={() => {
                    if (!docs[key]) return pick(key);
                    const remaining = { ...docs };
                    delete remaining[key];
                    setDocs(remaining);
                  }}
                />
              </Row>
              {docs[key] && <Copy>{docs[key]?.name}</Copy>}
            </View>
          ))}
          <Copy>
            {count}/4 ·{' '}
            {l(
              'Up to 12 MB in total. Attachments will be shared together. The app does not verify signatures or approvals.',
              'कुल 12 MB तक। चुनी हुई फ़ाइलें साथ शेयर होंगी। ऐप हस्ताक्षर या मंज़ूरी सत्यापित नहीं करता।',
            )}
          </Copy>
          <Choice
            active
            disabled={busy || disabled}
            label={busy ? '…' : l('Share ZIP', 'ZIP शेयर करें')}
            onPress={save}
          />
        </>
      )}
    </View>
  );
}
