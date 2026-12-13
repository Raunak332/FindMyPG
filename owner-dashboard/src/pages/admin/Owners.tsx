import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Search, UserPlus, Users } from 'react-feather';
import { ApiError, errorMessage } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { Badge, Button, EmptyState, Field, Modal, Skeleton, TextInput, displayPhone, timeAgo, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

export function OwnersPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, loading, error, reload } = useAsync(async () => {
    const page = await adminApi.owners(query || undefined);
    const summary = await adminApi.ownerSummary(page.content.map((o) => o.ownerId)).catch(() => ({ items: [] }));
    const counts = new Map(summary.items.map((s) => [s.ownerId, s.pgCount]));
    return { ...page, content: page.content.map((o) => ({ ...o, pgCount: counts.get(o.ownerId) })) };
  }, [query]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Owners</h1>
          <p className="muted">Numbers with access to the owner dashboard. Open an owner to assign PGs.</p>
        </div>
        <Button icon={<UserPlus size={16} />} onClick={() => setAdding(true)}>Add owner</Button>
      </div>

      <div className="card flush">
        <div style={{ padding: 16, borderBottom: '1px solid var(--border)' }}>
          <div className="input">
            <Search size={16} color="var(--text-muted)" />
            <input placeholder="Search by mobile number or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search owners" />
          </div>
        </div>
        {error ? (
          <div className="banner danger" style={{ margin: 16 }}>{error}</div>
        ) : loading && !data ? (
          <div className="stack" style={{ padding: 20 }}><Skeleton /><Skeleton /><Skeleton /></div>
        ) : data && data.content.length === 0 ? (
          <EmptyState
            icon={<Users size={24} />}
            title={query ? 'No owner matches that search' : 'No owners yet'}
            message={query ? 'Check the number, or add it as a new owner.' : 'Add an owner with their mobile number. You can assign PGs afterwards.'}
            action={<Button onClick={() => setAdding(true)} icon={<UserPlus size={16} />}>Add owner</Button>}
          />
        ) : (
          data?.content.map((o) => (
            <Link key={o.ownerId} to={`/admin/owners/${o.ownerId}`} className="list-row">
              <div className="avatar">{(o.displayName ?? '#').slice(0, 1).toUpperCase()}</div>
              <div className="grow">
                <div className="strong">{displayPhone(o.phoneNumber)}</div>
                <div className="small muted">{o.displayName ?? 'No name'} · Last sign-in {timeAgo(o.lastLoginAt)}</div>
              </div>
              {!o.isActive && <Badge tone="danger">Access off</Badge>}
              <Badge tone={o.pgCount ? 'primary' : undefined}>
                {o.pgCount === undefined ? '…' : `${o.pgCount} PG${o.pgCount === 1 ? '' : 's'}`}
              </Badge>
              <ChevronRight size={18} color="var(--text-muted)" />
            </Link>
          ))
        )}
      </div>

      {adding && <AddOwnerModal onClose={() => setAdding(false)} onCreated={() => void reload()} />}
    </>
  );
}

function AddOwnerModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^[6-9]\d{9}$/.test(phone);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const owner = await adminApi.createOwner(phone, name.trim() || undefined);
      toast('Owner added. They can sign in now.');
      onCreated();
      onClose();
      navigate(`/admin/owners/${owner.ownerId}`);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'OWNER_ALREADY_EXISTS' ? 'This number is already an owner.' : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Add owner"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void create()} loading={busy} disabled={!valid}>Add owner</Button>
        </>
      }
    >
      <p className="small muted">The number gets dashboard access straight away. No PG is needed; assign PGs on the next screen.</p>
      <Field label="Mobile number" error={error}>
        <TextInput prefix="+91" inputMode="numeric" maxLength={10} autoFocus value={phone} invalid={!!error} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
      </Field>
      <Field label="Name (optional)" hint="Only you see this.">
        <TextInput value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Modal>
  );
}
