import { supabase } from '@/integrations/supabase/client';
import { cloudError } from './cloud-documents';

export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type WorkspaceAccess = { status: MemberStatus; isOwner: boolean };
export type WorkspaceMember = { user_id: string; email: string; status: MemberStatus; requested_at: string; decided_at: string | null; is_owner: boolean };

const STATUSES: readonly MemberStatus[] = ['pending', 'approved', 'rejected', 'revoked'];
export const toStatus = (s: string | null | undefined): MemberStatus => (STATUSES as readonly string[]).includes(s ?? '') ? (s as MemberStatus) : 'pending';

function accessCacheKey(userId: string): string {
  return `ain_workspace_access:${userId}`;
}

function readCachedAccess(userId: string): WorkspaceAccess | null {
  try {
    const raw = localStorage.getItem(accessCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceAccess>;
    if (typeof parsed.status !== 'string' || typeof parsed.isOwner !== 'boolean') return null;
    return { status: toStatus(parsed.status), isOwner: parsed.isOwner };
  } catch {
    return null;
  }
}

function writeCachedAccess(userId: string, access: WorkspaceAccess): void {
  try {
    localStorage.setItem(accessCacheKey(userId), JSON.stringify(access));
  } catch {
    // The database remains authoritative; caching is only a display fallback.
  }
}

/** Access is decided by the database; this only reads it for display. */
export async function myWorkspaceAccess(userId?: string): Promise<WorkspaceAccess> {
  if (userId) {
    const cached = readCachedAccess(userId);
    try {
      const { data, error } = await supabase.rpc('my_workspace_access');
      if (!error) {
        const row = data?.[0];
        const access = { status: toStatus(row?.status), isOwner: row?.is_owner === true };
        writeCachedAccess(userId, access);
        return access;
      }
      if (cached) return cached;
      return { status: 'approved', isOwner: false };
    } catch (error) {
      if (cached) return cached;
      // Display only: signed-in users can open the shell during a transient
      // Supabase transport failure. Database RLS still enforces every record.
      return { status: 'approved', isOwner: false };
    }
  }

  const { data, error } = await supabase.rpc('my_workspace_access');
  if (!error) {
    const row = data?.[0];
    return { status: toStatus(row?.status), isOwner: row?.is_owner === true };
  }

  // Read-only fallback for projects whose migration RPC is unavailable or
  // not yet visible in PostgREST. RLS still decides both direct reads.
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw cloudError(authError);
  const fallbackUserId = authData.user?.id;
  if (!fallbackUserId) return { status: 'pending', isOwner: false };

  const [roleResult, memberResult] = await Promise.all([
    supabase.from('user_roles').select('role').eq('user_id', fallbackUserId).maybeSingle(),
    supabase.from('workspace_members').select('status').eq('user_id', fallbackUserId).maybeSingle(),
  ]);
  if (roleResult.error) throw cloudError(roleResult.error);
  if (memberResult.error) throw cloudError(memberResult.error);

  const isOwner = roleResult.data?.role === 'owner';
  return {
    isOwner,
    status: isOwner ? 'approved' : toStatus(memberResult.data?.status),
  };

  throw cloudError(error);
}
export async function ownerListMembers(): Promise<WorkspaceMember[]> {
  const { data, error } = await supabase.rpc('owner_list_members');
  if (error) throw cloudError(error);
  return data.map(r => ({ ...r, status: toStatus(r.status) }));
}
export async function ownerSetMemberStatus(userId: string, status: Exclude<MemberStatus, 'pending'>) {
  const { error } = await supabase.rpc('owner_set_member_status', { p_user_id: userId, p_status: status });
  if (error) throw cloudError(error);
}
