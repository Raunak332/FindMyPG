import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'react-feather';
import { errorMessage } from '../../api/client';
import { ownerApi } from '../../api/endpoints';
import { ROOM_LABEL, ROOM_TYPES, type RoomType } from '../../api/types';
import { AmenityPicker, PhotoManager, type PhotoItem } from '../../components/shared';
import { Button, Field, Switch, TextInput, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

interface RoomForm {
  enabled: boolean;
  monthlyRent: string;
  deposit: string;
  totalRooms: string;
  availableRooms: string;
}

const emptyRoom = (enabled = false): RoomForm => ({ enabled, monthlyRent: '', deposit: '', totalRooms: '', availableRooms: '' });

export function NewPgPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const ref = useAsync(() => ownerApi.reference());
  const [form, setForm] = useState({ pgName: '', pgDescription: '', address: '', cityId: '', contactName: '', contactPhone: '', note: '' });
  const [amenities, setAmenities] = useState<number[]>([]);
  const [rooms, setRooms] = useState<Record<RoomType, RoomForm>>({ SINGLE: emptyRoom(true), DOUBLE: emptyRoom(), TRIPLE: emptyRoom() });
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const setRoom = (t: RoomType, patch: Partial<RoomForm>) => setRooms((r) => ({ ...r, [t]: { ...r[t], ...patch } }));

  const enabled = ROOM_TYPES.filter((t) => rooms[t].enabled);
  const roomsValid =
    enabled.length > 0 &&
    enabled.every((t) => {
      const r = rooms[t];
      return Number(r.monthlyRent) >= 1 && r.totalRooms !== '' && r.availableRooms !== '' && Number(r.availableRooms) <= Number(r.totalRooms);
    });
  const valid =
    form.pgName.trim() && form.address.trim() && form.cityId && form.contactName.trim() && /^[6-9]\d{9}$/.test(form.contactPhone) && roomsValid;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await ownerApi.requestNewPg({
        pgName: form.pgName.trim(),
        ...(form.pgDescription.trim() ? { pgDescription: form.pgDescription.trim() } : {}),
        address: form.address.trim(),
        cityId: Number(form.cityId),
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone,
        amenityIds: amenities,
        rooms: enabled.map((t) => ({
          roomType: t,
          monthlyRent: Number(rooms[t].monthlyRent),
          totalRooms: Number(rooms[t].totalRooms),
          availableRooms: Number(rooms[t].availableRooms),
          ...(rooms[t].deposit ? { deposit: Number(rooms[t].deposit) } : {}),
        })),
        mediaIds: photos.map((p) => p.mediaId),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      });
      toast('Submitted for review');
      navigate('/requests');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const digits = (v: string) => v.replace(/\D/g, '');

  return (
    <>
      <Link to="/" className="crumb"><ArrowLeft size={14} /> My PGs</Link>
      <div className="page-header">
        <div>
          <h1>Submit a new PG</h1>
          <p className="muted">FindMyPG reviews new listings before they go live. Once approved, it appears under My PGs.</p>
        </div>
      </div>
      <div className="stack">
        <div className="card stack">
          <h3>Basics</h3>
          <div className="form-grid">
            <Field label="PG name" className="span-2"><TextInput value={form.pgName} onChange={set('pgName')} maxLength={200} placeholder="e.g. Sunrise PG for Men" /></Field>
            <Field label="Description (optional)" className="span-2"><textarea className="textarea" value={form.pgDescription} onChange={set('pgDescription')} maxLength={5000} /></Field>
            <Field label="Address" className="span-2"><TextInput value={form.address} onChange={set('address')} maxLength={500} /></Field>
            <Field label="City">
              <div className="input">
                <select value={form.cityId} onChange={set('cityId')}>
                  <option value="">Select a city</option>
                  {ref.data?.cities.map((c) => <option key={c.cityId} value={c.cityId}>{c.name}</option>)}
                </select>
              </div>
            </Field>
            <div />
            <Field label="Contact name"><TextInput value={form.contactName} onChange={set('contactName')} maxLength={100} /></Field>
            <Field label="Contact phone"><TextInput prefix="+91" inputMode="numeric" maxLength={10} value={form.contactPhone} onChange={(e) => setForm((f) => ({ ...f, contactPhone: digits(e.target.value) }))} /></Field>
          </div>
        </div>

        <div className="card flush">
          <div style={{ padding: '20px 20px 4px' }}><h3>Rooms & pricing</h3></div>
          {ROOM_TYPES.map((t) => (
            <div className="room-row" key={t}>
              <div className="room-type row">
                <Switch on={rooms[t].enabled} onChange={(v) => setRoom(t, { enabled: v })} label={`Offer ${ROOM_LABEL[t]}`} />
                {ROOM_LABEL[t]}
              </div>
              {rooms[t].enabled ? (
                <>
                  <Field label="Rent / month"><TextInput prefix="₹" inputMode="numeric" value={rooms[t].monthlyRent} onChange={(e) => setRoom(t, { monthlyRent: digits(e.target.value) })} /></Field>
                  <Field label="Deposit"><TextInput prefix="₹" inputMode="numeric" value={rooms[t].deposit} onChange={(e) => setRoom(t, { deposit: digits(e.target.value) })} /></Field>
                  <Field label="Total rooms"><TextInput inputMode="numeric" value={rooms[t].totalRooms} onChange={(e) => setRoom(t, { totalRooms: digits(e.target.value) })} /></Field>
                  <Field label="Rooms available" error={Number(rooms[t].availableRooms) > Number(rooms[t].totalRooms || 0) ? 'More than total' : null}>
                    <TextInput inputMode="numeric" value={rooms[t].availableRooms} onChange={(e) => setRoom(t, { availableRooms: digits(e.target.value) })} />
                  </Field>
                </>
              ) : (
                <span className="caption" style={{ gridColumn: 'span 4' }}>Not offered</span>
              )}
            </div>
          ))}
        </div>

        <div className="card stack">
          <h3>Amenities</h3>
          {ref.data && <AmenityPicker options={ref.data.amenities} selected={amenities} onChange={setAmenities} />}
        </div>

        <div className="card stack">
          <h3>Photos</h3>
          <PhotoManager photos={photos} onChange={setPhotos} />
        </div>

        <div className="card stack">
          <Field label="Note for the reviewer (optional)"><TextInput value={form.note} onChange={set('note')} maxLength={500} /></Field>
          {error && <div className="banner danger"><span className="grow">{error}</span></div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => void submit()} loading={busy} disabled={!valid}>Submit for review</Button>
          </div>
        </div>
      </div>
    </>
  );
}
