-- Isolated release fixture. RLS denies direct changes despite the table grants.
SET ROLE kft_comments_fixture_owner;

ALTER TABLE public.kft_comments ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.update_comment(row_id bigint, password_input text, new_content text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    WITH changed AS (
        UPDATE public.kft_comments
        SET content = new_content, updated_at = now()
        WHERE id = row_id AND password = password_input
        RETURNING id
    )
    SELECT EXISTS (SELECT 1 FROM changed);
$$;

REVOKE ALL ON public.kft_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, created_at, updated_at, nickname, content, face_type, parent_id), INSERT, UPDATE, DELETE
    ON public.kft_comments TO anon, authenticated;
ALTER TABLE public.kft_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY kft_fixture_read ON public.kft_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY kft_fixture_insert ON public.kft_comments FOR INSERT TO anon, authenticated WITH CHECK (true);

REVOKE ALL ON FUNCTION public.update_comment(bigint, text, text), public.delete_comment(bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_comment(bigint, text, text), public.delete_comment(bigint, text)
    TO anon, authenticated;

RESET ROLE;

-- The operator is the existing table owner. Fixture objects remain in the isolated database.
ALTER TABLE public.kft_comments OWNER TO fixture_admin;
ALTER FUNCTION public.update_comment(bigint, text, text) OWNER TO fixture_admin;
ALTER FUNCTION public.delete_comment(bigint, text) OWNER TO fixture_admin;
