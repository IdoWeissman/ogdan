#!/usr/bin/env node
// Private documents: choose a type, fill it in from an insurance policy, check that nobody else on the trip can
// see it (the API as Maya), share it with her, switch back to private, then delete it. Ends with
// the section and the form in Hebrew.
// Usage: node .claude/skills/verify-ogdan/journeys/private-documents.mjs [mobile|desktop]
import { fillFromPolicy } from '../../../../scripts/qa-lib.mjs';
import { openSession } from '../scripts/session.mjs';

const viewport = process.argv[2] ?? 'desktop';
const s = await openSession({ run: 'private-documents', viewport });
const { page } = s;
const number = `VF-${String(Date.now()).slice(-6)}${viewport[0]}`;
const QUERY = `query($id: ID!) { trip(id: $id) { privateDocuments {
  id number isMine sharedWithAll sharedWith { name } files { fileName } } } }`;

/** The API as another member of the trip, with a phone session of her own. */
const api = 'http://localhost:4000/graphql';
const post = async (query, variables, token) =>
  (
    await fetch(api, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, variables }),
    })
  ).json();

let verdict = 'fail';
let tripId;
const mine = async () =>
  (await s.gql(QUERY, { id: tripId })).trip.privateDocuments.find((d) => d.number === number);
try {
  const { trips } = await s.gql('{ trips { id name } }');
  tripId = trips.find((t) => t.name.startsWith('Lisbon')).id;
  const { data } = await post(
    'mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }',
    { i: { email: 'maya@nislope.app', password: 'nislope-demo' } },
  );
  const mayaSees = async () => {
    const res = await post(QUERY, { id: tripId }, data.createMobileSession.token);
    return res.data.trip.privateDocuments.some((d) => d.number === number);
  };
  const check = (what, got, want) => {
    s.note(what, got);
    if (got !== want) throw new Error(`${what}: ${got}, expected ${want}`);
  };

  await page.goto(`${s.base}/trips/${tripId}/bookings`);
  const section = page.getByRole('region', { name: 'Private documents' });
  await section.getByText('Example Travel Cover').waitFor();
  await s.shot('01-section');

  await section.getByRole('button', { name: 'Add document' }).click();
  const form = page.getByRole('dialog', { name: 'Add document' });
  check('Save waits for something', await form.getByRole('button', { name: 'Save' }).isDisabled(), true);
  check('fields wait for a type', await form.getByLabel('Insurer').count(), 0);
  await s.shot('02-choose-type');
  await form.getByRole('radio', { name: 'Visa or entry permit' }).click();
  check('a visa asks for the embassy', await form.getByLabel('Embassy phone').count(), 1);

  // The policy names its insurer, number and dates; its phone has no label Ogdan trusts.
  await fillFromPolicy(page);
  const value = (label) => form.getByLabel(label, { exact: true }).inputValue();
  check('insurer from the file', await value('Insurer'), 'Example Travel Cover');
  check('number from the file', await value('Policy number'), 'ETC-3051-2290');
  check('no guess at the phone', await value('Emergency phone'), '');
  check('says what is missing', await form.getByText(/Couldn’t find: Emergency phone/).count(), 1);
  await s.shot('02-filled-in');
  const askAi = form.getByRole('button', { name: 'Let AI read it' });
  if (await askAi.count()) {
    // With ASSISTANT_DRIVER=demo (or a key): only after agreeing.
    await askAi.click();
    const agree = page.getByRole('dialog', { name: 'Let AI read this file?' });
    await s.shot('02-ask-ai');
    await agree.getByRole('button', { name: 'Cancel' }).click();
    check('cancelling sends nothing', await value('Emergency phone'), '');
    await askAi.click();
    await agree.getByRole('button', { name: 'Send to AI' }).click();
    await form.getByText('Filled in: Emergency phone', { exact: false }).waitFor();
    check('phone from the AI', await value('Emergency phone'), '+1 202 555 0143');
  }
  await form.getByRole('button', { name: 'Remove policy.pdf' }).click();

  await form.getByLabel('Insurer').fill(`Cover ${number}`);
  await form.getByLabel('Policy number').fill(number);
  await form.getByLabel('Emergency phone').fill('+1 202 555 0100');
  await form.locator('input[type=file]').setInputFiles({
    name: 'policy.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await s.shot('02-form');
  await form.getByRole('radio', { name: 'Only me' }).scrollIntoViewIfNeeded();
  await s.shot('03-form-who-sees');
  await form.getByRole('button', { name: 'Save' }).click();
  await form.waitFor({ state: 'detached' });
  check('file saved', (await mine()).files[0].fileName, 'policy.pdf');
  check('Maya sees it while private', await mayaSees(), false);

  await section.getByRole('link', { name: new RegExp(number) }).click();
  const details = page.getByRole('dialog', { name: 'Travel insurance' });
  await details.getByText('policy.pdf').waitFor();
  await s.shot('04-details');
  check(
    'call link',
    await details.getByRole('link', { name: /^Call/ }).getAttribute('href'),
    'tel:+12025550100',
  );

  const href = await details.getByRole('link', { name: /policy\.pdf/ }).getAttribute('href');
  const opened = await fetch(href);
  check('the file opens', opened.status, 200);
  check('as it was uploaded', await opened.text(), '%PDF-1.4\n%%EOF');

  await details.getByRole('button', { name: 'Edit document' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit document' });
  await edit.getByRole('radio', { name: 'Some people' }).click();
  check('Save waits for a person', await edit.getByRole('button', { name: 'Save' }).isDisabled(), true);
  await edit.getByRole('button', { name: 'Maya' }).click();
  await s.shot('05-share-with-some');
  await edit.getByRole('button', { name: 'Save' }).click();
  await details.getByText('You, Maya').waitFor();
  check('Maya sees it once shared', await mayaSees(), true);

  await details.getByRole('button', { name: 'Edit document' }).click();
  await edit.getByRole('radio', { name: 'Only me' }).click();
  await edit.getByRole('button', { name: 'Save' }).click();
  await details.getByText('Only you', { exact: true }).waitFor();
  check('Maya sees it after switching back', await mayaSees(), false);

  await details.getByRole('button', { name: 'Delete document' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete this document?' });
  await s.shot('06-delete');
  await confirm.getByRole('button', { name: 'Delete document' }).click();
  await details.waitFor({ state: 'detached' });
  check('deleted', (await mine()) === undefined, true);

  await page.goto(`${s.base}/trips/${tripId}/bookings?lang=he`);
  await page.getByRole('region', { name: 'מסמכים פרטיים' }).getByText('Example Travel Cover').waitFor();
  check('right to left', await page.evaluate(() => document.documentElement.dir), 'rtl');
  await s.shot('07-hebrew');
  await page.getByRole('link', { name: /Example Travel Cover/ }).click();
  await page.getByRole('dialog', { name: 'ביטוח נסיעות' }).getByText('ETC-2047-7781').waitFor();
  await s.shot('08-hebrew-details');
  await page.getByRole('button', { name: 'עריכת המסמך' }).click();
  await page.getByRole('dialog', { name: 'עריכת המסמך' }).waitFor();
  await s.shot('09-hebrew-form');
  verdict = 'pass';
} catch (err) {
  s.note('error', String(err));
  await s.shot('99-failed').catch(() => undefined);
  console.error(err);
} finally {
  const left = tripId && (await mine().catch(() => null));
  if (left) await s.gql('mutation($id: ID!) { deletePrivateDocument(id: $id) }', { id: left.id });
}
const { dir, problems } = await s.close(verdict);
if (problems.length) verdict = 'fail';
console.log(verdict === 'pass' ? 'PASS' : 'FAIL', dir, problems);
process.exit(verdict === 'pass' ? 0 : 1);
