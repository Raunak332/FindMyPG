import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Home, Image as ImageIcon, Plus, Search, X } from 'react-feather';
import { errorMessage } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import type { PgSummary } from '../../api/types';
import { Badge, Button, EmptyState, Modal, Skeleton, Switch, displayPhone, inr, timeAgo, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

export function OwnerDetailPage() {
  const { ownerId = '' } = useParams();
  const toast = useToast();
  const owner = useAsync(() => adminApi.owner(ownerId), [ownerId]);
  const pgs = useAsync(() => adminApi.ownerPgs(ownerId), [ownerId]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  async function toggleAccess(active: boolean) {
    setBusy('access');
    try {
      owner.setData(await adminApi.updateOwner(ownerId, { isActive: active }));
      toast(active ? 'Access turned on' : 'Access turned off. They are signed out now.');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(null);
    }
  }

  async function unassign(pg: PgSummary) {
    setBusy(pg.pgId);
    try {
      await adminApi.unassign(ownerId, pg.pgId);
      toast(`${pg.pgName} removed`);
      await pgs.reload();
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(null);
    }
  }

  const o = owner.data;
  const assigned = pgs.data?.items ?? [];

  return (
    <>
      <Link to="/admin/owners" className="crumb"><ArrowLeft size={14} /> Owners</Link>
      {owner.error ? (
        <div className="banner danger">{owner.error}</div>
      ) : !o ? (
        <Skeleton height={60} />
      ) : (
        <div className="page-header">
          <div className="row">
            <div className="avatar" style={{ width: 52, height: 52, fontSize: 20 }}>{(o.displayName ?? '#').slice(0, 1).toUpperCase()}</div>
            <div>
              <h1>{displayPhone(o.phoneNumber)}</h1>
              <p className="muted">{o.displayName ?? 'No name'} · Added {timeAgo(o.createdAt)} · Last sign-in {timeAgo(o.lastLoginAt)}</p>
            </div>
          </div>
          <div className="card row" style={{ padding: '10px 14px' }}>
            <div>
              <div className="strong small">Dashboard access</div>
              <div className="caption">{o.isActive ? 'Can sign in' : 'Blocked'}</div>
            </div>
            <Switch on={o.isActive} onChange={(v) => void toggleAccess(v)} label="Dashboard access" disabled={busy === 'access'} />
          </div>
        </div>
      )}

      <div className="card flush">
        <div className="card-header" style={{ padding: '18px 20px 0' }}>
          <h3>Assigned PGs</h3>
          <Button size="sm" icon={<Plus size={14} />} onClick={() => setPicking(true)}>Assign PG</Button>
        </div>
        {pgs.loading && !pgs.data ? (
          <div className="stack" style={{ padding: 20 }}><Skeleton /><Skeleton /></div>
        ) : assigned.length === 0 ? (
          <EmptyState icon={<Home size={24} />} title="No PGs assigned yet" message="The owner can sign in but sees an empty dashboard until you assign a PG." />
        ) : (
          <div style={{ marginTop: 12 }}>
            {assigned.map((pg) => (
              <div key={pg.pgId} className="list-row">
                <PgThumb pg={pg} />
                <div className="grow">
                  <div className="strong ellipsis">{pg.pgName}</div>
                  <div className="small muted ellipsis">{pg.address}, {pg.cityName} · from {inr(pg.startingRent)}</div>
                </div>
                {pg.isPaused && <Badge tone="warning">Paused</Badge>}
                {pg.ownerCount > 1 && <Badge>{pg.ownerCount} owners</Badge>}
                <Button variant="ghost" size="sm" icon={<X size={14} />} loading={busy === pg.pgId} onClick={() => void unassign(pg)}>Remove</Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {picking && (
        <AssignPgModal
          ownerId={ownerId}
          assignedIds={new Set(assigned.map((p) => p.pgId))}
          onClose={() => setPicking(false)}
          onAssigned={() => void pgs.reload()}
        />
      )}
    </>
  );
}

function PgThumb({ pg }: { pg: PgSummary }) {
  return pg.thumbnailUrl ? <img className="thumb-sm" src={pg.thumbnailUrl} alt="" /> : <div className="thumb-sm"><ImageIcon size={16} /></div>;
}

function AssignPgModal({ ownerId, assignedIds, onClose, onAssigned }: { ownerId: string; assignedIds: Set<string>; onClose: () => void; onAssigned: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [done, setDone] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading } = useAsync(() => adminApi.searchPgs(query || undefined), [query]);

  async function assign(pg: PgSummary) {
    setBusy(pg.pgId);
    try {
      await adminApi.assign(ownerId, pg.pgId);
      setDone((s) => new Set(s).add(pg.pgId));
      toast(`${pg.pgName} assigned`);
      onAssigned();
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal title="Assign PGs" onClose={onClose} wide footer={<Button onClick={onClose}>Done</Button>}>
      <div className="input">
        <Search size={16} color="var(--text-muted)" />
        <input autoFocus placeholder="Search PGs by name or address" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search PGs" />
      </div>
      <div className="card flush" style={{ maxHeight: 420, overflow: 'auto' }}>
        {loading && !data ? (
          <div className="stack" style={{ padding: 20 }}><Skeleton /><Skeleton /></div>
        ) : data?.content.length === 0 ? (
          <EmptyState icon={<Search size={24} />} title="No PGs found" />
        ) : (
          data?.content.map((pg) => {
            const isAssigned = assignedIds.has(pg.pgId) || done.has(pg.pgId);
            return (
              <div key={pg.pgId} className="list-row">
                <PgThumb pg={pg} />
                <div className="grow">
                  <div className="strong ellipsis">{pg.pgName}</div>
                  <div className="small muted ellipsis">{pg.address}, {pg.cityName}{pg.ownerCount > 0 ? ` · ${pg.ownerCount} owner${pg.ownerCount > 1 ? 's' : ''}` : ''}</div>
                </div>
                {isAssigned ? (
                  <Badge tone="success">Assigned</Badge>
                ) : (
                  <Button size="sm" variant="secondary" loading={busy === pg.pgId} onClick={() => void assign(pg)}>Assign</Button>
                )}
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
}
