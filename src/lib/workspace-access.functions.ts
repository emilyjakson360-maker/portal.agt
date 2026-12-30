import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { toStatus, type WorkspaceAccess } from './workspace-access';

export const getWorkspaceAccess = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WorkspaceAccess> => {
    const { data, error } = await context.supabase.rpc('my_workspace_access');
    if (!error) {
      const row = data?.[0];
      return { status: toStatus(row?.status), isOwner: row?.is_owner === true };
    }

    const [roleResult, memberResult] = await Promise.all([
      context.supabase.from('user_roles').select('role').eq('user_id', context.userId).maybeSingle(),
      context.supabase.from('workspace_members').select('status').eq('user_id', context.userId).maybeSingle(),
    ]);
    if (roleResult.error) throw new Error(roleResult.error.message);
    if (memberResult.error) throw new Error(memberResult.error.message);

    const isOwner = roleResult.data?.role === 'owner';
    return {
      isOwner,
      status: isOwner ? 'approved' : toStatus(memberResult.data?.status),
    };
  });
