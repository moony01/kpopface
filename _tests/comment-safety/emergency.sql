BEGIN;

-- Synthetic candidate only. It assumes the roles and password format in baseline.sql.
-- A production migration needs a separately verified schema, hash format, and grants.
CREATE SCHEMA kft_comments_fixture_private AUTHORIZATION kft_comments_fixture_owner;
CREATE SCHEMA kft_comments_fixture_crypto;
CREATE EXTENSION pgcrypto WITH SCHEMA kft_comments_fixture_crypto;
GRANT USAGE ON SCHEMA kft_comments_fixture_crypto TO kft_comments_fixture_owner;

SET LOCAL ROLE kft_comments_fixture_owner;

REVOKE ALL ON public.kft_comments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.kft_comments_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, created_at, nickname, content, face_type, parent_id)
    ON public.kft_comments TO anon, authenticated;
GRANT INSERT (nickname, password, content, face_type, parent_id)
    ON public.kft_comments TO anon, authenticated;
GRANT USAGE ON SEQUENCE public.kft_comments_id_seq TO anon, authenticated;

ALTER TABLE public.kft_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY kft_public_comment_fields ON public.kft_comments
    FOR SELECT TO anon, authenticated USING (true);

ALTER TABLE public.kft_comments
    ADD COLUMN deleted_at timestamptz,
    DROP CONSTRAINT kft_comments_parent_id_fkey,
    ADD CONSTRAINT kft_comments_parent_id_fkey
        FOREIGN KEY (parent_id) REFERENCES public.kft_comments(id) ON DELETE RESTRICT;
CREATE INDEX kft_comments_parent_idx ON public.kft_comments (parent_id);
CREATE POLICY kft_insert_public_comment ON public.kft_comments
    FOR INSERT TO anon, authenticated WITH CHECK (deleted_at IS NULL);


-- Prehash to a fixed length before bcrypt so long multibyte values are not truncated.
CREATE FUNCTION kft_comments_fixture_private.password_digest(password_input text, salt text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
    SELECT kft_comments_fixture_crypto.crypt(
        encode(kft_comments_fixture_crypto.digest(password_input, 'sha256'), 'hex'), salt
    );
$$;

-- Convert the synthetic baseline's cleartext fixtures only.
UPDATE public.kft_comments
SET password = kft_comments_fixture_private.password_digest(
    password, kft_comments_fixture_crypto.gen_salt('bf', 10)
);

-- Transform the existing client payload without granting access to stored credentials.
CREATE FUNCTION kft_comments_fixture_private.prepare_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF nullif(btrim(NEW.nickname), '') IS NULL OR length(NEW.nickname) > 50
        OR nullif(btrim(NEW.password), '') IS NULL OR length(NEW.password) > 20
        OR nullif(btrim(NEW.content), '') IS NULL OR length(NEW.content) > 500
        OR NEW.face_type IS NULL OR NEW.face_type NOT IN ('SM', 'JYP', 'YG', 'unknown')
    THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Invalid comment input';
    END IF;

    IF NEW.parent_id IS NOT NULL THEN
        -- Serialize accepting a reply with deletion of that root.
        PERFORM id FROM public.kft_comments AS parent
        WHERE parent.id = NEW.parent_id AND parent.parent_id IS NULL
            AND parent.deleted_at IS NULL
        FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Reply target is unavailable';
        END IF;
    END IF;

    NEW.nickname := btrim(NEW.nickname);
    NEW.content := btrim(NEW.content);
    NEW.password := kft_comments_fixture_private.password_digest(
        NEW.password, kft_comments_fixture_crypto.gen_salt('bf', 10)
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER kft_prepare_comment BEFORE INSERT ON public.kft_comments
    FOR EACH ROW EXECUTE FUNCTION kft_comments_fixture_private.prepare_comment();
REVOKE ALL ON FUNCTION kft_comments_fixture_private.prepare_comment() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.update_comment(row_id bigint, password_input text, new_content text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF nullif(password_input, '') IS NULL OR length(password_input) > 4096
        OR nullif(btrim(new_content), '') IS NULL OR length(new_content) > 500
    THEN
        RETURN false;
    END IF;

    UPDATE public.kft_comments AS c
    SET content = btrim(new_content)
    WHERE c.id = row_id AND c.deleted_at IS NULL
        AND c.password = kft_comments_fixture_private.password_digest(password_input, NULLIF(c.password, ''));
    RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_comment(row_id bigint, password_input text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF nullif(password_input, '') IS NULL OR length(password_input) > 4096 THEN
        RETURN false;
    END IF;

    PERFORM id FROM public.kft_comments AS c
    WHERE c.id = row_id AND c.deleted_at IS NULL
        AND c.password = kft_comments_fixture_private.password_digest(password_input, NULLIF(c.password, ''))
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF EXISTS (SELECT 1 FROM public.kft_comments AS reply WHERE reply.parent_id = row_id) THEN
        -- Keep the original ID and order, and remove the author's public content and credential.
        UPDATE public.kft_comments SET nickname = '', content = '', face_type = 'unknown',
            password = '', deleted_at = now()
        WHERE id = row_id;
    ELSE
        DELETE FROM public.kft_comments WHERE id = row_id;
    END IF;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.update_comment(bigint, text, text), public.delete_comment(bigint, text)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_comment(bigint, text, text), public.delete_comment(bigint, text)
    TO anon, authenticated;

COMMIT;
