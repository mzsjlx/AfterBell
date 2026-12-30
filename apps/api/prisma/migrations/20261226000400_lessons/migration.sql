BEGIN;

-- CreateTable
CREATE TABLE "lessons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "ended_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "code_nonce" UUID NOT NULL DEFAULT gen_random_uuid(),
    "expires_at" TIMESTAMPTZ(3),

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_groups" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "lesson_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "number" TEXT NOT NULL,

    CONSTRAINT "lesson_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT NOT NULL,
    "to_status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "attendance_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_receipts" (
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "body_hash" TEXT NOT NULL,
    "lesson_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "lesson_receipts_pkey" PRIMARY KEY ("workspace_id","member_id","request_key")
);

-- CreateTable
CREATE TABLE "lesson_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "lesson_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkin_limits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "window_start" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "checkin_limits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lessons_workspace_id_teacher_id_started_at_idx" ON "lessons"("workspace_id", "teacher_id", "started_at");

-- CreateIndex
CREATE INDEX "lessons_workspace_id_ended_at_started_at_idx" ON "lessons"("workspace_id", "ended_at", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "lessons_workspace_id_id_key" ON "lessons"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "lesson_groups_workspace_id_group_id_assignment_id_idx" ON "lesson_groups"("workspace_id", "group_id", "assignment_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_groups_workspace_id_lesson_id_group_id_key" ON "lesson_groups"("workspace_id", "lesson_id", "group_id");

-- CreateIndex
CREATE INDEX "lesson_members_workspace_id_member_id_lesson_id_idx" ON "lesson_members"("workspace_id", "member_id", "lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_members_workspace_id_lesson_id_member_id_key" ON "lesson_members"("workspace_id", "lesson_id", "member_id");

-- CreateIndex
CREATE INDEX "attendance_workspace_id_lesson_id_status_idx" ON "attendance"("workspace_id", "lesson_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_workspace_id_lesson_id_member_id_key" ON "attendance"("workspace_id", "lesson_id", "member_id");

-- CreateIndex
CREATE INDEX "attendance_changes_workspace_id_lesson_id_member_id_created_idx" ON "attendance_changes"("workspace_id", "lesson_id", "member_id", "created_at");

-- CreateIndex
CREATE INDEX "lesson_receipts_workspace_id_lesson_id_idx" ON "lesson_receipts"("workspace_id", "lesson_id");

-- CreateIndex
CREATE INDEX "lesson_events_workspace_id_created_at_idx" ON "lesson_events"("workspace_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_events_workspace_id_lesson_id_version_key" ON "lesson_events"("workspace_id", "lesson_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "checkin_limits_workspace_id_lesson_id_member_id_key" ON "checkin_limits"("workspace_id", "lesson_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "teaching_assignments_workspace_id_group_id_id_key" ON "teaching_assignments"("workspace_id", "group_id", "id");

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_groups" ADD CONSTRAINT "lesson_groups_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_groups" ADD CONSTRAINT "lesson_groups_workspace_id_group_id_assignment_id_fkey" FOREIGN KEY ("workspace_id", "group_id", "assignment_id") REFERENCES "teaching_assignments"("workspace_id", "group_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_members" ADD CONSTRAINT "lesson_members_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_members" ADD CONSTRAINT "lesson_members_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_workspace_id_actor_id_fkey" FOREIGN KEY ("workspace_id", "actor_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_receipts" ADD CONSTRAINT "lesson_receipts_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_receipts" ADD CONSTRAINT "lesson_receipts_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_events" ADD CONSTRAINT "lesson_events_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_events" ADD CONSTRAINT "lesson_events_workspace_id_actor_id_fkey" FOREIGN KEY ("workspace_id", "actor_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checkin_limits" ADD CONSTRAINT "checkin_limits_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.lessons ADD CHECK (version > 0 AND ended_at >= started_at);
ALTER TABLE public.lesson_members ADD CHECK (btrim(number) <> '' AND btrim(name) <> '');
ALTER TABLE public.attendance ADD CHECK (status IN ('absent', 'present', 'pending', 'rejected'));
ALTER TABLE public.attendance_changes ADD CHECK (
    from_status IN ('absent', 'present', 'pending', 'rejected') AND
    to_status IN ('absent', 'present', 'pending', 'rejected') AND btrim(action) <> ''
);
ALTER TABLE public.lesson_receipts ADD CHECK (version > 0 AND btrim(action) <> '' AND btrim(body_hash) <> '');
ALTER TABLE public.lesson_events ADD CHECK (version > 0 AND btrim(action) <> '');
ALTER TABLE public.checkin_limits ADD CHECK (attempts >= 0);

-- Only one ongoing class per group, even if different teachers start simultaneously.
CREATE UNIQUE INDEX active_lesson_group ON public.lesson_groups (workspace_id, group_id)
    WHERE closed_at IS NULL;

-- Role, user, member and workspace have to agree. Individual lesson authorization
-- is additionally checked by the API for each command, snapshot and subscription.
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['lessons','lesson_groups','lesson_members','attendance',
                             'attendance_changes','lesson_receipts','lesson_events','checkin_limits']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY lesson_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;

-- Check-in secrets, personal records, attempts and receipts are unavailable to the auditor.
CREATE POLICY audit ON public.lessons FOR SELECT TO afterbell_auditor USING (true);
GRANT SELECT (id,workspace_id,started_at,ended_at,version) ON public.lessons TO afterbell_auditor;
CREATE POLICY own_receipt ON public.lesson_receipts AS RESTRICTIVE TO afterbell_app
    USING (member_id=nullif(current_setting('app.member_id', true),'')::uuid)
    WITH CHECK (member_id=nullif(current_setting('app.member_id', true),'')::uuid);

-- Preserve the original roster, audit trail and idempotency receipts.
GRANT UPDATE (ended_at,version,code_nonce,expires_at) ON public.lessons TO afterbell_app;
GRANT UPDATE (closed_at) ON public.lesson_groups TO afterbell_app;
GRANT UPDATE (status,updated_at) ON public.attendance TO afterbell_app;
GRANT UPDATE (attempts,window_start) ON public.checkin_limits TO afterbell_app;
COMMIT;
