-- One-time installer for a verified-empty portal-agt Supabase project. Apply manually in Supabase SQL Editor; do not use supabase db push for these Drizzle migrations.
-- Imports the existing 0000-0004 SQL. Migration 0005 first-signup ownership is intentionally excluded.
BEGIN;
DO $guard$
BEGIN
 IF to_regclass('public.cloud_documents') IS NOT NULL OR to_regclass('public.document_serial_registry') IS NOT NULL OR to_regclass('public.document_sequences') IS NOT NULL OR to_regclass('public.user_roles') IS NOT NULL OR to_regclass('public.workspace_members') IS NOT NULL OR to_regclass('public.ai_usage_events') IS NOT NULL OR to_regclass('public.profit_loss_records') IS NOT NULL OR to_regtype('public.app_role') IS NOT NULL THEN
  RAISE EXCEPTION 'portal-agt schema objects already exist; stop and inspect before applying.';
 END IF;
 IF EXISTS (SELECT 1 FROM auth.users) THEN
  RAISE EXCEPTION 'Auth users already exist; stop and plan identity setup before applying.';
 END IF;
END $guard$;
CREATE TABLE public.cloud_documents (
 id text PRIMARY KEY, owner_id uuid NOT NULL, type text NOT NULL CHECK (type IN ('tax_invoice','delivery_note')),
 serial_number text NOT NULL, customer_name text NOT NULL, document_date date NOT NULL,
 total numeric NOT NULL DEFAULT 0, data jsonb NOT NULL, pdf_settings jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
 UNIQUE(type,serial_number)
);
GRANT SELECT ON public.cloud_documents TO authenticated;
GRANT ALL ON public.cloud_documents TO service_role;
ALTER TABLE public.cloud_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_document_reads ON public.cloud_documents FOR SELECT TO authenticated USING (owner_id=(select auth.uid()));
CREATE INDEX cloud_documents_owner_date ON public.cloud_documents(owner_id,document_date DESC);
CREATE TABLE public.document_serial_registry (
 document_type text NOT NULL CHECK (document_type IN ('tax_invoice','delivery_note')), serial_number text NOT NULL,
 original_document_id text NOT NULL UNIQUE, owner_id uuid NOT NULL, assigned_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','deleted','voided')),
 PRIMARY KEY(document_type,serial_number)
);
GRANT SELECT ON public.document_serial_registry TO authenticated;
GRANT ALL ON public.document_serial_registry TO service_role;
ALTER TABLE public.document_serial_registry ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_serial_reads ON public.document_serial_registry FOR SELECT TO authenticated USING(owner_id=(select auth.uid()));
CREATE TABLE public.document_sequences (
 document_type text PRIMARY KEY CHECK(document_type IN ('tax_invoice','delivery_note')), next_value numeric NOT NULL DEFAULT 10
);
GRANT ALL ON public.document_sequences TO service_role;
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.document_number_label(p_type text,p_value numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT (CASE WHEN p_type='tax_invoice' THEN 'INV-AGT-' ELSE 'DN-AGT-' END)||lpad(p_value::text,greatest(5,length(p_value::text)),'0')
$$;
REVOKE ALL ON FUNCTION public.document_number_label(text,numeric) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.next_document_number(p_type text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n numeric;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to save documents.'; END IF;
 IF p_type NOT IN ('tax_invoice','delivery_note') THEN RAISE EXCEPTION 'Invalid document type.'; END IF;
 SELECT greatest(10,coalesce(max(substring(serial_number from '([0-9]+)$')::numeric)+1,10),coalesce((SELECT next_value FROM public.document_sequences WHERE document_type=p_type),10)) INTO n FROM public.document_serial_registry WHERE document_type=p_type;
 RETURN public.document_number_label(p_type,n);
END $$;
REVOKE ALL ON FUNCTION public.next_document_number(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.next_document_number(text) TO authenticated;
CREATE FUNCTION public.save_cloud_document(p_document jsonb,p_settings jsonb,p_automatic boolean DEFAULT false,p_legacy boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); kind text:=p_document->>'type'; docid text:=p_document->>'id'; serial text; n numeric;
 old public.cloud_documents; d jsonb; sub numeric; disc numeric; taxable numeric; vat numeric; grand numeric; created timestamptz;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to save documents.'; END IF;
 IF kind NOT IN ('tax_invoice','delivery_note') OR docid IS NULL OR length(docid)=0 OR length(docid)>100 THEN RAISE EXCEPTION 'Invalid document.'; END IF;
 IF coalesce(trim(p_document#>>'{customer,company_name}'),'')='' THEN RAISE EXCEPTION 'Please enter the customer company name.'; END IF;
 IF jsonb_typeof(p_document->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_document->'items')=0 THEN RAISE EXCEPTION 'Add at least one product.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_document->'items') i WHERE coalesce(trim(i->>'description'),'')='' OR (i->>'quantity')::numeric<=0 OR (i->>'unit_price')::numeric<0 OR i->>'quantity' IS NULL OR i->>'unit_price' IS NULL) THEN RAISE EXCEPTION 'Each product needs a description, positive quantity and nonnegative price.'; END IF;
 IF coalesce((p_document->>'discount')::numeric,0)<0 OR coalesce((p_document->>'vat_rate')::numeric,0)<0 THEN RAISE EXCEPTION 'Discount and VAT cannot be negative.'; END IF;
 IF jsonb_typeof(p_settings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Company settings are required.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-'||kind));
 SELECT * INTO old FROM public.cloud_documents WHERE id=docid FOR UPDATE;
 IF FOUND THEN
  IF old.owner_id<>uid THEN RAISE EXCEPTION 'This document is not available to your account.'; END IF;
  IF old.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This document was deleted; its number remains reserved.'; END IF;
  IF old.type<>kind OR upper(trim(p_document->>'number'))<>old.serial_number THEN RAISE EXCEPTION 'The original document number cannot be changed.'; END IF;
  IF p_legacy THEN RETURN old.data||jsonb_build_object('cloud_saved',true,'pdf_settings',old.pdf_settings); END IF;
  serial:=old.serial_number; created:=old.created_at;
 ELSE
  INSERT INTO public.document_sequences(document_type,next_value)
   SELECT kind,greatest(10,coalesce(max(substring(serial_number from '([0-9]+)$')::numeric)+1,10)) FROM public.document_serial_registry WHERE document_type=kind ON CONFLICT DO NOTHING;
  SELECT next_value INTO n FROM public.document_sequences WHERE document_type=kind FOR UPDATE;
  serial:=upper(trim(coalesce(p_document->>'number','')));
  IF p_automatic AND NOT p_legacy THEN serial:=public.document_number_label(kind,n); END IF;
  IF serial='' OR length(serial)>100 THEN RAISE EXCEPTION 'Please enter a valid document number.'; END IF;
  IF NOT p_legacy AND (serial !~ (CASE WHEN kind='tax_invoice' THEN '^INV-AGT-[0-9]{5,}$' ELSE '^DN-AGT-[0-9]{5,}$' END) OR serial<>public.document_number_label(kind,substring(serial from '([0-9]+)$')::numeric)) THEN RAISE EXCEPTION 'Use INV-AGT-00010 or DN-AGT-00010 format with at least five digits.'; END IF;
  IF p_legacy AND serial !~ '^[A-Z0-9][A-Z0-9 /_.-]{0,99}$' THEN RAISE EXCEPTION 'Invalid historical serial number.'; END IF;
  IF EXISTS(SELECT 1 FROM public.document_serial_registry WHERE document_type=kind AND serial_number=serial) THEN RAISE EXCEPTION 'This number has already been used and remains permanently reserved.'; END IF;
  INSERT INTO public.document_serial_registry(document_type,serial_number,original_document_id,owner_id) VALUES(kind,serial,docid,uid);
  UPDATE public.document_sequences SET next_value=greatest(next_value,coalesce(substring(serial from '([0-9]+)$')::numeric+1,next_value)) WHERE document_type=kind;
  created:=CASE WHEN p_legacy THEN coalesce((p_document->>'created_at')::timestamptz,now()) ELSE now() END;
 END IF;
 SELECT round(coalesce(sum(round((i->>'quantity')::numeric*(i->>'unit_price')::numeric,2)),0),2) INTO sub FROM jsonb_array_elements(p_document->'items') i;
 disc:=round(least(greatest(coalesce((p_document->>'discount')::numeric,0),0),sub),2); taxable:=round(sub-disc,2);
 vat:=CASE WHEN coalesce((p_document->>'vat_enabled')::boolean,false) THEN round(taxable*coalesce((p_document->>'vat_rate')::numeric,0)/100,2) ELSE 0 END; grand:=round(taxable+vat,2);
 d:=(p_document-'pdf_settings'-'cloud_saved'-'automatic_number')||jsonb_build_object('number',serial,'created_at',created,'updated_at',now(),'totals',jsonb_build_object('subtotal',sub,'discount',disc,'taxable',taxable,'vat',vat,'total',grand));
 INSERT INTO public.cloud_documents(id,owner_id,type,serial_number,customer_name,document_date,total,data,pdf_settings,created_at)
  VALUES(docid,uid,kind,serial,trim(p_document#>>'{customer,company_name}'),(p_document->>'date')::date,grand,d,p_settings,created)
 ON CONFLICT(id) DO UPDATE SET customer_name=excluded.customer_name,document_date=excluded.document_date,total=excluded.total,data=excluded.data,pdf_settings=excluded.pdf_settings,updated_at=now();
 RETURN d||jsonb_build_object('cloud_saved',true,'pdf_settings',p_settings,'automatic_number',false);
END $$;
REVOKE ALL ON FUNCTION public.save_cloud_document(jsonb,jsonb,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_cloud_document(jsonb,jsonb,boolean,boolean) TO authenticated;
CREATE FUNCTION public.migrate_local_documents(p_documents jsonb,p_settings jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d jsonb; c integer:=0;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in before copying local documents.'; END IF;
 IF jsonb_typeof(p_documents) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid document backup.'; END IF;
 -- Always take both locks in this order, including concurrent migrations.
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-delivery_note'));
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-tax_invoice'));
 FOR d IN SELECT value FROM jsonb_array_elements(p_documents) LOOP
  PERFORM public.save_cloud_document(d,p_settings,false,true); c:=c+1;
 END LOOP;
 RETURN c;
END $$;
REVOKE ALL ON FUNCTION public.migrate_local_documents(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.migrate_local_documents(jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.delete_cloud_document(p_id text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.cloud_documents;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to delete documents.'; END IF;
 SELECT * INTO d FROM public.cloud_documents WHERE id=p_id AND owner_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Document not found.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-'||d.type));
 UPDATE public.cloud_documents SET deleted_at=now(),updated_at=now() WHERE id=p_id AND owner_id=auth.uid();
 UPDATE public.document_serial_registry SET status='deleted' WHERE original_document_id=p_id AND owner_id=auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.delete_cloud_document(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_cloud_document(text) TO authenticated;
CREATE FUNCTION public.list_public_document_history(p_offset integer DEFAULT 0)
RETURNS TABLE(document_type text,serial_number text,document_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$
 SELECT d.type,d.serial_number,d.document_date
 FROM public.cloud_documents d
 WHERE d.deleted_at IS NULL
 ORDER BY d.type,d.serial_number
 LIMIT 500 OFFSET greatest(0,coalesce(p_offset,0))
$$;
REVOKE ALL ON FUNCTION public.list_public_document_history(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_document_history(integer) TO anon,authenticated;
COMMENT ON FUNCTION public.list_public_document_history(integer) IS 'Public read-only projection: active serial numbers, document types and dates only. Private tables retain owner RLS and no anonymous grants.';
CREATE TYPE public.app_role AS ENUM ('owner','member');

CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role public.app_role NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_role_reads ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE UNIQUE INDEX user_roles_single_owner ON public.user_roles(role) WHERE role = 'owner';

CREATE TABLE public.workspace_members (
 user_id uuid PRIMARY KEY,
 email text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
 requested_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 decided_by uuid
);
GRANT SELECT ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_membership_reads ON public.workspace_members FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

CREATE FUNCTION public.is_approved_member(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT _user_id IS NOT NULL AND (public.has_role(_user_id, 'owner')
  OR EXISTS (SELECT 1 FROM public.workspace_members WHERE user_id = _user_id AND status = 'approved'))
$$;
REVOKE ALL ON FUNCTION public.is_approved_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_member(uuid) TO authenticated;

CREATE POLICY owner_membership_reads ON public.workspace_members FOR SELECT TO authenticated USING (public.has_role((select auth.uid()), 'owner'));

CREATE FUNCTION public.require_approved_member() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to continue.'; END IF;
 IF NOT public.is_approved_member(uid) THEN RAISE EXCEPTION 'Your account is waiting for owner approval.'; END IF;
 RETURN uid;
END $$;
REVOKE ALL ON FUNCTION public.require_approved_member() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.require_approved_member() TO authenticated;

-- New accounts become pending members automatically.
CREATE FUNCTION public.handle_new_workspace_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'member') ON CONFLICT DO NOTHING;
 INSERT INTO public.workspace_members(user_id, email) VALUES (NEW.id, coalesce(NEW.email, '')) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_workspace_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created_workspace AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_workspace_user();

INSERT INTO public.user_roles(user_id, role) SELECT id, 'member' FROM auth.users ON CONFLICT DO NOTHING;
INSERT INTO public.workspace_members(user_id, email) SELECT id, coalesce(email, '') FROM auth.users ON CONFLICT DO NOTHING;

CREATE FUNCTION public.my_workspace_access() RETURNS TABLE(status text, is_owner boolean, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT CASE WHEN public.has_role(auth.uid(), 'owner') THEN 'approved' ELSE coalesce(m.status, 'pending') END,
  public.has_role(auth.uid(), 'owner'), coalesce(m.email, '')
 FROM (SELECT auth.uid() AS uid) u LEFT JOIN public.workspace_members m ON m.user_id = u.uid
 WHERE u.uid IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.my_workspace_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_workspace_access() TO authenticated;

CREATE FUNCTION public.owner_list_members() RETURNS TABLE(user_id uuid, email text, status text, requested_at timestamptz, decided_at timestamptz, is_owner boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can manage members.'; END IF;
 RETURN QUERY SELECT m.user_id, m.email, m.status, m.requested_at, m.decided_at, public.has_role(m.user_id, 'owner')
  FROM public.workspace_members m ORDER BY m.requested_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.owner_list_members() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_list_members() TO authenticated;

CREATE FUNCTION public.owner_set_member_status(p_user_id uuid, p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can manage members.'; END IF;
 IF p_user_id IS NULL OR p_user_id = auth.uid() OR public.has_role(p_user_id, 'owner') THEN RAISE EXCEPTION 'The owner account cannot be changed here.'; END IF;
 IF p_status NOT IN ('approved','rejected','revoked') THEN RAISE EXCEPTION 'Invalid member status.'; END IF;
 UPDATE public.workspace_members SET status = p_status, decided_at = now(), decided_by = auth.uid() WHERE user_id = p_user_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Member not found.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.owner_set_member_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_set_member_status(uuid, text) TO authenticated;

-- Shared company documents: every approved member reads all of them.
DROP POLICY own_document_reads ON public.cloud_documents;
CREATE POLICY member_document_reads ON public.cloud_documents FOR SELECT TO authenticated USING (public.is_approved_member((select auth.uid())));
DROP POLICY own_serial_reads ON public.document_serial_registry;
CREATE POLICY member_serial_reads ON public.document_serial_registry FOR SELECT TO authenticated USING (public.is_approved_member((select auth.uid())));

CREATE OR REPLACE FUNCTION public.next_document_number(p_type text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n numeric;
BEGIN
 PERFORM public.require_approved_member();
 IF p_type NOT IN ('tax_invoice','delivery_note') THEN RAISE EXCEPTION 'Invalid document type.'; END IF;
 SELECT greatest(10,coalesce(max(substring(serial_number from '([0-9]+)$')::numeric)+1,10),coalesce((SELECT next_value FROM public.document_sequences WHERE document_type=p_type),10)) INTO n FROM public.document_serial_registry WHERE document_type=p_type;
 RETURN public.document_number_label(p_type,n);
END $$;

CREATE OR REPLACE FUNCTION public.save_cloud_document(p_document jsonb,p_settings jsonb,p_automatic boolean DEFAULT false,p_legacy boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid; kind text:=p_document->>'type'; docid text:=p_document->>'id'; serial text; n numeric;
 old public.cloud_documents; d jsonb; sub numeric; disc numeric; taxable numeric; vat numeric; grand numeric; created timestamptz;
BEGIN
 uid:=public.require_approved_member();
 IF kind NOT IN ('tax_invoice','delivery_note') OR docid IS NULL OR length(docid)=0 OR length(docid)>100 THEN RAISE EXCEPTION 'Invalid document.'; END IF;
 IF coalesce(trim(p_document#>>'{customer,company_name}'),'')='' THEN RAISE EXCEPTION 'Please enter the customer company name.'; END IF;
 IF jsonb_typeof(p_document->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_document->'items')=0 THEN RAISE EXCEPTION 'Add at least one product.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_document->'items') i WHERE coalesce(trim(i->>'description'),'')='' OR (i->>'quantity')::numeric<=0 OR (i->>'unit_price')::numeric<0 OR i->>'quantity' IS NULL OR i->>'unit_price' IS NULL) THEN RAISE EXCEPTION 'Each product needs a description, positive quantity and nonnegative price.'; END IF;
 IF coalesce((p_document->>'discount')::numeric,0)<0 OR coalesce((p_document->>'vat_rate')::numeric,0)<0 THEN RAISE EXCEPTION 'Discount and VAT cannot be negative.'; END IF;
 IF jsonb_typeof(p_settings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Company settings are required.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-'||kind));
 SELECT * INTO old FROM public.cloud_documents WHERE id=docid FOR UPDATE;
 IF FOUND THEN
  IF old.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'This document was deleted; its number remains reserved.'; END IF;
  IF old.type<>kind OR upper(trim(p_document->>'number'))<>old.serial_number THEN RAISE EXCEPTION 'The original document number cannot be changed.'; END IF;
  IF p_legacy THEN RETURN old.data||jsonb_build_object('cloud_saved',true,'pdf_settings',old.pdf_settings); END IF;
  serial:=old.serial_number; created:=old.created_at;
 ELSE
  INSERT INTO public.document_sequences(document_type,next_value)
   SELECT kind,greatest(10,coalesce(max(substring(serial_number from '([0-9]+)$')::numeric)+1,10)) FROM public.document_serial_registry WHERE document_type=kind ON CONFLICT DO NOTHING;
  SELECT next_value INTO n FROM public.document_sequences WHERE document_type=kind FOR UPDATE;
  serial:=upper(trim(coalesce(p_document->>'number','')));
  IF p_automatic AND NOT p_legacy THEN serial:=public.document_number_label(kind,n); END IF;
  IF serial='' OR length(serial)>100 THEN RAISE EXCEPTION 'Please enter a valid document number.'; END IF;
  IF NOT p_legacy AND (serial !~ (CASE WHEN kind='tax_invoice' THEN '^INV-AGT-[0-9]{5,}$' ELSE '^DN-AGT-[0-9]{5,}$' END) OR serial<>public.document_number_label(kind,substring(serial from '([0-9]+)$')::numeric)) THEN RAISE EXCEPTION 'Use INV-AGT-00010 or DN-AGT-00010 format with at least five digits.'; END IF;
  IF p_legacy AND serial !~ '^[A-Z0-9][A-Z0-9 /_.-]{0,99}$' THEN RAISE EXCEPTION 'Invalid historical serial number.'; END IF;
  IF EXISTS(SELECT 1 FROM public.document_serial_registry WHERE document_type=kind AND serial_number=serial) THEN RAISE EXCEPTION 'This number has already been used and remains permanently reserved.'; END IF;
  INSERT INTO public.document_serial_registry(document_type,serial_number,original_document_id,owner_id) VALUES(kind,serial,docid,uid);
  UPDATE public.document_sequences SET next_value=greatest(next_value,coalesce(substring(serial from '([0-9]+)$')::numeric+1,next_value)) WHERE document_type=kind;
  created:=CASE WHEN p_legacy THEN coalesce((p_document->>'created_at')::timestamptz,now()) ELSE now() END;
 END IF;
 SELECT round(coalesce(sum(round((i->>'quantity')::numeric*(i->>'unit_price')::numeric,2)),0),2) INTO sub FROM jsonb_array_elements(p_document->'items') i;
 disc:=round(least(greatest(coalesce((p_document->>'discount')::numeric,0),0),sub),2); taxable:=round(sub-disc,2);
 vat:=CASE WHEN coalesce((p_document->>'vat_enabled')::boolean,false) THEN round(taxable*coalesce((p_document->>'vat_rate')::numeric,0)/100,2) ELSE 0 END; grand:=round(taxable+vat,2);
 d:=(p_document-'pdf_settings'-'cloud_saved'-'automatic_number')||jsonb_build_object('number',serial,'created_at',created,'updated_at',now(),'totals',jsonb_build_object('subtotal',sub,'discount',disc,'taxable',taxable,'vat',vat,'total',grand));
 INSERT INTO public.cloud_documents(id,owner_id,type,serial_number,customer_name,document_date,total,data,pdf_settings,created_at)
 VALUES(docid,uid,kind,serial,trim(p_document#>>'{customer,company_name}'),(p_document->>'date')::date,grand,d,p_settings,created)
 ON CONFLICT(id) DO UPDATE SET customer_name=excluded.customer_name,document_date=excluded.document_date,total=excluded.total,data=excluded.data,pdf_settings=excluded.pdf_settings,updated_at=now();
 RETURN d||jsonb_build_object('cloud_saved',true,'pdf_settings',p_settings,'automatic_number',false);
END $$;

CREATE OR REPLACE FUNCTION public.migrate_local_documents(p_documents jsonb,p_settings jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d jsonb; c integer:=0;
BEGIN
 PERFORM public.require_approved_member();
 IF jsonb_typeof(p_documents) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid document backup.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-delivery_note'));
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-tax_invoice'));
 FOR d IN SELECT value FROM jsonb_array_elements(p_documents) LOOP
  PERFORM public.save_cloud_document(d,p_settings,false,true); c:=c+1;
 END LOOP;
 RETURN c;
END $$;

CREATE OR REPLACE FUNCTION public.delete_cloud_document(p_id text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.cloud_documents;
BEGIN
 PERFORM public.require_approved_member();
 SELECT * INTO d FROM public.cloud_documents WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document not found.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ain-documents-'||d.type));
 UPDATE public.cloud_documents SET deleted_at=now(),updated_at=now() WHERE id=p_id;
 UPDATE public.document_serial_registry SET status='deleted' WHERE original_document_id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.list_public_document_history(p_offset integer DEFAULT 0)
RETURNS TABLE(document_type text,serial_number text,document_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$
 SELECT d.type,d.serial_number,d.document_date
 FROM public.cloud_documents d
 WHERE d.deleted_at IS NULL AND public.is_approved_member(auth.uid())
 ORDER BY d.type,d.serial_number
 LIMIT 500 OFFSET greatest(0,coalesce(p_offset,0))
$$;
REVOKE ALL ON FUNCTION public.list_public_document_history(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_public_document_history(integer) TO authenticated;
COMMENT ON FUNCTION public.list_public_document_history(integer) IS 'Serial/date projection, approved members only.';
CREATE TABLE public.ai_usage_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 user_id uuid,
 feature text NOT NULL DEFAULT 'po_extraction',
 model text NOT NULL DEFAULT '',
 file_name text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'success',
 prompt_tokens integer NOT NULL DEFAULT 0,
 cached_tokens integer NOT NULL DEFAULT 0,
 completion_tokens integer NOT NULL DEFAULT 0,
 credits numeric(12,6) NOT NULL DEFAULT 0
);
GRANT ALL ON public.ai_usage_events TO service_role;
ALTER TABLE public.ai_usage_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX ai_usage_events_created_at_idx ON public.ai_usage_events(created_at DESC);

CREATE FUNCTION public.owner_usage_summary() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
 IF NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can view usage.'; END IF;
 RETURN jsonb_build_object(
  'generated_at', now(),
  'month_start', month_start,
  'ai_month', (SELECT jsonb_build_object('count', count(*), 'credits', coalesce(sum(credits),0), 'prompt_tokens', coalesce(sum(prompt_tokens),0), 'completion_tokens', coalesce(sum(completion_tokens),0)) FROM public.ai_usage_events WHERE created_at >= month_start),
  'ai_today', (SELECT jsonb_build_object('count', count(*), 'credits', coalesce(sum(credits),0)) FROM public.ai_usage_events WHERE created_at >= day_start),
  'ai_all', (SELECT jsonb_build_object('count', count(*), 'credits', coalesce(sum(credits),0)) FROM public.ai_usage_events),
  'db_bytes', pg_database_size(current_database()),
  'tables', jsonb_build_object(
   'documents', (SELECT count(*) FROM public.cloud_documents WHERE deleted_at IS NULL),
   'invoices', (SELECT count(*) FROM public.cloud_documents WHERE deleted_at IS NULL AND type = 'tax_invoice'),
   'delivery_notes', (SELECT count(*) FROM public.cloud_documents WHERE deleted_at IS NULL AND type = 'delivery_note'),
   'deleted_documents', (SELECT count(*) FROM public.cloud_documents WHERE deleted_at IS NOT NULL),
   'members', (SELECT count(*) FROM public.workspace_members),
   'ai_events', (SELECT count(*) FROM public.ai_usage_events)),
  'documents_bytes', pg_total_relation_size('public.cloud_documents')
 );
END $$;
REVOKE ALL ON FUNCTION public.owner_usage_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_usage_summary() TO authenticated;

CREATE FUNCTION public.owner_list_ai_usage(p_limit integer DEFAULT 50)
RETURNS TABLE(id uuid, created_at timestamptz, email text, file_name text, model text, status text, prompt_tokens integer, completion_tokens integer, credits numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(), 'owner') THEN RAISE EXCEPTION 'Only the owner can view usage.'; END IF;
 RETURN QUERY SELECT e.id, e.created_at, coalesce(m.email, ''), e.file_name, e.model, e.status, e.prompt_tokens, e.completion_tokens, e.credits
  FROM public.ai_usage_events e LEFT JOIN public.workspace_members m ON m.user_id = e.user_id
  ORDER BY e.created_at DESC LIMIT least(greatest(coalesce(p_limit, 50), 1), 200);
END $$;
REVOKE ALL ON FUNCTION public.owner_list_ai_usage(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_list_ai_usage(integer) TO authenticated;
CREATE TABLE public.profit_loss_records (
 id text PRIMARY KEY,
 customer_name text NOT NULL CHECK (length(trim(customer_name)) > 0),
 invoice_number text NOT NULL CHECK (length(trim(invoice_number)) > 0),
 po_number text NOT NULL DEFAULT '',
 invoice_date date NOT NULL,
 invoice_amount numeric NOT NULL CHECK (invoice_amount >= 0),
 costs numeric[] NOT NULL CHECK (cardinality(costs) >= 3 AND 0 <= ALL(costs)),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.profit_loss_records TO authenticated;
GRANT ALL ON public.profit_loss_records TO service_role;
ALTER TABLE public.profit_loss_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY approved_member_financial_reads ON public.profit_loss_records FOR SELECT TO authenticated USING (public.is_approved_member((SELECT auth.uid())));
CREATE POLICY approved_member_financial_inserts ON public.profit_loss_records FOR INSERT TO authenticated WITH CHECK (public.is_approved_member((SELECT auth.uid())) AND deleted_at IS NULL);
CREATE POLICY approved_member_financial_updates ON public.profit_loss_records FOR UPDATE TO authenticated USING (public.is_approved_member((SELECT auth.uid())) AND deleted_at IS NULL) WITH CHECK (public.is_approved_member((SELECT auth.uid())));
CREATE INDEX profit_loss_records_invoice_date_idx ON public.profit_loss_records (invoice_date DESC, id);
-- Keep the 0002 behavior: every signup is pending; no signup is promoted automatically.
CREATE OR REPLACE FUNCTION public.handle_new_workspace_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'member') ON CONFLICT DO NOTHING;
 INSERT INTO public.workspace_members(user_id, email, status, decided_at, decided_by)
 VALUES (NEW.id, coalesce(NEW.email, ''), 'pending', NULL, NULL) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.handle_new_workspace_user() FROM PUBLIC, anon, authenticated;

-- Equivalent to migration 0005's final membership-read policy, without its unsafe first-signup owner trigger.
DROP POLICY own_membership_reads ON public.workspace_members;
DROP POLICY owner_membership_reads ON public.workspace_members;
CREATE POLICY membership_reads ON public.workspace_members FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR public.has_role((select auth.uid()), 'owner'));
COMMIT;