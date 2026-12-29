CREATE OR REPLACE FUNCTION public.handle_new_workspace_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE make_owner boolean := false;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('ain-workspace-owner-bootstrap'));
 IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'owner') THEN
  INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'owner') ON CONFLICT DO NOTHING;
  make_owner := FOUND;
 END IF;
 IF NOT make_owner THEN
  INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'member') ON CONFLICT DO NOTHING;
 END IF;
 INSERT INTO public.workspace_members(user_id, email, status, decided_at, decided_by)
 VALUES (
  NEW.id,
  coalesce(NEW.email, ''),
  CASE WHEN make_owner THEN 'approved' ELSE 'pending' END,
  CASE WHEN make_owner THEN now() END,
  CASE WHEN make_owner THEN NEW.id END
 ) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;

DROP POLICY own_membership_reads ON public.workspace_members;
DROP POLICY owner_membership_reads ON public.workspace_members;
CREATE POLICY membership_reads ON public.workspace_members FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR public.has_role((select auth.uid()), 'owner'));