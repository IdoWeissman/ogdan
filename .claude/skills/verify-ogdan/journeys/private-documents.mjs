#!/usr/bin/env node
// Private documents: choose a type, fill it in from an insurance policy, check that nobody else on the trip can
// see it (the API as Maya), share it with her, switch back to private, then delete it. On the way:
// what an expired one says, Back asking before it drops what was typed, the calendar's years, the
// insurance on the Overview and a lost connection. Ends with the section and the form in Hebrew.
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

  await page.goto(`${s.base}/trips/${tripId}/overview`);
  const onOverview = page.getByRole('region', { name: 'Insurance' });
  await onOverview.scrollIntoViewIfNeeded();
  check(
    'who to call, on the Overview',
    await onOverview.getByRole('link', { name: 'Call +1 202 555 0143' }).getAttribute('href'),
    'tel:+12025550143',
  );
  await onOverview.getByText(/^Ends .*, before the trip does$/).waitFor();
  await s.shot('00-overview');
  const callAt = await onOverview.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const dayAt = await page
    .getByRole('heading', { name: 'Today', exact: true })
    .evaluate((el) => el.getBoundingClientRect().top + scrollY);
  check('the insurance comes before the day', callAt < dayAt, true);

  await page.goto(`${s.base}/trips/${tripId}/bookings`);
  const section = page.getByRole('region', { name: 'Private documents' });
  // On a phone the list is one row, so today's bookings stay on the first screen.
  const fold = section.getByRole('button', { name: /^\d+ documents/ });
  if (viewport === 'mobile') {
    await fold.waitFor();
    check('the list starts folded', await section.getByText('Example Travel Cover').isVisible(), false);
    const day = await page.locator('h2[id^="bk-day-"]').first().boundingBox();
    check('a booking day is on the first screen', day.y < 700, true);
    check('the warning says when it ends', await fold.getByText(/^Ends .*, before the trip does$/).count(), 1);
    await s.shot('01-folded');
    await fold.click();
  }
  await section.getByText('Example Travel Cover').waitFor();
  await section.getByText(/^Ends .*, before the trip does$/).filter({ visible: true }).waitFor();
  await s.shot('01-section');
  // Shared and not opened yet: new, until it is opened. The seed's stays opened after the first run.
  const isNew = async (type) =>
    (await s.gql('query($id: ID!) { trip(id: $id) { privateDocuments { type isMine isNew } } }', { id: tripId }))
      .trip.privateDocuments.find((d) => d.type === type && !d.isMine).isNew;
  const shared = section.getByRole('link', { name: /Shared by Maya/ });
  if (await isNew('INSURANCE')) {
    await shared.getByText('New', { exact: true }).waitFor();
    await shared.click();
    await page.getByRole('dialog', { name: 'Travel insurance' }).waitFor();
    await page.keyboard.press('Escape');
    await shared.getByText('New', { exact: true }).waitFor({ state: 'detached' });
    check('opening it takes New away', await isNew('INSURANCE'), false);
  }
  if (viewport === 'desktop') {
    const rows = section.getByRole('listitem');
    check('a wide screen starts with four', await rows.count(), 4);
    await section.getByRole('button', { name: 'Show all 6' }).click();
    check('and shows the rest', await rows.count(), 6);
    await section.getByText(/^Ends soon after the trip/).waitFor();
    await s.shot('01-all');
    await section.getByRole('button', { name: 'Show fewer' }).click();
  }

  await section.getByRole('button', { name: 'Add document' }).click();
  const form = page.getByRole('dialog', { name: 'Add document' });
  check('Save waits for something', await form.getByRole('button', { name: 'Save' }).isDisabled(), true);
  check('fields wait for a type', await form.getByLabel('Insurer').count(), 0);
  await s.shot('02-choose-type');
  // The seed has two more on a later trip: copied, and private again.
  await form.getByRole('button', { name: 'Use one from another trip' }).click();
  const reuse = page.getByRole('dialog', { name: 'Use one from another trip' });
  await s.shot('02-reuse');
  await page.goBack();
  await reuse.waitFor({ state: 'detached' });
  check(
    'Back closes it alone, and the focus stays in the form',
    await form.evaluate((el) => el.contains(document.activeElement) && !el.querySelector('[role=alertdialog]')),
    true,
  );
  await form.getByRole('button', { name: 'Use one from another trip' }).click();
  await reuse.getByRole('button', { name: /International driving permit/ }).click();
  await form.getByText(/^Copied from Tel Aviv weekend/).waitFor();
  check('the details are copied', await form.getByLabel('Name', { exact: true }).inputValue(), 'International driving permit');
  check('and only the owner sees them', await form.getByRole('radio', { name: 'Only me' }).isChecked(), true);
  await s.shot('02-reused');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await form.getByRole('button', { name: 'Discard' }).click();
  await form.waitFor({ state: 'detached' });
  await section.getByRole('button', { name: 'Add document' }).click();
  await form.getByRole('radio', { name: 'Travel insurance' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  check(
    'arrow keys choose a type',
    await form.getByRole('radio', { name: 'Visa or entry permit' }).isChecked(),
    true,
  );
  check('a visa asks for the embassy', await form.getByLabel('Embassy phone').count(), 1);

  // The policy names its insurer, number and dates; its phone has no label Ogdan trusts.
  await fillFromPolicy(page);
  const value = (label) => form.getByLabel(label, { exact: true }).inputValue();
  check('insurer from the file', await value('Insurer'), 'Example Travel Cover');
  check('number from the file', await value('Policy number'), 'ETC-3051-2290');
  check('no guess at the phone', await value('Emergency phone'), '');
  check('says what is missing', await form.getByText(/Couldn’t find: Emergency phone/).count(), 1);
  await s.shot('02-filled-in');
  const says = (label) =>
    form.getByLabel(label, { exact: true }).evaluate((el) =>
      (el.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' '),
    );
  check('the field says where it came from', /^Read from file/.test(await says('Policy number')), true);
  check('and what the file did not have', /^Not found in the file/.test(await says('Emergency phone')), true);
  await form.getByLabel('Emergency phone').scrollIntoViewIfNeeded();
  await s.shot('02-marks');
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

  // Another type never takes the insurer for a country, and choosing insurance again brings it back.
  await form.getByRole('radio', { name: 'Passport or ID' }).click();
  check('no insurer as a country', await value('Issuing country'), '');
  await form.getByText(/^Not saved with this type: Insurer/).waitFor();
  await s.shot('02-type-changed');
  check('nothing was looked for in a passport', await form.getByText('Not found in the file').count(), 0);
  await form.getByRole('radio', { name: 'Travel insurance' }).click();
  check('the insurer is back', await value('Insurer'), 'Example Travel Cover');

  await page.goBack();
  await s.shot('02-back-asks');
  await form.getByRole('button', { name: 'Keep editing' }).click();
  check('Back kept what was typed', await value('Insurer'), 'Example Travel Cover');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await s.shot('02-cancel-asks');
  await form.getByRole('button', { name: 'Keep editing' }).click();
  check('Cancel kept it too', await value('Insurer'), 'Example Travel Cover');

  // Last year, by its month and year: expired.
  const lastYear = String(new Date().getFullYear() - 1);
  await form.getByLabel('Valid from', { exact: true }).click();
  await page.getByRole('button', { name: 'Clear' }).click();
  await form.getByLabel('Valid until', { exact: true }).click();
  await page.getByRole('combobox', { name: /year/i }).click();
  await s.shot('02-years');
  check(
    'a year to come is in view',
    await page
      .getByRole('option', { name: String(new Date().getFullYear() + 2) })
      .evaluate((el) => {
        const list = el.parentElement.closest('[data-radix-select-viewport]').getBoundingClientRect();
        return el.getBoundingClientRect().bottom <= list.bottom + 1;
      }),
    true,
  );
  await page.getByRole('option', { name: lastYear }).click();
  await page.getByRole('combobox', { name: /month/i }).click();
  await page.getByRole('option', { name: 'April' }).click();
  await s.shot('02-month');
  await page.getByRole('button', { name: new RegExp(`April 9th, ${lastYear}`) }).click();
  await form.getByText(`Expired Apr 9, ${lastYear}`).waitFor();
  await form.getByText(`Expired Apr 9, ${lastYear}`).scrollIntoViewIfNeeded();
  await s.shot('02-expired');
  check(
    'the date is read out',
    await form.getByLabel('Valid until', { exact: true }).evaluate((el) =>
      el.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent).join(' '),
    ),
    new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(Number(lastYear), 3, 9)),
  );

  if (viewport === 'mobile') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await form.getByLabel('Valid until', { exact: true }).click();
    const days = page.getByRole('gridcell');
    await days.first().waitFor();
    const edges = await days.evaluateAll((cells) => {
      const boxes = cells.map((c) => c.getBoundingClientRect());
      return Math.min(...boxes.map((b) => b.left)) >= 0 && Math.max(...boxes.map((b) => b.right)) <= innerWidth;
    });
    await s.shot('02-calendar-200');
    check('the whole week fits with text at 200%', edges, true);
    await page.keyboard.press('Escape');
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
  }

  await form.getByLabel('Insurer').fill(`Cover ${number}`);
  await form.getByLabel('Policy number').fill(number);
  const phone = form.getByLabel('Emergency phone');
  await phone.fill('call my agent Dana');
  await phone.blur();
  await phone.scrollIntoViewIfNeeded();
  await s.shot('02-not-a-phone');
  check('words are no phone', await phone.getAttribute('aria-invalid'), 'true');
  await phone.fill('0501234567');
  await phone.blur();
  await form.getByText(/^No country code\. Start with/).waitFor();
  await s.shot('02-no-country-code');
  await phone.fill('+1 202 555 0100');
  await form.locator('input[type=file]').setInputFiles({
    name: 'policy.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a policy'),
  });
  await form.getByText(/^policy\.txt: Only PDF/).waitFor();
  check('a file it cannot store is left out', await form.getByRole('button', { name: 'Remove policy.txt' }).count(), 0);
  await form.getByText(/^policy\.txt: Only PDF/).scrollIntoViewIfNeeded();
  await s.shot('02-file-refused');
  const some = form.getByRole('radio', { name: 'Some people' });
  await some.scrollIntoViewIfNeeded();
  await some.click();
  await form.getByRole('button', { name: 'Maya' }).click();
  const message = form.getByText(/^policy\.txt: Only PDF/);
  const at = async () => (await message.boundingBox()).y;
  const before = await at();
  await form.getByRole('button', { name: 'Noa' }).click();
  check('the form stays where it is after a refused file', await at(), before);
  await form.getByRole('radio', { name: 'Only me' }).click();
  await form.getByRole('button', { name: 'Add a name or notes' }).click();
  await form.getByLabel('Name (optional)').fill('Family');
  await form.locator('input[type=file]').setInputFiles({
    name: 'policy.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await s.shot('02-form');
  await form.getByRole('radio', { name: 'Only me' }).scrollIntoViewIfNeeded();
  await s.shot('03-form-who-sees');
  await page.route('**/graphql', (route) => route.fulfill({ status: 503, body: '' }));
  await form.getByRole('button', { name: 'Save' }).click();
  await form.getByRole('alert').waitFor();
  await page.waitForTimeout(1000); // the refresh that follows fails too
  await s.shot('03-save-failed');
  check('a failed save keeps the form', await value('Policy number'), number);
  await page.unroute('**/graphql');
  await page.route('**/graphql', async (route) => {
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue().catch(() => undefined); // let through already, once unrouted
  });
  // Stored, but the answer is lost: saving again must not add a second one.
  await page.route('**/graphql', async (route) => {
    if (!route.request().postData()?.includes('CreatePrivateDocument')) return route.continue();
    await route.fetch();
    await route.fulfill({ status: 503, body: '' });
  });
  await form.getByRole('button', { name: 'Save' }).click();
  await form.getByRole('button', { name: 'Saving…' }).waitFor();
  await form.getByRole('alert').waitFor();
  await page.unroute('**/graphql');
  await page.route('**/graphql', async (route) => {
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue().catch(() => undefined);
  });
  await form.getByRole('button', { name: 'Save' }).click();
  await form.getByRole('button', { name: 'Saving…' }).waitFor();
  check('the fields are off while it saves', await form.getByLabel('Insurer').isDisabled(), true);
  await s.shot('03-saving');
  await form.waitFor({ state: 'detached' });
  await page.unroute('**/graphql');
  await page.waitForTimeout(400); // the new row is brought into view
  const row = await section.getByRole('link', { name: new RegExp(number) }).boundingBox();
  check('the new document is in view', row.y > 60 && row.y + row.height < page.viewportSize().height - 80, true);
  await s.shot('03-added');
  check(
    'saved once',
    (await s.gql(QUERY, { id: tripId })).trip.privateDocuments.filter((d) => d.number === number).length,
    1,
  );
  check('file saved', (await mine()).files[0].fileName, 'policy.pdf');
  check('Maya sees it while private', await mayaSees(), false);

  await section.getByRole('link', { name: new RegExp(number) }).click();
  const details = page.getByRole('dialog', { name: 'Travel insurance · Family', exact: true });
  await details.getByText('policy.pdf').waitFor();
  check('says it expired', await details.getByText(/^Expired Apr 9/).count(), 1);
  await s.shot('04-details');
  // The list already has the number: it shows while the files can't load.
  const files = (route) =>
    /"operationName":"PrivateDocument"/.test(route.request().postData() ?? '')
      ? route.fulfill({ status: 503, body: '' })
      : route.continue();
  await page.keyboard.press('Escape');
  await page.reload();
  await fold.or(section.getByRole('link')).first().waitFor();
  if (await fold.isVisible()) await fold.click();
  await page.route('**/graphql', files);
  await section.getByRole('link', { name: new RegExp(number) }).click();
  await details.getByText('We couldn’t load the files.').waitFor();
  check('the number shows without the files', await details.getByText(number, { exact: true }).count(), 1);
  await s.shot('04-files-failed');
  await page.unroute('**/graphql', files);
  await details.getByRole('button', { name: 'Try again' }).click();
  await details.getByText('policy.pdf').waitFor();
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
  const maya = edit.getByRole('button', { name: 'Maya' });
  const footer = await edit.getByRole('button', { name: 'Save' }).boundingBox();
  const names = await maya.boundingBox();
  check('the names are in view', names.y + names.height <= footer.y, true);
  await maya.click();
  await s.shot('05-share-with-some');
  await edit.getByRole('button', { name: 'Save' }).click();
  await details.getByText('You, Maya').waitFor();
  await page.getByText(/^Saved\. It’s now shared with .*Maya/).waitFor();
  await s.shot('05-shared');
  check('Maya sees it once shared', await mayaSees(), true);

  const change = details.getByRole('button', { name: 'Change who can see it' });
  await change.scrollIntoViewIfNeeded();
  await s.shot('05-change');
  await change.click();
  const who = page.getByRole('dialog', { name: 'Who can see it', exact: true });
  const chosen = who.getByRole('radio', { name: 'Some people' });
  await chosen.waitFor();
  const focused = (el) => el.evaluate((node) => node === document.activeElement);
  check('Change opens at who can see it', await focused(chosen), true);
  check('and shows nothing else', await who.getByRole('textbox').count(), 0);
  await s.shot('05-change-form');
  await who.getByRole('button', { name: 'Cancel' }).click();
  await change.waitFor();
  check('and comes back to Change', await focused(change), true);
  const editButton = details.getByRole('button', { name: 'Edit document' });
  await editButton.click();
  await edit.locator('input[type=file]').setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('not a PDF'),
  });
  await edit.getByText(/^broken\.pdf: This file is damaged/).waitFor();
  await s.shot('05-damaged');
  await edit.locator('input[type=file]').setInputFiles({
    name: 'receipt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  const uploads = (url) => /^\/api\/documents\/.*\/files$/.test(url.pathname);
  await page.route(uploads, (route) => route.fulfill({ status: 503, body: '' }));
  await edit.getByRole('button', { name: 'Save' }).click();
  await edit.getByText(/receipt\.pdf wasn’t: .*The people you chose can already see the details\.$/).waitFor();
  await s.shot('05-upload-failed');
  check('the details are stored, so it closes', await edit.getByRole('button', { name: 'Cancel' }).count(), 0);
  await page.unroute(uploads);
  // One that hangs can be stopped, and sent again.
  await page.route(uploads, () => undefined);
  await edit.getByRole('button', { name: 'Try again' }).click();
  await edit.getByRole('button', { name: 'Stop', exact: true }).click();
  await edit.getByText(/receipt\.pdf wasn’t: You stopped it/).waitFor();
  check('Stop hands the focus to Try again', await focused(edit.getByRole('button', { name: 'Try again' })), true);
  await page.unroute(uploads);
  await edit.getByRole('button', { name: 'Try again' }).click();
  await edit.waitFor({ state: 'detached' });
  check('the second try stored it', (await mine()).files.length, 2);

  // Back from an untouched form returns to the document, and to the button that opened it.
  await editButton.click();
  await edit.waitFor();
  await page.goBack();
  await editButton.waitFor();
  check('Back returns to the document', await focused(editButton), true);

  await editButton.click();
  await edit.getByRole('radio', { name: 'Only me' }).click();
  await edit.getByRole('button', { name: 'Save' }).click();
  await details.getByText('Only you', { exact: true }).waitFor();
  check('Maya sees it after switching back', await mayaSees(), false);

  // A form opened while Maya could see it, saved after that changed on another device.
  const share = (sharedWithAll) =>
    s.gql(
      'mutation($id: ID!, $i: PrivateDocumentInput!) { updatePrivateDocument(id: $id, input: $i) { id } }',
      { id: docId, i: { sharedWithAll } },
    );
  const docId = (await mine()).id;
  await share(true);
  await page.reload();
  await details.getByText('Everyone on the trip').waitFor();
  await details.getByRole('button', { name: 'Edit document' }).click();
  await edit.getByLabel('Insurer').fill(`Cover ${number} B`);
  await share(false);
  await edit.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Saved. Only you can see it now.').waitFor();
  check('an old form does not share it again', await mayaSees(), false);
  await details.getByRole('button', { name: 'Edit document' }).click();
  await edit.getByLabel('Insurer').fill(`Cover ${number}`);
  await edit.getByRole('button', { name: 'Save' }).click();
  await edit.waitFor({ state: 'detached' });

  // Only the bookings fail: the insurance is still there.
  await page.route('**/graphql', (route) =>
    /query Bookings\b/.test(route.request().postData() ?? '')
      ? route.fulfill({ status: 503, body: '' })
      : route.continue(),
  );
  await page.reload();
  await details.getByText(number, { exact: true }).waitFor();
  await page.getByText('We couldn\'t load the bookings.').waitFor();
  await s.shot('05-only-bookings-fail');
  await page.unroute('**/graphql');

  await details.getByRole('button', { name: 'Delete document' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete Travel insurance · Family?' });
  check('says what goes', await confirm.getByText(/details and 2 files are deleted/).count(), 1);
  await s.shot('06-delete');
  await page.goBack();
  await confirm.waitFor({ state: 'detached' });
  check('Back closes the question alone', await details.isVisible(), true);
  await details.getByRole('button', { name: 'Delete document' }).click();
  await page.route('**/graphql', (route) => route.fulfill({ status: 503, body: '' }));
  await confirm.getByRole('button', { name: 'Delete document' }).click();
  await confirm.getByRole('alert').waitFor();
  check(
    'a failed delete keeps the focus',
    await page.evaluate(() => document.activeElement?.textContent),
    'Delete document',
  );
  await page.unroute('**/graphql');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await details.getByRole('button', { name: 'Delete document' }).click();
  check('an old error is gone', await confirm.getByRole('alert').count(), 0);
  await page.route('**/graphql', async (route) => {
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue().catch(() => undefined);
  });
  await confirm.getByRole('button', { name: 'Delete document' }).click();
  await confirm.getByRole('button', { name: 'Deleting…' }).waitFor();
  check('Cancel waits', await confirm.getByRole('button', { name: 'Cancel' }).isDisabled(), true);
  await page.goBack().catch(() => undefined);
  check('and so does Back', await confirm.getByRole('button', { name: 'Deleting…' }).count(), 1);
  await s.shot('06-deleting');
  await details.waitFor({ state: 'detached' });
  await page.unroute('**/graphql');
  check('deleted', (await mine()) === undefined, true);
  await page.waitForTimeout(400); // the list takes the focus once the row is gone
  check(
    'the focus goes to the section',
    await page.evaluate(() => document.activeElement?.id),
    'private-documents',
  );

  // No answer from the API is a connection to retry, not a session that ended.
  await page.route('**/graphql', (route) => route.fulfill({ status: 503, body: '' }));
  await page.reload();
  await page.getByText(/^Couldn't reach Ogdan/).waitFor();
  await s.shot('06-offline');
  await page.unroute('**/graphql');
  await page.getByRole('button', { name: 'Try again' }).click();
  if (viewport === 'mobile') await fold.click();
  await section.getByText('Example Travel Cover').waitFor();

  await page.goto(`${s.base}/trips/${tripId}/overview?lang=he`);
  await page.getByRole('region', { name: 'ביטוח' }).scrollIntoViewIfNeeded();
  await s.shot('07-hebrew-overview');
  await page.goto(`${s.base}/trips/${tripId}/bookings?lang=he`);
  const hebrew = page.getByRole('region', { name: 'מסמכים פרטיים' });
  if (viewport === 'mobile') {
    await hebrew.getByRole('button', { name: /מסמכים/ }).last().waitFor();
    await s.shot('07-hebrew-folded');
    await hebrew.getByRole('button', { name: /^\d+ מסמכים/ }).click();
  }
  await hebrew.getByText('Example Travel Cover').waitFor();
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
// The lost connection above is on purpose, and the browser reports it.
if (problems.some((p) => !/status of 503/.test(p))) verdict = 'fail';
console.log(verdict === 'pass' ? 'PASS' : 'FAIL', dir, problems);
process.exit(verdict === 'pass' ? 0 : 1);
