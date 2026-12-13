import { useMemo, useState } from 'react';
import { CheckCircle, CheckSquare, XCircle } from 'react-feather';
import { errorMessage } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { ROOM_LABEL, type ChangeRequest, type ChangeStatus, type Reference } from '../../api/types';
import { ChangeDiff, StatusBadge } from '../../components/shared';
import { Button, EmptyState, Field, Modal, Skeleton, TextInput, displayPhone, formatDateTime, inr, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

const FILTERS: { label: string; value?: ChangeStatus }[] = [
  { label: 'Waiting', value: 'PENDING' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'All' },
];

export function ApprovalsPage() {
  const [filter, setFilter] = useState<ChangeStatus | undefined>('PENDING');
  const list = useAsync(() => adminApi.changeRequests(filter), [filter]);
  const owners = useAsync(() => adminApi.owners(undefined, 0));
  const [open, setOpen] = useState<string | null>(null);
  const phoneOf = useMemo(() => {
    const map = new Map(owners.data?.content.map((o) => [o.ownerId, o]) ?? []);
    return (id: string) => {
      const o = map.get(id);
      return o ? `${o.displayName ? `${o.displayName}, ` : ''}${displayPhone(o.phoneNumber)}` : 'Owner';
    };
  }, [owners.data]);

  const items = list.data?.content ?? [];
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Approvals</h1>
          <p className="muted">Owner changes to name, address, contact and photos, and new PGs.</p>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 16 }}>
        {FILTERS.map((f) => (
          <button key={f.label} className={`chip${filter === f.value ? ' selected' : ''}`} onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="card flush">
        {list.loading && !list.data ? (
          <div className="stack" style={{ padding: 20 }}><Skeleton /><Skeleton /></div>
        ) : items.length === 0 ? (
          <EmptyState icon={<CheckSquare size={24} />} title={filter === 'PENDING' ? 'All caught up' : 'Nothing here'} message={filter === 'PENDING' ? 'No owner changes are waiting for review.' : undefined} />
        ) : (
          items.map((r) => (
            <button key={r.id} className="list-row" style={{ width: '100%', border: 0, borderTop: '1px solid var(--border)', background: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(r.id)}>
              <div className="grow">
                <div className="strong">{r.type === 'NEW_PG' ? `New PG: ${r.pgName ?? ''}` : r.pgName}</div>
                <div className="small muted">
                  {r.type === 'NEW_PG' ? 'New listing' : summarize(r)} · {phoneOf(r.ownerId)} · {formatDateTime(r.createdAt)}
                </div>
              </div>
              <StatusBadge status={r.status} />
            </button>
          ))
        )}
      </div>
      {open && (
        <ReviewModal
          id={open}
          ownerLabel={phoneOf}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            void list.reload();
          }}
        />
      )}
    </>
  );
}

function summarize(r: ChangeRequest): string {
  const keys = Object.keys(r.payload.changes ?? {});
  return keys.length ? `${keys.length} change${keys.length > 1 ? 's' : ''}` : 'Change';
}

function ReviewModal({ id, ownerLabel, onClose, onDone }: { id: string; ownerLabel: (id: string) => string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: r, loading } = useAsync(() => adminApi.changeRequest(id), [id]);
  const ref = useAsync(() => adminApi.reference().catch(() => null));
  const cityName = (cid: number) => ref.data?.cities.find((c) => c.cityId === cid)?.name;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);

  async function act(kind: 'approve' | 'reject') {
    setBusy(kind);
    try {
      if (kind === 'approve') await adminApi.approve(id);
      else await adminApi.reject(id, note.trim() || undefined);
      toast(kind === 'approve' ? 'Approved and live' : 'Rejected');
      onDone();
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(null);
    }
  }

  const pending = r?.status === 'PENDING';
  return (
    <Modal
      wide
      title={r ? (r.type === 'NEW_PG' ? 'New PG request' : `Change to ${r.pgName ?? 'PG'}`) : 'Request'}
      onClose={onClose}
      footer={
        pending ? (
          <>
            <Button variant="danger" icon={<XCircle size={16} />} loading={busy === 'reject'} disabled={!!busy} onClick={() => void act('reject')}>Reject</Button>
            <Button icon={<CheckCircle size={16} />} loading={busy === 'approve'} disabled={!!busy} onClick={() => void act('approve')}>Approve and publish</Button>
          </>
        ) : undefined
      }
    >
      {loading || !r ? (
        <Skeleton height={120} />
      ) : (
        <>
          <div className="row between wrap">
            <span className="small muted">From {ownerLabel(r.ownerId)} · {formatDateTime(r.createdAt)}</span>
            <StatusBadge status={r.status} />
          </div>
          {r.type === 'UPDATE_DETAILS' ? <ChangeDiff request={r} cityName={cityName} /> : <NewPgSummary r={r} reference={ref.data} />}
          {r.reviewNote && <p className="small"><span className="strong">Review note: </span>{r.reviewNote}</p>}
          {pending && (
            <Field label="Note to owner (shown if you reject)">
              <TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Photos are blurry, please re-upload" />
            </Field>
          )}
        </>
      )}
    </Modal>
  );
}

function NewPgSummary({ r, reference }: { r: ChangeRequest; reference: Reference | null }) {
  const pg = r.payload.pg;
  if (!pg) return null;
  return (
    <div className="stack">
      <div className="diff" style={{ gridTemplateColumns: '160px 1fr' }}>
        <span className="strong">Name</span><span>{pg.pgName}</span>
        <span className="strong">Address</span><span>{pg.address}, {reference?.cities.find((c) => c.cityId === pg.cityId)?.name ?? `city #${pg.cityId}`}</span>
        <span className="strong">Contact</span><span>{pg.contactName}, {pg.contactPhone}</span>
        {pg.pgDescription && (<><span className="strong">Description</span><span>{pg.pgDescription}</span></>)}
        <span className="strong">Rooms</span>
        <span>
          {pg.rooms.map((room) => (
            <div key={room.roomType}>
              {ROOM_LABEL[room.roomType]}: {inr(room.monthlyRent)}/mo, deposit {inr(room.deposit ?? null)}, {room.availableRooms} of {room.totalRooms} free
            </div>
          ))}
        </span>
        <span className="strong">Amenities</span><span>{pg.amenityIds.map((id) => reference?.amenities.find((a) => a.amenityId === id)?.name ?? `#${id}`).join(', ') || 'None'}</span>
      </div>
      {pg.mediaIds && pg.mediaIds.length > 0 && (
        <div className="photos">
          {pg.mediaIds.map((m) => (
            <div key={m} className="photo">{r.mediaUrls?.[m] && <img src={r.mediaUrls[m]} alt="" />}</div>
          ))}
        </div>
      )}
      {r.payload.note && <p className="small"><span className="strong">Owner's note: </span>{r.payload.note}</p>}
    </div>
  );
}
