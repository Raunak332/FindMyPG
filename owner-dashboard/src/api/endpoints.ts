import { api, type Session } from './client';
import type {
  AuditEntry,
  ChangeRequest,
  ChangeStatus,
  DetailsChangeInput,
  NewPgInput,
  Owner,
  Page,
  PgDetail,
  PgSummary,
  Reference,
  RoomType,
} from './types';

const qs = (params: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
};

// ─── Sign-in ────────────────────────────────────────────────────────────────

export const authApi = {
  sendOwnerOtp: (phoneNumber: string, captchaToken?: string) =>
    api('/v1/owner-auth/otp/send', { method: 'POST', body: { phoneNumber, captchaToken }, auth: false }),
  verifyOwnerOtp: async (phoneNumber: string, otp: string): Promise<Session> => {
    const r = await api<{ ownerId: string; accessToken: string; refreshToken: string }>(
      '/v1/owner-auth/otp/verify',
      { method: 'POST', body: { phoneNumber, otp }, auth: false },
    );
    return { kind: 'owner', accessToken: r.accessToken, refreshToken: r.refreshToken, phone: phoneNumber, subjectId: r.ownerId };
  },
  sendAdminOtp: (phoneNumber: string, captchaToken?: string) =>
    api('/v1/auth/otp/send', { method: 'POST', body: { phoneNumber, intent: 'LOGIN', captchaToken }, auth: false }),
  verifyAdminOtp: async (phoneNumber: string, otp: string) => {
    const r = await api<{ userId: string; accessToken: string; refreshToken: string; role: string }>(
      '/v1/auth/otp/verify',
      { method: 'POST', body: { phoneNumber, otp, intent: 'LOGIN' }, auth: false },
    );
    return {
      role: r.role,
      session: { kind: 'admin', accessToken: r.accessToken, refreshToken: r.refreshToken, phone: phoneNumber, subjectId: r.userId } as Session,
    };
  },
  ownerMe: () => api<Owner>('/v1/owner-auth/me'),
  logout: (session: Session) =>
    session.kind === 'owner'
      ? api('/v1/owner-auth/logout', { method: 'POST' })
      : api('/v1/auth/logout', { method: 'POST', body: { phoneNumber: session.phone } }),
};

// ─── Owner ──────────────────────────────────────────────────────────────────

export const ownerApi = {
  reference: () => api<Reference>('/v1/owner/reference'),
  myPgs: () => api<{ items: PgSummary[] }>('/v1/owner/pgs'),
  pg: (pgId: string) => api<PgDetail>(`/v1/owner/pgs/${pgId}`),
  updateRooms: (
    pgId: string,
    rooms: { roomType: RoomType; monthlyRent?: number; deposit?: number | null; totalRooms?: number; availableRooms?: number }[],
  ) => api<PgDetail>(`/v1/owner/pgs/${pgId}/rooms`, { method: 'PATCH', body: { rooms } }),
  updateAmenities: (pgId: string, amenityIds: number[]) =>
    api<PgDetail>(`/v1/owner/pgs/${pgId}/amenities`, { method: 'PUT', body: { amenityIds } }),
  setPaused: (pgId: string, paused: boolean) =>
    api<PgDetail>(`/v1/owner/pgs/${pgId}/pause`, { method: 'PUT', body: { paused } }),
  requestChange: (pgId: string, body: DetailsChangeInput) =>
    api<ChangeRequest>(`/v1/owner/pgs/${pgId}/change-requests`, { method: 'POST', body }),
  audit: (pgId: string, page = 0) => api<Page<AuditEntry>>(`/v1/owner/pgs/${pgId}/audit${qs({ page, size: 20 })}`),
  requestNewPg: (body: NewPgInput) => api<ChangeRequest>('/v1/owner/change-requests', { method: 'POST', body }),
  myRequests: (status?: ChangeStatus) =>
    api<Page<ChangeRequest>>(`/v1/owner/change-requests${qs({ status, size: 50 })}`),
  cancelRequest: (id: string) => api<void>(`/v1/owner/change-requests/${id}`, { method: 'DELETE' }),
  uploadPhoto: (file: File) => {
    const form = new FormData();
    // The media service only accepts IMAGE | VIDEO | DOCUMENT and requires
    // an idempotency key on every upload.
    form.append('mediaType', 'IMAGE');
    form.append('file', file);
    return api<{ mediaId: string; url: string }>('/v1/media/upload', {
      method: 'POST',
      form,
      headers: { 'X-Idempotency-Key': crypto.randomUUID() },
    });
  },
};

// ─── Admin ──────────────────────────────────────────────────────────────────

export const adminApi = {
  owners: (q?: string, page = 0) => api<Page<Owner>>(`/v1/admin/owners${qs({ q, page, size: 50 })}`),
  owner: (ownerId: string) => api<Owner>(`/v1/admin/owners/${ownerId}`),
  createOwner: (phoneNumber: string, displayName?: string) =>
    api<Owner>('/v1/admin/owners', { method: 'POST', body: { phoneNumber, ...(displayName ? { displayName } : {}) } }),
  updateOwner: (ownerId: string, body: { displayName?: string; isActive?: boolean }) =>
    api<Owner>(`/v1/admin/owners/${ownerId}`, { method: 'PATCH', body }),
  ownerSummary: (ownerIds: string[]) =>
    ownerIds.length
      ? api<{ items: { ownerId: string; pgCount: number }[] }>(`/v1/admin/pg-owners/summary${qs({ ownerIds: ownerIds.join(',') })}`)
      : Promise.resolve({ items: [] }),
  ownerPgs: (ownerId: string) => api<{ items: PgSummary[] }>(`/v1/admin/pg-owners/${ownerId}/pgs`),
  assign: (ownerId: string, pgId: string) => api(`/v1/admin/pg-owners/${ownerId}/pgs/${pgId}`, { method: 'PUT' }),
  unassign: (ownerId: string, pgId: string) => api<void>(`/v1/admin/pg-owners/${ownerId}/pgs/${pgId}`, { method: 'DELETE' }),
  searchPgs: (q?: string) => api<Page<PgSummary>>(`/v1/admin/pg${qs({ q, size: 20 })}`),
  changeRequests: (status?: ChangeStatus, page = 0) =>
    api<Page<ChangeRequest>>(`/v1/admin/pg-change-requests${qs({ status, page, size: 50 })}`),
  changeRequest: (id: string) => api<ChangeRequest>(`/v1/admin/pg-change-requests/${id}`),
  approve: (id: string) => api<ChangeRequest>(`/v1/admin/pg-change-requests/${id}/approve`, { method: 'POST' }),
  reject: (id: string, note?: string) =>
    api<ChangeRequest>(`/v1/admin/pg-change-requests/${id}/reject`, { method: 'POST', body: note ? { note } : {} }),
  reference: async (): Promise<Reference> => {
    const [cities, amenities] = await Promise.all([
      api<{ content: { cityId: number; name: string }[] }>('/v1/cities'),
      api<{ content: { amenityId: number; name: string }[] }>('/v1/amenities'),
    ]);
    return { cities: cities.content, amenities: amenities.content };
  },
  pgAudit: (pgId: string) => api<Page<AuditEntry>>(`/v1/admin/pg/${pgId}/audit?size=20`),
};
