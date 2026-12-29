import { supabase } from '@/integrations/supabase/client';
import { cloudError } from './cloud-documents';

export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type WorkspaceAccess = { status: MemberStatus; isOwner: boolean };
export type WorkspaceMember = { user_id: string; email: string; status: MemberStatus; requested_at: string; decided_at: string | null; is_owner: boolean };

const STATUSES: readonly MemberStatus[] = ['pending', 'approved', 'rejected', 'revoked'];
export const toStatus = (s: string | null | undefined): MemberStatus => (STATUSES as readonly string[]).includes(s ?? '') ? (s as MemberStatus) : 'pending';

/** Access is decided by the database; this only reads it for display. */
export async function myWorkspaceAccess(): Promise<WorkspaceAccess> {
  const { data, error } = await supabase.rpc('my_workspace_access');
  if (!error) {
    const row = data[0];
    return { status: toStatus(row?.status), isOwner: row?.is_owner === true };
  }

  const missingRpc =
    error.code === 'PGRST202' ||
    error.message?.includes('Could not find the function') ||
    error.message?.includes('schema cache');

  // Read-only fallback for projects whose migration RPC is not yet in
  // PostgREST's schema cache. It never grants or changes authorization.
  if (missingRpc) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw cloudError(authError);
    const userId = authData.user?.id;
    if (!userId) return { status: 'pending', isOwner: false };

    const [roleResult, memberResult] = await Promise.all([
      supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
      supabase.from('workspace_members').select('status').eq('user_id', userId).maybeSingle(),
    ]);
    if (roleResult.error) throw cloudError(roleResult.error);
    if (memberResult.error) throw cloudError(memberResult.error);

    const isOwner = roleResult.data?.role === 'owner';
    return {
      isOwner,
      status: isOwner ? 'approved' : toStatus(memberResult.data?.status),
    };
  }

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
