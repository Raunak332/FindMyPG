import { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Plus, Trash2, RotateCcw } from 'react-feather';
import { errorMessage } from '../api/client';
import { ownerApi } from '../api/endpoints';
import type { ChangeRequest, PgSummary } from '../api/types';
import { fieldLabel, formatValue } from './fields';
import { Badge, inr, timeAgo, useToast } from './ui';
import { Link } from 'react-router-dom';

export function StatusBadge({ status }: { status: ChangeRequest['status'] }) {
  const tone = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: undefined } as const;
  const label = { PENDING: 'Waiting for review', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };
  return <Badge tone={tone[status]}>{label[status]}</Badge>;
}

export function AmenityPicker({
  options,
  selected,
  onChange,
  max = 10,
}: {
  options: { amenityId: number; name: string }[];
  selected: number[];
  onChange: (ids: number[]) => void;
  max?: number;
}) {
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {options.map((a) => {
        const on = selected.includes(a.amenityId);
        return (
          <button
            key={a.amenityId}
            type="button"
            className={`chip${on ? ' selected' : ''}`}
            aria-pressed={on}
            disabled={!on && selected.length >= max}
            onClick={() => onChange(on ? selected.filter((id) => id !== a.amenityId) : [...selected, a.amenityId])}
          >
            {on && <Check size={14} />}
            {a.name}
          </button>
        );
      })}
    </div>
  );
}

export interface PhotoItem {
  mediaId: string;
  url: string;
  isNew?: boolean;
  removed?: boolean;
}

/** Shows photos with remove/undo, and uploads new ones through Media Service. */
export function PhotoManager({
  photos,
  onChange,
  disabled,
  max = 20,
}: {
  photos: PhotoItem[];
  onChange: (photos: PhotoItem[]) => void;
  disabled?: boolean;
  max?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const toast = useToast();
  const visible = photos.filter((p) => !p.removed).length;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    let next = [...photos];
    for (const file of Array.from(files).slice(0, Math.max(0, max - visible))) {
      setUploading((n) => n + 1);
      try {
        const res = await ownerApi.uploadPhoto(file);
        next = [...next, { mediaId: res.mediaId, url: res.url, isNew: true }];
        onChange(next);
      } catch (e) {
        toast(`${file.name}: ${errorMessage(e)}`, true);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (input.current) input.current.value = '';
  }

  return (
    <div className="photos">
      {photos.map((p) => (
        <div key={p.mediaId} className={`photo${p.removed ? ' removed' : ''}`}>
          <img src={p.url} alt="" loading="lazy" />
          {p.isNew && <span className="badge primary">New</span>}
          {p.removed && <span className="badge danger">Will be removed</span>}
          {!disabled && (
            <button
              type="button"
              className="icon-btn photo-action"
              aria-label={p.removed ? 'Keep photo' : 'Remove photo'}
              onClick={() =>
                onChange(
                  p.isNew
                    ? photos.filter((x) => x.mediaId !== p.mediaId)
                    : photos.map((x) => (x.mediaId === p.mediaId ? { ...x, removed: !x.removed } : x)),
                )
              }
            >
              {p.removed ? <RotateCcw size={16} /> : <Trash2 size={16} />}
            </button>
          )}
        </div>
      ))}
      {!disabled && visible < max && (
        <button type="button" className="photo-add" onClick={() => input.current?.click()} disabled={uploading > 0}>
          {uploading > 0 ? (
            <span className="spinner" />
          ) : (
            <span className="stack tight" style={{ alignItems: 'center' }}>
              <Plus size={20} />
              Add photos
            </span>
          )}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => void upload(e.target.files)}
      />
    </div>
  );
}

/** Before → after table for a details change request. */
export function ChangeDiff({
  request,
  cityName,
}: {
  request: ChangeRequest;
  cityName?: (id: number) => string | undefined;
}) {
  const changes = request.payload.changes ?? {};
  const previous = request.payload.previous ?? {};
  const images = changes.images;
  const scalar = Object.entries(changes).filter(([k]) => k !== 'images');
  return (
    <div className="stack">
      {scalar.length > 0 && (
        <div className="diff">
          <span className="h">Field</span>
          <span className="h">Now</span>
          <span className="h">Requested</span>
          {scalar.map(([field, value]) => (
            <Row key={field} field={field} old={previous[field]} next={value} cityName={cityName} />
          ))}
        </div>
      )}
      {images && (images.add?.length || images.remove?.length) ? (
        <div className="stack tight">
          <span className="overline">Photos</span>
          <div className="photos">
            {(images.add ?? []).map((id) => (
              <PhotoThumb key={id} url={request.mediaUrls?.[id]} label="Add" tone="primary" />
            ))}
            {(images.remove ?? []).map((id) => (
              <PhotoThumb key={id} url={request.mediaUrls?.[id]} label="Remove" tone="danger" />
            ))}
          </div>
        </div>
      ) : null}
      {request.payload.note && (
        <p className="small">
          <span className="strong">Owner's note: </span>
          {request.payload.note}
        </p>
      )}
    </div>
  );
}

function Row({ field, old, next, cityName }: { field: string; old: unknown; next: unknown; cityName?: (id: number) => string | undefined }) {
  return (
    <>
      <span className="strong">{fieldLabel(field)}</span>
      <span className="old">{formatValue(field, old, cityName)}</span>
      <span className="new">{formatValue(field, next, cityName)}</span>
    </>
  );
}

function PhotoThumb({ url, label, tone }: { url?: string; label: string; tone: 'primary' | 'danger' }) {
  return (
    <div className="photo">
      {url ? <img src={url} alt="" /> : <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><ImageIcon /></div>}
      <span className={`badge ${tone}`}>{label}</span>
    </div>
  );
}

export function PgCard({ pg, to }: { pg: PgSummary; to: string }) {
  return (
    <Link to={to} className="pg-card">
      <div className="pg-thumb">
        {pg.thumbnailUrl ? <img src={pg.thumbnailUrl} alt="" loading="lazy" /> : <ImageIcon size={28} />}
        {pg.isPaused ? <Badge tone="warning">Paused</Badge> : <Badge tone="success">Live</Badge>}
      </div>
      <div className="pg-card-body">
        <div>
          <h3 className="ellipsis">{pg.pgName}</h3>
          <p className="small muted ellipsis">
            {pg.address}, {pg.cityName}
          </p>
        </div>
        <div className="stats">
          <div className="stat">
            <div className="v">{inr(pg.startingRent)}</div>
            <div className="l">Starting rent</div>
          </div>
          <div className="stat">
            <div className="v">
              {pg.availableRooms}
              <span className="muted small"> / {pg.totalRooms}</span>
            </div>
            <div className="l">Rooms free</div>
          </div>
        </div>
        <div className="row between">
          <span className="caption">Updated {timeAgo(pg.updatedAt)}</span>
          {pg.pendingChangeRequests > 0 && <Badge tone="warning">Change in review</Badge>}
        </div>
      </div>
    </Link>
  );
}
