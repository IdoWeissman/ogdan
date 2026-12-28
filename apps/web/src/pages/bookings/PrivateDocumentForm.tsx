import { useApolloClient, useMutation } from '@apollo/client/react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { FileChip } from '../../components/Bits';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { DateInputField, TextAreaField, TextField } from '../../components/Fields';
import { AlertIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { Segmented } from '../../components/Segmented';
import { useToast } from '../../components/Toast';
import { ACCEPT, fileSize } from '../../lib/bookings';
import { isDemoAccount } from '../../lib/demo';
import {
  documentFormFrom,
  documentProblem,
  DOCUMENT_TYPES,
  newDocument,
  toDocumentInput,
  uploadDocumentFile,
  type Audience,
  type DocumentFormState,
} from '../../lib/documents';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import { useTrip } from '../../lib/trip';
import {
  CreatePrivateDocumentDocument,
  DeletePrivateDocumentFileDocument,
  UpdatePrivateDocumentDocument,
  type PrivateDocumentFull,
} from './documentQueries';

type KeptFile = Pick<
  PrivateDocumentFull['files'][number],
  'id' | 'fileName' | 'mimeType' | 'sizeBytes'
>;

/** Add or edit a private document — rules §2 · 08. Nothing is uploaded or removed before Save. */
export function PrivateDocumentForm({
  document: existing,
  onClose,
  onSaved,
}: {
  document?: PrivateDocumentFull;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { trip, viewerId } = useTrip();
  const msgs = useMessages();
  const t = msgs.documents;
  const client = useApolloClient();
  const toast = useToast();
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [from] = useState(() => (existing ? documentFormFrom(existing) : newDocument('INSURANCE')));
  const [f, setForm] = useState<DocumentFormState>(from);
  const [kept, setKept] = useState<KeptFile[]>(existing?.files ?? []);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<File[]>([]);
  /** Set once the details are saved, so trying a failed file again doesn't add a second document. */
  const [savedId, setSavedId] = useState(existing?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [create] = useMutation(CreatePrivateDocumentDocument);
  const [update] = useMutation(UpdatePrivateDocumentDocument);
  const [deleteFile] = useMutation(DeletePrivateDocumentFileDocument);

  const words = t.types[f.type];
  const fields = DOCUMENT_TYPES[f.type].fields;
  const set = <K extends keyof DocumentFormState>(key: K, value: DocumentFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const others = trip.members.map((m) => m.user).filter((u) => u.id !== viewerId);
  const email = trip.members.find((m) => m.user.id === viewerId)?.user.email ?? '';
  const problem = documentProblem(f, kept.length + added.length);
  const dirty = f !== from || added.length > 0 || removed.length > 0;
  const audiences: Audience[] = others.length ? ['ME', 'SOME', 'ALL'] : ['ME', 'ALL'];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (problem || saving) return;
    setSaving(true);
    setError(null);
    try {
      const input = toDocumentInput(f);
      let id = savedId;
      if (id) await update({ variables: { id, input } });
      else {
        const { data } = await create({ variables: { tripId: trip.id, input } });
        id = data!.createPrivateDocument.id;
        setSavedId(id);
      }
      for (const fileId of removed) {
        await deleteFile({ variables: { id: fileId } });
        setRemoved((prev) => prev.filter((x) => x !== fileId));
      }
      for (const file of added) {
        let fileId: string;
        try {
          fileId = await uploadDocumentFile(id, file);
        } catch (err) {
          setError(t.fileFailed(file.name, messageFromError(err)));
          return;
        }
        setAdded((prev) => prev.filter((x) => x !== file));
        // Still listed (and removable) if a later file fails and the form stays open.
        setKept((prev) => [
          ...prev,
          { id: fileId, fileName: file.name, mimeType: file.type, sizeBytes: file.size },
        ]);
      }
      onSaved();
      toast(existing ? t.updated : f.audience === 'ME' ? t.added : t.addedShared);
    } catch (err) {
      setError(messageFromError(err, t.saveFailed));
    } finally {
      setSaving(false);
      await client.refetchQueries({ include: 'active' }).catch(() => undefined);
    }
  }

  const fileRow = (key: string, name: string, mimeType: string, size: number, drop: () => void) => (
    <li key={key} className="flex min-h-14 items-center gap-3">
      <FileChip name={name} mimeType={mimeType} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">
          <bdi>{name}</bdi>
        </span>
        <span className="text-xs text-ink-muted">{fileSize(size)}</span>
      </span>
      <button
        type="button"
        aria-label={t.removeFile(name)}
        onClick={drop}
        className="flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-negative-ink"
      >
        <TrashIcon size={16} />
      </button>
    </li>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={existing ? words.edit : words.add}
      wide
      dirty={dirty && !saving}
      footer={
        <>
          <p id={`${formId}-why`} className="me-auto text-[13px] text-ink-muted max-sm:w-full">
            {problem === 'empty'
              ? words.needsSomething
              : problem === 'people'
                ? t.choosePeople
                : problem === 'dates'
                  ? t.datesBackwards
                  : null}
          </p>
          <Button variant="secondary" onClick={onClose}>
            {msgs.common.cancel}
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={!!problem || saving}
            aria-describedby={`${formId}-why`}
          >
            {saving ? msgs.common.saving : t.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} className="flex flex-col gap-5">
        {isDemoAccount(email) && (
          <p className="flex gap-3 rounded-card border border-attention bg-tint-orange px-4 py-3 text-sm">
            <AlertIcon size={20} className="shrink-0 text-attention-ink" />
            {t.demo}
          </p>
        )}
        {fields.includes('issuer') && (
          <TextField
            label={words.issuer}
            placeholder={words.issuerPlaceholder}
            value={f.issuer}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => set('issuer', e.target.value)}
          />
        )}
        {fields.includes('number') && (
          <TextField
            label={words.number}
            value={f.number}
            maxLength={200}
            autoComplete="off"
            dir="ltr"
            className="font-mono rtl:text-right"
            onChange={(e) => set('number', e.target.value)}
          />
        )}
        {fields.includes('phone') && (
          <TextField
            label={words.phone}
            hint={words.phoneHint}
            type="tel"
            value={f.phone}
            maxLength={200}
            autoComplete="off"
            dir="ltr"
            className="rtl:text-right"
            onChange={(e) => set('phone', e.target.value)}
          />
        )}
        {fields.includes('validity') && (
          <div className="grid gap-5 sm:grid-cols-2">
            <DateInputField
              label={t.validFrom}
              value={f.validFrom}
              onChange={(v) => set('validFrom', v)}
            />
            <DateInputField
              label={t.validUntil}
              value={f.validUntil}
              min={f.validFrom || undefined}
              error={problem === 'dates' ? t.datesBackwards : null}
              onChange={(v) => set('validUntil', v)}
            />
          </div>
        )}
        {fields.includes('notes') && (
          <TextAreaField
            label={t.notes}
            placeholder={words.notesPlaceholder}
            rows={3}
            maxLength={2000}
            value={f.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}

        <div className="flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold">{t.files}</h3>
          {kept.length + added.length > 0 && (
            <ul className="flex flex-col">
              {kept.map((x) =>
                fileRow(x.id, x.fileName, x.mimeType, x.sizeBytes, () => {
                  setKept((prev) => prev.filter((y) => y.id !== x.id));
                  setRemoved((prev) => [...prev, x.id]);
                }),
              )}
              {added.map((x, i) =>
                fileRow(`new-${i}`, x.name, x.type, x.size, () =>
                  setAdded((prev) => prev.filter((y) => y !== x)),
                ),
              )}
            </ul>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex min-h-12 items-center justify-center gap-2 rounded-card border-[1.5px] border-dashed border-border-input text-sm font-semibold text-ink-secondary hover:bg-surface-muted"
          >
            <PlusIcon size={16} />
            {words.attach}
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ACCEPT}
            aria-label={words.attach}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              // Copy first: clearing the input below empties the live FileList.
              const picked = [...(e.target.files ?? [])];
              setAdded((prev) => [...prev, ...picked]);
              e.target.value = '';
            }}
          />
          <p className="text-[13px] text-ink-muted">{t.notRead}</p>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t.whoSees}</h3>
          <Segmented
            kind="radio"
            label={t.whoSees}
            value={f.audience}
            onChange={(v) => set('audience', v)}
            options={audiences.map((value) => ({ value, label: t.audience[value] }))}
          />
          {f.audience === 'SOME' && (
            <div role="group" aria-label={t.choosePeople} className="flex flex-wrap gap-1.5">
              {others.map((u) => {
                const on = f.sharedWithIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set(
                        'sharedWithIds',
                        on
                          ? f.sharedWithIds.filter((id) => id !== u.id)
                          : [...f.sharedWithIds, u.id],
                      )
                    }
                    className={`min-h-11 rounded-full border px-3.5 text-[13px] font-semibold ${on ? 'border-sign bg-sign text-white' : 'border-border-input bg-surface text-ink hover:bg-surface-muted'}`}
                  >
                    <bdi>{u.name}</bdi>
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-[13px] text-ink-muted">
            {f.audience === 'SOME' ? words.peopleHint : t.audienceHint[f.audience]}
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
