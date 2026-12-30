BEGIN;

CREATE TABLE public.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name text NOT NULL CHECK (btrim(display_name) <> ''),
    disabled_at timestamptz(3),
    created_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE public.schools (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (btrim(name) <> ''),
    created_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE public.workspaces (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    school_id uuid UNIQUE REFERENCES public.schools(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    owner_id uuid REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    created_at timestamptz(3) NOT NULL DEFAULT now(),
    CONSTRAINT workspace_one_owner CHECK (num_nonnulls(school_id, owner_id) = 1)
);
CREATE INDEX workspaces_owner_id_idx ON public.workspaces(owner_id);

CREATE TABLE public.workspace_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    active boolean NOT NULL DEFAULT true,
    valid_from timestamptz(3) NOT NULL DEFAULT now(),
    valid_until timestamptz(3),
    CONSTRAINT membership_period CHECK (valid_until IS NULL OR valid_until > valid_from),
    UNIQUE (workspace_id, user_id),
    UNIQUE (workspace_id, id)
);
CREATE INDEX workspace_members_user_id_idx ON public.workspace_members(user_id);

-- One course code can occur in multiple schools. Its creator must belong to the same space.
CREATE TABLE public.courses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL,
    created_by_member_id uuid NOT NULL,
    code text NOT NULL CHECK (btrim(code) <> ''),
    name text NOT NULL CHECK (btrim(name) <> ''),
    created_at timestamptz(3) NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, code),
    FOREIGN KEY (workspace_id, created_by_member_id)
        REFERENCES public.workspace_members(workspace_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX courses_workspace_id_created_by_member_id_idx
    ON public.courses(workspace_id, created_by_member_id);

-- Apply grants only to these tables. Authentication and migration metadata stay private.
DO $policies$
DECLARE
    relation_name text;
BEGIN
    FOREACH relation_name IN ARRAY ARRAY['users', 'schools', 'workspaces', 'workspace_members', 'courses']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', relation_name);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', relation_name);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', relation_name);
        EXECUTE format('GRANT SELECT ON public.%I TO afterbell_app, afterbell_auditor', relation_name);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', relation_name);
        EXECUTE format('CREATE POLICY audit ON public.%I FOR SELECT TO afterbell_auditor USING (true)', relation_name);
    END LOOP;
END;
$policies$;

-- Only a trusted backend may set both transaction-local values after verifying its session.
-- A cleared custom setting can read as an empty string on a reused connection.
CREATE POLICY own_profile ON public.users FOR SELECT TO afterbell_app
    USING (id = nullif(current_setting('app.user_id', true), '')::uuid AND disabled_at IS NULL);

CREATE POLICY own_active_membership ON public.workspace_members FOR SELECT TO afterbell_app
    USING (
        workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
        AND user_id = nullif(current_setting('app.user_id', true), '')::uuid
        AND active
        AND valid_from <= statement_timestamp()
        AND (valid_until IS NULL OR valid_until > statement_timestamp())
        AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = workspace_members.user_id)
    );

-- Each EXISTS uses the querying role and inherits the membership policy above.
CREATE POLICY current_space ON public.workspaces FOR SELECT TO afterbell_app
    USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = workspaces.id));
CREATE POLICY current_school ON public.schools FOR SELECT TO afterbell_app
    USING (EXISTS (SELECT 1 FROM public.workspaces w WHERE w.school_id = schools.id));
CREATE POLICY course_in_space ON public.courses FOR SELECT TO afterbell_app
    USING (EXISTS (SELECT 1 FROM public.workspace_members m WHERE m.workspace_id = courses.workspace_id));

-- P01 exercises a scoped write. No course endpoint is exposed until P03 authorizes teachers.
GRANT INSERT (workspace_id, created_by_member_id, code, name) ON public.courses TO afterbell_app;
CREATE POLICY create_own_course ON public.courses FOR INSERT TO afterbell_app
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.workspace_members m
        WHERE m.workspace_id = courses.workspace_id AND m.id = courses.created_by_member_id
    ));

COMMIT;
