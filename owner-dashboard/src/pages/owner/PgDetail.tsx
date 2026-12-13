import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Edit3, Grid, List, Minus, Plus, Star } from 'react-feather';
import { errorMessage, getSession } from '../../api/client';
import { ownerApi } from '../../api/endpoints';
import { ROOM_LABEL, ROOM_TYPES, type PgDetail, type Reference, type RoomType } from '../../api/types';
import { ACTION_LABEL, fieldLabel, formatValue } from '../../components/fields';
import { AmenityPicker, ChangeDiff, PhotoManager, StatusBadge, type PhotoItem } from '../../components/shared';
import { Badge, Button, EmptyState, Field, Skeleton, Switch, TextInput, formatDateTime, timeAgo, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

type Tab = 'rooms' | 'amenities' | 'details' | 'history';

export function PgDetailPage() {
  const { pgId = '' } = useParams();
  const toast = useToast();
  const { data: pg, setData, loading, error } = useAsync(() => ownerApi.pg(pgId), [pgId]);
  const ref = useAsync(() => ownerApi.reference());
  const [tab, setTab] = useState<Tab>('rooms');
  const [pausing, setPausing] = useState(false);

  async function togglePause(paused: boolean) {
    if (!pg) return;
    setPausing(true);
    try {
      setData(await ownerApi.setPaused(pg.pgId, paused));
      toast(paused ? 'Listing paused. Tenants can no longer find it.' : 'Listing is live again');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setPausing(false);
    }
  }

  if (error) {
    return (
      <>
        <BackLink />
        <div className="card">
          <EmptyState icon={<Grid size={24} />} title="PG not found" message="It may have been removed from your account." />
        </div>
      </>
    );
  }
  if (loading || !pg) {
    return (
      <div className="stack">
        <BackLink />
        <Skeleton height={32} width="40%" />
        <Skeleton height={240} />
      </div>
    );
  }

  return (
    <>
      <BackLink />
      <div className="page-header">
        <div>
          <div className="row">
            <h1>{pg.pgName}</h1>
            {pg.isPaused ? <Badge tone="warning">Paused</Badge> : <Badge tone="success">Live</Badge>}
          </div>
          <p className="muted">
            {pg.address}, {pg.cityName} · Updated {timeAgo(pg.updatedAt)}
          </p>
        </div>
        <div className="card row" style={{ padding: '10px 14px' }}>
          <div>
            <div className="strong small">{pg.isPaused ? 'Hidden from tenants' : 'Visible to tenants'}</div>
            <div className="caption">{pg.isPaused ? 'Turn on when you have rooms again' : 'Pause when you are full'}</div>
          </div>
          <Switch on={!pg.isPaused} onChange={(live) => void togglePause(!live)} label="Listing live" disabled={pausing} />
        </div>
      </div>

      <div className="tabs" role="tablist">
        <TabButton id="rooms" tab={tab} setTab={setTab} icon={<Grid size={16} />}>Rooms & pricing</TabButton>
        <TabButton id="amenities" tab={tab} setTab={setTab} icon={<Star size={16} />}>Amenities</TabButton>
        <TabButton id="details" tab={tab} setTab={setTab} icon={<Edit3 size={16} />}>
          Details & photos {pg.pendingChangeRequest && <Badge tone="warning">1</Badge>}
        </TabButton>
        <TabButton id="history" tab={tab} setTab={setTab} icon={<List size={16} />}>History</TabButton>
      </div>

      {tab === 'rooms' && <RoomsTab pg={pg} onSaved={setData} />}
      {tab === 'amenities' && <AmenitiesTab pg={pg} reference={ref.data} onSaved={setData} />}
      {tab === 'details' && <DetailsTab pg={pg} reference={ref.data} onChanged={setData} />}
      {tab === 'history' && <HistoryTab pg={pg} reference={ref.data} />}
    </>
  );
}

function BackLink() {
  return (
    <Link to="/" className="crumb">
      <ArrowLeft size={14} /> My PGs
    </Link>
  );
}

function TabButton({ id, tab, setTab, icon, children }: { id: Tab; tab: Tab; setTab: (t: Tab) => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button className={`tab${tab === id ? ' active' : ''}`} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
      {icon}
      {children}
    </button>
  );
}

// ─── Rooms & pricing (live) ─────────────────────────────────────────────────

interface RoomDraft {
  roomType: RoomType;
  monthlyRent: string;
  deposit: string;
  totalRooms: number;
  availableRooms: number;
  isNew: boolean;
}

function toDrafts(pg: PgDetail): RoomDraft[] {
  return pg.rooms.map((r) => ({
    roomType: r.roomType,
    monthlyRent: String(r.monthlyRent),
    deposit: r.deposit === null ? '' : String(r.deposit),
    totalRooms: r.totalRooms,
    availableRooms: r.availableRooms,
    isNew: false,
  }));
}

function RoomsTab({ pg, onSaved }: { pg: PgDetail; onSaved: (pg: PgDetail) => void }) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<RoomDraft[]>(() => toDrafts(pg));
  const [saving, setSaving] = useState(false);
  useEffect(() => setDrafts(toDrafts(pg)), [pg]);

  const original = useMemo(() => new Map(pg.rooms.map((r) => [r.roomType, r])), [pg]);
  const missing = ROOM_TYPES.filter((t) => !drafts.some((d) => d.roomType === t));

  const changes = drafts.flatMap((d) => {
    const rent = Number(d.monthlyRent);
    const deposit = d.deposit === '' ? null : Number(d.deposit);
    const o = original.get(d.roomType);
    if (!o) return [{ roomType: d.roomType, monthlyRent: rent, deposit, totalRooms: d.totalRooms, availableRooms: d.availableRooms }];
    const c: { roomType: RoomType; monthlyRent?: number; deposit?: number | null; totalRooms?: number; availableRooms?: number } = { roomType: d.roomType };
    if (rent !== o.monthlyRent) c.monthlyRent = rent;
    if (deposit !== o.deposit) c.deposit = deposit;
    if (d.totalRooms !== o.totalRooms) c.totalRooms = d.totalRooms;
    if (d.availableRooms !== o.availableRooms) c.availableRooms = d.availableRooms;
    return Object.keys(c).length > 1 ? [c] : [];
  });

  const invalid = drafts.some(
    (d) =>
      !/^\d+$/.test(d.monthlyRent) || Number(d.monthlyRent) < 1 || (d.deposit !== '' && !/^\d+$/.test(d.deposit)) || d.availableRooms > d.totalRooms,
  );

  const update = (type: RoomType, patch: Partial<RoomDraft>) =>
    setDrafts((ds) =>
      ds.map((d) => {
        if (d.roomType !== type) return d;
        const next = { ...d, ...patch };
        next.totalRooms = Math.max(0, next.totalRooms);
        next.availableRooms = Math.max(0, Math.min(next.availableRooms, next.totalRooms));
        return next;
      }),
    );

  async function save() {
    setSaving(true);
    try {
      onSaved(await ownerApi.updateRooms(pg.pgId, changes));
      toast('Saved. Tenants see the new numbers now.');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <div className="card flush">
        {drafts.map((d) => (
          <div className="room-row" key={d.roomType}>
            <div className="room-type">
              {ROOM_LABEL[d.roomType]}
              {d.isNew ? <Badge tone="primary">New</Badge> : <span className="caption">{d.availableRooms} of {d.totalRooms} free</span>}
            </div>
            <Field label="Rent / month">
              <TextInput prefix="₹" inputMode="numeric" value={d.monthlyRent} invalid={!/^\d+$/.test(d.monthlyRent) || Number(d.monthlyRent) < 1} onChange={(e) => update(d.roomType, { monthlyRent: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Deposit">
              <TextInput prefix="₹" inputMode="numeric" placeholder="Not set" value={d.deposit} onChange={(e) => update(d.roomType, { deposit: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Total rooms">
              <TextInput inputMode="numeric" value={String(d.totalRooms)} onChange={(e) => update(d.roomType, { totalRooms: Number(e.target.value.replace(/\D/g, '') || 0) })} />
            </Field>
            <Field label="Rooms available">
              <div className="stepper">
                <button className="icon-btn" aria-label="One fewer available" disabled={d.availableRooms <= 0} onClick={() => update(d.roomType, { availableRooms: d.availableRooms - 1 })}>
                  <Minus size={16} />
                </button>
                <span className="val">{d.availableRooms}</span>
                <button className="icon-btn" aria-label="One more available" disabled={d.availableRooms >= d.totalRooms} onClick={() => update(d.roomType, { availableRooms: d.availableRooms + 1 })}>
                  <Plus size={16} />
                </button>
              </div>
            </Field>
          </div>
        ))}
      </div>
      <div className="row between wrap">
        <div className="row wrap">
          {missing.map((t) => (
            <Button key={t} variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setDrafts((ds) => [...ds, { roomType: t, monthlyRent: '', deposit: '', totalRooms: 1, availableRooms: 1, isNew: true }])}>
              Add {ROOM_LABEL[t].toLowerCase()}
            </Button>
          ))}
        </div>
        <div className="row">
          {changes.length > 0 && (
            <Button variant="ghost" onClick={() => setDrafts(toDrafts(pg))}>
              Discard
            </Button>
          )}
          <Button onClick={() => void save()} loading={saving} disabled={changes.length === 0 || invalid}>
            Save changes
          </Button>
        </div>
      </div>
      <p className="caption">Rent, deposit and room counts go live as soon as you save.</p>
    </div>
  );
}

// ─── Amenities (live) ───────────────────────────────────────────────────────

function AmenitiesTab({ pg, reference, onSaved }: { pg: PgDetail; reference: Reference | null; onSaved: (pg: PgDetail) => void }) {
  const toast = useToast();
  const initial = pg.amenities.map((a) => a.amenityId);
  const [selected, setSelected] = useState<number[]>(initial);
  const [saving, setSaving] = useState(false);
  useEffect(() => setSelected(pg.amenities.map((a) => a.amenityId)), [pg]);
  const dirty = JSON.stringify([...selected].sort()) !== JSON.stringify([...initial].sort());

  async function save() {
    setSaving(true);
    try {
      onSaved(await ownerApi.updateAmenities(pg.pgId, selected));
      toast('Amenities saved');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card stack">
      <div>
        <h3>What does your PG offer?</h3>
        <p className="small muted">Pick up to 10. Changes go live as soon as you save.</p>
      </div>
      {reference ? <AmenityPicker options={reference.amenities} selected={selected} onChange={setSelected} /> : <Skeleton height={36} />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button onClick={() => void save()} loading={saving} disabled={!dirty}>
          Save amenities
        </Button>
      </div>
    </div>
  );
}

// ─── Details & photos (needs approval) ──────────────────────────────────────

function DetailsTab({ pg, reference, onChanged }: { pg: PgDetail; reference: Reference | null; onChanged: (pg: PgDetail) => void }) {
  const toast = useToast();
  const [form, setForm] = useState(() => fromPg(pg));
  const [photos, setPhotos] = useState<PhotoItem[]>(() => pg.images.map((i) => ({ mediaId: i.mediaId, url: i.url })));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = pg.pendingChangeRequest;
  const cityName = (id: number) => reference?.cities.find((c) => c.cityId === id)?.name;

  const base = fromPg(pg);
  const changed = (Object.keys(form) as (keyof typeof form)[]).filter((k) => form[k] !== base[k]);
  const add = photos.filter((p) => p.isNew).map((p) => p.mediaId);
  const remove = photos.filter((p) => p.removed).map((p) => p.mediaId);
  const dirty = changed.length > 0 || add.length > 0 || remove.length > 0;
  const phoneOk = /^(\+91)?[6-9]\d{9}$/.test(form.contactPhone.replace(/\s/g, ''));

  async function submit() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = {};
      for (const k of changed) {
        const v = form[k];
        body[k] = k === 'cityId' || k === 'latitude' || k === 'longitude' ? (v === '' ? undefined : Number(v)) : v;
      }
      if (add.length || remove.length) body.images = { add, remove };
      if (note.trim()) body.note = note.trim();
      await ownerApi.requestChange(pg.pgId, body);
      toast('Sent for review. We will update the listing once approved.');
      onChanged(await ownerApi.pg(pg.pgId));
      setNote('');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function cancelPending() {
    if (!pending) return;
    setBusy(true);
    try {
      await ownerApi.cancelRequest(pending.id);
      const fresh = await ownerApi.pg(pg.pgId);
      onChanged(fresh);
      setForm(fromPg(fresh));
      setPhotos(fresh.images.map((i) => ({ mediaId: i.mediaId, url: i.url })));
      toast('Request cancelled');
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <div className="card stack">
        <div className="row between wrap">
          <div className="row">
            <h3>Change waiting for review</h3>
            <StatusBadge status="PENDING" />
          </div>
          <Button variant="danger" size="sm" loading={busy} onClick={() => void cancelPending()}>
            Cancel request
          </Button>
        </div>
        <p className="small muted">Submitted {formatDateTime(pending.createdAt)}. You can make another change once this one is reviewed or cancelled.</p>
        <ChangeDiff request={pending} cityName={cityName} />
      </div>
    );
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="stack">
      <div className="banner info">
        <Clock size={18} />
        <span className="grow">Changes on this tab are reviewed by FindMyPG before they go live, usually within a day.</span>
      </div>
      <div className="card stack">
        <h3>Listing details</h3>
        <div className="form-grid">
          <Field label="PG name" className="span-2">
            <TextInput value={form.pgName} onChange={set('pgName')} maxLength={200} />
          </Field>
          <Field label="Description" className="span-2">
            <textarea className="textarea" value={form.pgDescription} onChange={set('pgDescription')} maxLength={5000} />
          </Field>
          <Field label="Address" className="span-2">
            <TextInput value={form.address} onChange={set('address')} maxLength={500} />
          </Field>
          <Field label="City">
            <div className="input">
              <select value={form.cityId} onChange={set('cityId')}>
                {(reference?.cities ?? [{ cityId: pg.cityId, name: pg.cityName }]).map((c) => (
                  <option key={c.cityId} value={String(c.cityId)}>{c.name}</option>
                ))}
              </select>
            </div>
          </Field>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <Field label="Latitude" className="grow">
              <TextInput inputMode="decimal" value={form.latitude} onChange={set('latitude')} placeholder="12.9352" />
            </Field>
            <Field label="Longitude" className="grow">
              <TextInput inputMode="decimal" value={form.longitude} onChange={set('longitude')} placeholder="77.6245" />
            </Field>
          </div>
          <Field label="Contact name">
            <TextInput value={form.contactName} onChange={set('contactName')} maxLength={100} />
          </Field>
          <Field label="Contact phone" error={phoneOk ? null : 'Enter a 10-digit mobile number'}>
            <TextInput value={form.contactPhone} onChange={set('contactPhone')} invalid={!phoneOk} />
          </Field>
        </div>
      </div>
      <div className="card stack">
        <div>
          <h3>Photos</h3>
          <p className="small muted">Up to 20. Bright, wide photos of rooms, washrooms and common areas work best.</p>
        </div>
        <PhotoManager photos={photos} onChange={setPhotos} />
      </div>
      <div className="card stack">
        <Field label="Note for the reviewer (optional)">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. We moved to a new building in March" />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {dirty && (
            <Button variant="ghost" onClick={() => { setForm(fromPg(pg)); setPhotos(pg.images.map((i) => ({ mediaId: i.mediaId, url: i.url }))); }}>
              Discard
            </Button>
          )}
          <Button onClick={() => void submit()} loading={busy} disabled={!dirty || !phoneOk || !form.pgName.trim() || !form.address.trim()}>
            Submit for review
          </Button>
        </div>
      </div>
    </div>
  );
}

function fromPg(pg: PgDetail) {
  return {
    pgName: pg.pgName,
    pgDescription: pg.pgDescription ?? '',
    address: pg.address,
    cityId: String(pg.cityId),
    latitude: pg.latitude === null ? '' : String(pg.latitude),
    longitude: pg.longitude === null ? '' : String(pg.longitude),
    contactName: pg.contactName,
    contactPhone: pg.contactPhone,
  };
}

// ─── History ────────────────────────────────────────────────────────────────

function HistoryTab({ pg, reference }: { pg: PgDetail; reference: Reference | null }) {
  const { data, loading } = useAsync(() => ownerApi.audit(pg.pgId), [pg.pgId, pg.updatedAt]);
  const cityName = (id: number) => reference?.cities.find((c) => c.cityId === id)?.name;
  if (loading) return <div className="card"><Skeleton /></div>;
  const entries = data?.content ?? [];
  if (entries.length === 0) {
    return <div className="card"><EmptyState icon={<List size={24} />} title="No changes yet" message="Every change to this PG will be recorded here." /></div>;
  }
  return (
    <div className="card">
      {entries.map((e) => (
        <div key={e.id} className="timeline-item">
          <div className="timeline-dot"><Clock size={14} /></div>
          <div className="stack tight">
            <div className="row between wrap">
              <span className="strong">{ACTION_LABEL[e.action] ?? e.action}</span>
              <span className="caption">
                {e.actorRole === 'ADMIN' ? 'FindMyPG' : e.actorId === getSession()?.subjectId ? 'You' : 'Co-owner'} · {formatDateTime(e.createdAt)}
              </span>
            </div>
            {e.fields.length > 0 && (
              <div className="small muted">
                {e.fields.map((f) => (
                  <div key={f.field}>
                    {fieldLabel(f.field)}: {formatValue(f.field, f.old, cityName)} → <span style={{ color: 'var(--text)' }}>{formatValue(f.field, f.new, cityName)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
