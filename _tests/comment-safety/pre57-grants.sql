-- Isolated model of the existing 51 public API limits. This is not an operator migration.
SET ROLE kft_comments_fixture_owner;

REVOKE ALL ON public.kft_comments FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, created_at, nickname, content, face_type, parent_id),
    INSERT (nickname, password, content, face_type, parent_id)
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
