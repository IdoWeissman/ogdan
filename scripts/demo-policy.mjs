#!/usr/bin/env node
/**
 * An invented travel insurance policy as a PDF, to show filling in a private document from its file.
 * Its emergency phone has no label a rule could trust, so "Let AI read it" has something to find.
 *
 *   node scripts/demo-policy.mjs    # adds it to the demo trip as a document with only a file
 *
 * For the verify-ogdan journeys and by hand (API_URL, default http://localhost:4000): the seed can't
 * add it, because a test API keeps files in memory.
 */
import { pathToFileURL } from 'node:url';

const LINES = [
  'TRAVEL INSURANCE CERTIFICATE',
  'Insurer: Example Travel Cover',
  'Policy number: ETC-3051-2290',
  'Period of insurance: 26 December 2026 to 1 January 2027',
  'If you need help: +1 202 555 0143',
];

export function policyPdf(lines = LINES) {
  const content = `BT /F1 12 Tf 18 TL 50 780 Td ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

async function addToDemoTrip() {
  const api = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
  let token = '';
  const auth = () => (token ? { authorization: `Bearer ${token}` } : {});
  const gql = async (query, variables) => {
    const res = await fetch(`${api}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth() },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);
    return json.data;
  };
  token = (
    await gql('mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }', {
      i: { email: 'demo@nislope.app', password: 'nislope-demo' },
    })
  ).createMobileSession.token;
  const { trips } = await gql('{ trips { id name } }');
  const tripId = (trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0]).id;
  // A document needs a detail until it has a file.
  const save = (id, number) =>
    id
      ? gql(
          'mutation($id: ID!, $i: PrivateDocumentInput!) { updatePrivateDocument(id: $id, input: $i) { id } }',
          { id, i: { type: 'INSURANCE', number } },
        )
      : gql(
          'mutation($t: ID!, $i: PrivateDocumentInput!) { createPrivateDocument(tripId: $t, input: $i) { id } }',
          { t: tripId, i: { type: 'INSURANCE', number } },
        );
  const { id } = (await save(null, 'new')).createPrivateDocument;
  const body = new FormData();
  body.append('file', new Blob([policyPdf()], { type: 'application/pdf' }), 'policy.pdf');
  const res = await fetch(`${api}/api/documents/${id}/files`, {
    method: 'POST',
    headers: auth(),
    body,
  });
  if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`);
  await save(id, null);
  console.log('Added policy.pdf to the demo trip.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await addToDemoTrip();
