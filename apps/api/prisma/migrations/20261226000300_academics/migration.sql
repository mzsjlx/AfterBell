BEGIN;

-- AlterTable
ALTER TABLE "workspace_invitations" ADD COLUMN     "class_id" UUID,
ADD COLUMN     "display_name" TEXT,
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid();

-- CreateTable
CREATE TABLE "terms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,

    CONSTRAINT "terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_classes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "college" TEXT NOT NULL,
    "major" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "admin_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "class_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_offerings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,

    CONSTRAINT "course_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "offering_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_min" INTEGER NOT NULL,
    "end_min" INTEGER NOT NULL,
    "room" TEXT NOT NULL,

    CONSTRAINT "teaching_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "can_publish" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "teaching_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_invites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_by" UUID NOT NULL,

    CONSTRAINT "group_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "body_hash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "academic_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_rosters" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "captured_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "lesson_rosters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "terms_workspace_id_starts_on_idx" ON "terms"("workspace_id", "starts_on");

-- CreateIndex
CREATE UNIQUE INDEX "terms_workspace_id_id_key" ON "terms"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "terms_workspace_id_name_key" ON "terms"("workspace_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "admin_classes_workspace_id_id_key" ON "admin_classes"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "admin_classes_workspace_id_college_major_name_key" ON "admin_classes"("workspace_id", "college", "major", "name");

-- CreateIndex
CREATE INDEX "class_members_workspace_id_member_id_started_at_idx" ON "class_members"("workspace_id", "member_id", "started_at");

-- CreateIndex
CREATE INDEX "class_members_workspace_id_class_id_ended_at_idx" ON "class_members"("workspace_id", "class_id", "ended_at");

-- CreateIndex
CREATE INDEX "course_offerings_workspace_id_term_id_idx" ON "course_offerings"("workspace_id", "term_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offerings_workspace_id_id_key" ON "course_offerings"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offerings_workspace_id_course_id_term_id_key" ON "course_offerings"("workspace_id", "course_id", "term_id");

-- CreateIndex
CREATE UNIQUE INDEX "teaching_groups_workspace_id_id_key" ON "teaching_groups"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "teaching_groups_workspace_id_offering_id_name_key" ON "teaching_groups"("workspace_id", "offering_id", "name");

-- CreateIndex
CREATE INDEX "teaching_assignments_workspace_id_member_id_status_ended_at_idx" ON "teaching_assignments"("workspace_id", "member_id", "status", "ended_at");

-- CreateIndex
CREATE INDEX "teaching_assignments_workspace_id_group_id_status_idx" ON "teaching_assignments"("workspace_id", "group_id", "status");

-- CreateIndex
CREATE INDEX "enrollments_workspace_id_member_id_ended_at_idx" ON "enrollments"("workspace_id", "member_id", "ended_at");

-- CreateIndex
CREATE INDEX "enrollments_workspace_id_group_id_started_at_idx" ON "enrollments"("workspace_id", "group_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "group_invites_token_hash_key" ON "group_invites"("token_hash");

-- CreateIndex
CREATE INDEX "group_invites_workspace_id_group_id_expires_at_idx" ON "group_invites"("workspace_id", "group_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "academic_actions_workspace_id_member_id_request_key_key" ON "academic_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_rosters_workspace_id_lesson_id_group_id_key" ON "lesson_rosters"("workspace_id", "lesson_id", "group_id");

-- CreateIndex
CREATE UNIQUE INDEX "courses_workspace_id_id_key" ON "courses"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_invitations_id_key" ON "workspace_invitations"("id");

-- CreateIndex
CREATE INDEX "workspace_invitations_workspace_id_used_by_role_idx" ON "workspace_invitations"("workspace_id", "used_by", "role");

-- AddForeignKey
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_class_id_fkey" FOREIGN KEY ("workspace_id", "class_id") REFERENCES "admin_classes"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "terms" ADD CONSTRAINT "terms_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "admin_classes" ADD CONSTRAINT "admin_classes_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "class_members" ADD CONSTRAINT "class_members_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "class_members" ADD CONSTRAINT "class_members_workspace_id_class_id_fkey" FOREIGN KEY ("workspace_id", "class_id") REFERENCES "admin_classes"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_workspace_id_course_id_fkey" FOREIGN KEY ("workspace_id", "course_id") REFERENCES "courses"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_workspace_id_term_id_fkey" FOREIGN KEY ("workspace_id", "term_id") REFERENCES "terms"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "teaching_groups" ADD CONSTRAINT "teaching_groups_workspace_id_offering_id_fkey" FOREIGN KEY ("workspace_id", "offering_id") REFERENCES "course_offerings"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "group_invites" ADD CONSTRAINT "group_invites_workspace_id_created_by_fkey" FOREIGN KEY ("workspace_id", "created_by") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "group_invites" ADD CONSTRAINT "group_invites_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "academic_actions" ADD CONSTRAINT "academic_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_rosters" ADD CONSTRAINT "lesson_rosters_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.terms ADD CHECK (btrim(name) <> '' AND ends_on >= starts_on);
ALTER TABLE public.admin_classes ADD CHECK (btrim(name) <> '');
ALTER TABLE public.class_members ADD CHECK (ended_at >= started_at);
ALTER TABLE public.teaching_groups ADD CHECK (
    btrim(name) <> '' AND weekday BETWEEN 1 AND 7 AND
    start_min >= 0 AND start_min < end_min AND end_min <= 1440
);
ALTER TABLE public.teaching_assignments ADD CHECK (
    kind IN ('lead','teacher') AND status IN ('pending','approved','rejected','revoked')
    AND (ended_at IS NULL OR ended_at >= started_at)
);
ALTER TABLE public.enrollments ADD CHECK (ended_at >= started_at);
ALTER TABLE public.workspace_invitations ADD CHECK (class_id IS NULL OR role = 'student');

-- Withdrawal closes an interval. Re-enrolment creates a new row, preserving history.
CREATE UNIQUE INDEX current_admin_class ON public.class_members (workspace_id, member_id)
    WHERE ended_at IS NULL;
CREATE UNIQUE INDEX current_assignment ON public.teaching_assignments (workspace_id, group_id, member_id)
    WHERE ended_at IS NULL AND status IN ('pending','approved');
CREATE UNIQUE INDEX current_enrollment ON public.enrollments (workspace_id, group_id, member_id)
    WHERE ended_at IS NULL;

-- Only return the transaction's workspace when all four identity attributes
-- still match a live membership and role. Missing context selects no rows.
CREATE FUNCTION public.academic_scope() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT m.workspace_id
      FROM public.workspace_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.member_roles r ON r.workspace_id=m.workspace_id AND r.member_id=m.id
     WHERE m.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
       AND m.id=nullif(current_setting('app.member_id',true),'')::uuid
       AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid
       AND r.role=current_setting('app.role',true) AND u.disabled_at IS NULL
       AND m.active AND m.valid_from <= statement_timestamp()
       AND (m.valid_until IS NULL OR m.valid_until > statement_timestamp())
$$;
REVOKE ALL ON FUNCTION public.academic_scope() FROM PUBLIC, afterbell_auditor;
GRANT EXECUTE ON FUNCTION public.academic_scope() TO afterbell_app;

DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['terms','admin_classes','class_members','course_offerings','teaching_groups',
                             'teaching_assignments','enrollments','group_invites','academic_actions','lesson_rosters']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('GRANT SELECT ON public.%I TO afterbell_auditor', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY audit ON public.%I FOR SELECT TO afterbell_auditor USING (true)', t);
        EXECUTE format('CREATE POLICY academic_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;

-- No delete or history rewriting. A roster or idempotency record is append-only.
GRANT UPDATE(name,starts_on,ends_on) ON public.terms TO afterbell_app;
GRANT UPDATE(name,college,major) ON public.admin_classes TO afterbell_app;
GRANT UPDATE(name,weekday,start_min,end_min,room) ON public.teaching_groups TO afterbell_app;
GRANT UPDATE(ended_at) ON public.class_members, public.enrollments TO afterbell_app;
GRANT UPDATE(status,can_publish,started_at,ended_at) ON public.teaching_assignments TO afterbell_app;
GRANT UPDATE(used_at) ON public.group_invites TO afterbell_app;
CREATE POLICY own_action ON public.academic_actions AS RESTRICTIVE TO afterbell_app
    USING (member_id=nullif(current_setting('app.member_id', true),'')::uuid)
    WITH CHECK (member_id=nullif(current_setting('app.member_id', true),'')::uuid);

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY migrate ON public.workspace_invitations TO afterbell_migrator USING (true) WITH CHECK (true);
CREATE POLICY scoped_admin ON public.workspace_invitations TO afterbell_app
    USING (workspace_id=(SELECT public.academic_scope()) AND current_setting('app.role',true)='admin')
    WITH CHECK (workspace_id=(SELECT public.academic_scope()) AND current_setting('app.role',true)='admin');
GRANT SELECT, INSERT, UPDATE(expires_at) ON public.workspace_invitations TO afterbell_app;

CREATE FUNCTION public.academic_directory()
RETURNS TABLE(member_id uuid, name text, role text, number text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT m.id, coalesce(registry.display_name, u.display_name), r.role, r.number
      FROM public.workspace_members m
      JOIN public.users u ON u.id=m.user_id
      JOIN public.member_roles r ON r.workspace_id=m.workspace_id AND r.member_id=m.id
      LEFT JOIN LATERAL (
        SELECT nullif(btrim(i.display_name),'') AS display_name
          FROM public.workspace_invitations i
         WHERE i.workspace_id=m.workspace_id AND i.used_by=m.user_id
           AND i.role=r.role AND i.number=r.number AND i.used_at IS NOT NULL
         ORDER BY i.used_at DESC, i.id LIMIT 1
      ) registry ON true
     WHERE m.workspace_id=(SELECT public.academic_scope())
       AND u.disabled_at IS NULL AND m.active AND m.valid_from<=statement_timestamp()
       AND (m.valid_until IS NULL OR m.valid_until>statement_timestamp())
$$;

-- Completes the existing auth_join grant in the caller's transaction.
-- A different administrative class must be handled as an explicit transfer.
CREATE FUNCTION public.academic_finish_join(p_user uuid, p_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    target record;
BEGIN
    IF p_user IS DISTINCT FROM nullif(current_setting('app.user_id',true),'')::uuid THEN RETURN false; END IF;
    SELECT i.workspace_id, i.class_id, m.member_id INTO target
      FROM public.workspace_invitations i
      JOIN public.auth_members(p_user) m ON m.workspace_id=i.workspace_id AND m.role=i.role AND m.number=i.number
     WHERE i.token_hash=p_hash AND i.used_by=p_user AND i.used_at IS NOT NULL;
    IF NOT FOUND THEN RETURN false; END IF;
    IF target.class_id IS NULL THEN RETURN true; END IF;
    INSERT INTO public.class_members(workspace_id,class_id,member_id)
        VALUES (target.workspace_id,target.class_id,target.member_id)
        ON CONFLICT (workspace_id,member_id) WHERE ended_at IS NULL DO NOTHING;
    RETURN EXISTS (
        SELECT 1 FROM public.class_members cm WHERE cm.workspace_id=target.workspace_id
          AND cm.member_id=target.member_id AND cm.class_id=target.class_id AND cm.ended_at IS NULL
    );
END;
$$;

-- A new student has no workspace context yet. Only a live invitation issued
-- by the personal workspace's owner can identify this target.
CREATE FUNCTION public.academic_invite_space(p_hash text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT i.workspace_id
      FROM public.group_invites i
      JOIN public.workspaces w ON w.id=i.workspace_id
      JOIN public.workspace_members m ON m.id=i.created_by AND m.workspace_id=w.id AND m.user_id=w.owner_id
      JOIN public.auth_members(w.owner_id) actor ON actor.member_id=m.id AND actor.role='teacher'
     WHERE i.token_hash=p_hash AND i.used_at IS NULL AND i.expires_at>clock_timestamp()
       AND EXISTS (
           SELECT 1 FROM public.teaching_assignments a WHERE a.workspace_id=i.workspace_id
             AND a.group_id=i.group_id AND a.member_id=i.created_by AND a.status='approved'
             AND a.started_at<=statement_timestamp() AND a.ended_at IS NULL
       )
$$;

CREATE FUNCTION public.academic_add_student(p_user uuid,p_workspace uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    token text := nullif(current_setting('app.group_invite_hash',true),'');
    membership uuid;
BEGIN
    IF p_user IS DISTINCT FROM nullif(current_setting('app.user_id',true),'')::uuid THEN RETURN NULL; END IF;
    IF p_workspace IS NULL OR p_workspace IS DISTINCT FROM public.academic_invite_space(token) THEN RETURN NULL; END IF;
    PERFORM 1 FROM public.group_invites
        WHERE token_hash=token AND workspace_id=p_workspace AND used_at IS NULL AND expires_at>clock_timestamp()
        FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    PERFORM 1 FROM public.users WHERE id=p_user AND disabled_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF EXISTS (SELECT 1 FROM public.workspaces WHERE id=p_workspace AND owner_id=p_user) THEN RETURN NULL; END IF;
    INSERT INTO public.workspace_members(workspace_id,user_id) VALUES(p_workspace,p_user)
        ON CONFLICT (workspace_id,user_id) DO NOTHING;
    SELECT id INTO membership FROM public.workspace_members
     WHERE workspace_id=p_workspace AND user_id=p_user AND active AND valid_from<=statement_timestamp()
       AND (valid_until IS NULL OR valid_until>statement_timestamp()) FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    INSERT INTO public.member_roles(workspace_id,member_id,role,number)
        VALUES(p_workspace,membership,'student','S' || upper(left(membership::text,8)))
        ON CONFLICT (member_id,role) DO NOTHING;
    RETURN membership;
END;
$$;

REVOKE ALL ON FUNCTION public.academic_directory(), public.academic_finish_join(uuid,text),
    public.academic_invite_space(text), public.academic_add_student(uuid,uuid) FROM PUBLIC, afterbell_auditor;
GRANT EXECUTE ON FUNCTION public.academic_directory(), public.academic_finish_join(uuid,text),
    public.academic_invite_space(text), public.academic_add_student(uuid,uuid) TO afterbell_app;
COMMIT;
