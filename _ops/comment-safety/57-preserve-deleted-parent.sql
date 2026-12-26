-- Operator migration for Kpopface only. Apply after the catalog review in this directory.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.kft_comments IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE
    table_owner oid;
    row_type text;
    api_role text;
    api_function record;
    readable_columns constant text[] := ARRAY['id','created_at','updated_at','nickname','content','face_type','parent_id'];
    insert_columns constant text[] := ARRAY['nickname','password','content','face_type','parent_id'];
BEGIN
    SELECT relowner INTO STRICT table_owner FROM pg_catalog.pg_class
    WHERE oid = 'public.kft_comments'::regclass;

    SELECT pg_catalog.format_type(atttypid, NULL) INTO STRICT row_type
    FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.kft_comments'::regclass AND attname = 'id' AND NOT attisdropped;

    IF row_type NOT IN ('integer', 'bigint') OR table_owner <> current_user::regrole THEN
        RAISE EXCEPTION '57: unexpected comment ID type or migration role';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = 'public.kft_comments'::regclass AND attname = 'updated_at'
            AND NOT attisdropped AND atttypid = 'timestamptz'::regtype
            AND attnotnull AND atthasdef AND attgenerated = ''
    ) THEN
        RAISE EXCEPTION '57: expected updated_at timestamp with time zone, not null with default';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_class
        WHERE oid = 'public.kft_comments'::regclass AND relrowsecurity AND NOT relforcerowsecurity
    ) THEN
        RAISE EXCEPTION '57: expected existing RLS and owner-managed RPCs';
    END IF;

    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
        IF pg_catalog.has_column_privilege(api_role, 'public.kft_comments', 'password', 'SELECT')
            OR EXISTS (SELECT 1 FROM unnest(readable_columns) AS col(name)
                       WHERE NOT pg_catalog.has_column_privilege(api_role, 'public.kft_comments', col.name, 'SELECT'))
            OR EXISTS (SELECT 1 FROM unnest(insert_columns) AS col(name)
                       WHERE NOT pg_catalog.has_column_privilege(api_role, 'public.kft_comments', col.name, 'INSERT'))
        THEN
            RAISE EXCEPTION '57: existing column permissions do not match the public comment contract';
        END IF;

        -- RLS defaults to deny. Stop on bypass or any applicable permissive
        -- policy for a granted write, without guessing which rows it permits.
        IF EXISTS (
            SELECT 1 FROM pg_catalog.pg_roles AS r
            WHERE r.rolname = api_role
                AND (r.rolsuper OR r.rolbypassrls OR pg_catalog.pg_has_role(r.oid, table_owner, 'USAGE'))
        ) OR EXISTS (
            SELECT 1 FROM pg_catalog.pg_policy AS p
            WHERE p.polrelid = 'public.kft_comments'::regclass AND p.polpermissive
                AND (0 = ANY(p.polroles) OR EXISTS (
                    SELECT 1 FROM unnest(p.polroles) AS target(role_oid)
                    WHERE pg_catalog.pg_has_role(api_role, target.role_oid, 'USAGE')
                ))
                AND (
                    (p.polcmd IN ('w', '*') AND pg_catalog.has_any_column_privilege(api_role, p.polrelid, 'UPDATE'))
                    OR (p.polcmd IN ('d', '*') AND pg_catalog.has_table_privilege(api_role, p.polrelid, 'DELETE'))
                )
        ) THEN
            RAISE EXCEPTION '57: direct comment changes must be blocked by RLS for %', api_role;
        END IF;
    END LOOP;

    -- Keep the same function OIDs, API signatures, owners and execution ACLs.
    FOR api_function IN
        SELECT p.oid, p.proname, p.proargnames, p.proowner, p.prosecdef, p.prorettype
        FROM pg_catalog.pg_proc AS p
        WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('update_comment', 'delete_comment')
    LOOP
        IF api_function.proowner <> table_owner OR NOT api_function.prosecdef
            OR api_function.prorettype <> 'boolean'::regtype
            OR (
                api_function.proname = 'update_comment'
                AND (api_function.oid IS DISTINCT FROM to_regprocedure(format('public.update_comment(%s,text,text)', row_type))
                    OR api_function.proargnames IS DISTINCT FROM ARRAY['row_id','password_input','new_content'])
            ) OR (
                api_function.proname = 'delete_comment'
                AND (api_function.oid IS DISTINCT FROM to_regprocedure(format('public.delete_comment(%s,text)', row_type))
                    OR api_function.proargnames IS DISTINCT FROM ARRAY['row_id','password_input'])
            )
            OR NOT pg_catalog.has_function_privilege('anon', api_function.oid, 'EXECUTE')
            OR NOT pg_catalog.has_function_privilege('authenticated', api_function.oid, 'EXECUTE')
        THEN
            RAISE EXCEPTION '57: unexpected comment management RPC contract';
        END IF;
    END LOOP;

    IF (SELECT count(*) FROM pg_catalog.pg_proc
        WHERE pronamespace = 'public'::regnamespace AND proname IN ('update_comment','delete_comment')) <> 2 THEN
        RAISE EXCEPTION '57: expected exactly two comment management RPCs';
    END IF;

    ALTER TABLE public.kft_comments ADD COLUMN deleted_at timestamptz;

    EXECUTE format($ddl$
        CREATE OR REPLACE FUNCTION public.update_comment(row_id %1$s, password_input text, new_content text)
        RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
        BEGIN
            IF nullif(password_input, '') IS NULL OR nullif(btrim(new_content), '') IS NULL THEN
                RETURN false;
            END IF;

            UPDATE public.kft_comments AS c
            SET content = new_content, updated_at = now()
            WHERE c.id = row_id AND c.deleted_at IS NULL AND c.password = password_input;
            RETURN FOUND;
        END;
        $body$
    $ddl$, row_type);

    EXECUTE format($ddl$
        CREATE OR REPLACE FUNCTION public.delete_comment(row_id %1$s, password_input text)
        RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $body$
        BEGIN
            IF nullif(password_input, '') IS NULL THEN
                RETURN false;
            END IF;

            PERFORM c.id FROM public.kft_comments AS c
            WHERE c.id = row_id AND c.deleted_at IS NULL AND c.password = password_input
            FOR UPDATE;
            IF NOT FOUND THEN
                RETURN false;
            END IF;

            IF EXISTS (SELECT 1 FROM public.kft_comments AS r WHERE r.parent_id = row_id) THEN
                -- Only public display fields are cleared. Keep the ID, timestamp, and private credential.
                UPDATE public.kft_comments
                SET nickname = '', content = '', face_type = 'unknown', deleted_at = now()
                WHERE id = row_id;
            ELSE
                DELETE FROM public.kft_comments WHERE id = row_id;
            END IF;
            RETURN true;
        END;
        $body$
    $ddl$, row_type);
END
$migration$;

CREATE SCHEMA kft_comment_57;
REVOKE ALL ON SCHEMA kft_comment_57 FROM PUBLIC, anon, authenticated;

-- Existing column grants and INSERT policies still govern this direct write.
-- A key-share lock serializes accepting a reply with deleting its parent.
CREATE FUNCTION kft_comment_57.check_reply_parent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.deleted_at IS NOT NULL THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A new comment cannot start deleted';
    END IF;
    IF NEW.parent_id IS NOT NULL THEN
        PERFORM p.id FROM public.kft_comments AS p
        WHERE p.id = NEW.parent_id AND p.parent_id IS NULL AND p.deleted_at IS NULL
        FOR KEY SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Reply target is unavailable';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION kft_comment_57.check_reply_parent() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER kft_check_reply_parent_57 BEFORE INSERT ON public.kft_comments
    FOR EACH ROW EXECUTE FUNCTION kft_comment_57.check_reply_parent();

NOTIFY pgrst, 'reload schema';
COMMIT;
