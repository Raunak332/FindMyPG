import { Link } from 'react-router-dom';
import { Home, PlusCircle } from 'react-feather';
import { ownerApi } from '../../api/endpoints';
import { PgCard } from '../../components/shared';
import { EmptyState, Skeleton } from '../../components/ui';
import { useAsync } from '../../components/useAsync';

export function MyPgsPage() {
  const { data, loading, error, reload } = useAsync(() => ownerApi.myPgs());
  const pgs = data?.items ?? [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>My PGs</h1>
          <p className="muted">Keep rent and free rooms current so tenants trust what they see.</p>
        </div>
        <Link to="/pgs/new" className="btn secondary">
          <PlusCircle size={16} /> Submit a new PG
        </Link>
      </div>

      {error ? (
        <div className="banner danger">
          <span className="grow">{error}</span>
          <button className="btn outline sm" onClick={() => void reload()}>Retry</button>
        </div>
      ) : loading ? (
        <div className="grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card stack tight">
              <Skeleton height={150} />
              <Skeleton width="60%" />
              <Skeleton width="40%" />
            </div>
          ))}
        </div>
      ) : pgs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Home size={24} />}
            title="No PGs assigned yet"
            message="FindMyPG will link your PGs to this account. If your PG isn't on FindMyPG yet, you can submit it for review."
            action={
              <Link to="/pgs/new" className="btn primary" style={{ marginTop: 8 }}>
                Submit a new PG
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid">
          {pgs.map((pg) => (
            <PgCard key={pg.pgId} pg={pg} to={`/pgs/${pg.pgId}`} />
          ))}
        </div>
      )}
    </>
  );
}
