import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox } from 'react-feather';
import { errorMessage } from '../../api/client';
import { ownerApi } from '../../api/endpoints';
import { ChangeDiff, StatusBadge } from '../../components/shared';
import { Button, EmptyState, Skeleton, formatDateTime, useToast } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

export function RequestsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => ownerApi.myRequests());
  const ref = useAsync(() => ownerApi.reference());
  const [busy, setBusy] = useState<string | null>(null);
  const cityName = (id: number) => ref.data?.cities.find((c) => c.cityId === id)?.name;

  async function cancel(id: string) {
    setBusy(id);
    try {
      await ownerApi.cancelRequest(id);
      toast('Request cancelled');
      await reload();
    } catch (e) {
      toast(errorMessage(e), true);
    } finally {
      setBusy(null);
    }
  }

  const items = data?.content ?? [];
  return (
    <>
      <div className="page-header">
        <div>
          <h1>Requests</h1>
          <p className="muted">Changes to name, address, contact and photos, and new PGs, are reviewed by FindMyPG before going live.</p>
        </div>
      </div>
      {error && <div className="banner danger">{error}</div>}
      {loading ? (
        <div className="card stack"><Skeleton /><Skeleton width="70%" /></div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Inbox size={24} />} title="No requests yet" message="When you request a change that needs review, it shows up here." />
        </div>
      ) : (
        <div className="stack">
          {items.map((r) => (
            <div key={r.id} className="card stack">
              <div className="row between wrap">
                <div className="stack tight">
                  <div className="row">
                    <h3>{r.type === 'NEW_PG' ? `New PG: ${r.pgName ?? ''}` : r.pgName}</h3>
                    <StatusBadge status={r.status} />
                  </div>
                  <span className="caption">Submitted {formatDateTime(r.createdAt)}</span>
                </div>
                <div className="row">
                  {r.pgId && r.status === 'APPROVED' && (
                    <Link to={`/pgs/${r.pgId}`} className="btn outline sm">Open PG</Link>
                  )}
                  {r.status === 'PENDING' && (
                    <Button variant="danger" size="sm" loading={busy === r.id} onClick={() => void cancel(r.id)}>
                      Cancel request
                    </Button>
                  )}
                </div>
              </div>
              {r.type === 'UPDATE_DETAILS' ? (
                <ChangeDiff request={r} cityName={cityName} />
              ) : (
                <p className="small muted">
                  {r.payload.pg?.address} · {r.payload.pg?.rooms.length} room type(s) · {r.payload.pg?.mediaIds?.length ?? 0} photo(s)
                </p>
              )}
              {r.reviewNote && (
                <div className={`banner ${r.status === 'REJECTED' ? 'danger' : 'info'}`}>
                  <span className="grow"><span className="strong">Reviewer's note: </span>{r.reviewNote}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
