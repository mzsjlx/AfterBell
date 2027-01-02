BEGIN;

-- A post belongs to one teaching group. Replies use the same group as their parent.
CREATE TABLE public.feed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  group_id uuid NOT NULL,
  member_id uuid NOT NULL,
  link_id uuid NOT NULL,
  parent_id uuid,
  body text,
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  CHECK (body IS NULL OR length(btrim(body)) BETWEEN 1 AND 1000),
  UNIQUE (workspace_id, group_id, id),
  FOREIGN KEY (workspace_id, member_id) REFERENCES public.workspace_members(workspace_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (workspace_id, group_id) REFERENCES public.teaching_groups(workspace_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (workspace_id, group_id, parent_id) REFERENCES public.feed_posts(workspace_id, group_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX feed_posts_workspace_id_group_id_parent_id_created_at_idx
  ON public.feed_posts(workspace_id, group_id, parent_id, created_at);

CREATE TABLE public.feed_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  group_id uuid NOT NULL,
  post_id uuid NOT NULL,
  member_id uuid NOT NULL,
  link_id uuid NOT NULL,
  active boolean NOT NULL,
  UNIQUE (workspace_id, post_id, link_id),
  FOREIGN KEY (workspace_id, member_id) REFERENCES public.workspace_members(workspace_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY (workspace_id, group_id, post_id) REFERENCES public.feed_posts(workspace_id, group_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT
);

DO $policies$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['feed_posts','feed_likes']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
    EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
    EXECUTE format('CREATE POLICY community_space ON public.%I TO afterbell_app
      USING (workspace_id=(SELECT public.academic_scope()))
      WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
  END LOOP;
END;
$policies$;

GRANT UPDATE (body) ON public.feed_posts TO afterbell_app;
GRANT UPDATE (active) ON public.feed_likes TO afterbell_app;
COMMIT;
