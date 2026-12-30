BEGIN;
-- CreateTable
CREATE TABLE "community_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "result" JSONB NOT NULL,

    CONSTRAINT "community_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_teams" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "mail_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_participants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,

    CONSTRAINT "mail_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "thread" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "recipient_id" UUID,

    CONSTRAINT "mail_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "room" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "read_seq" INTEGER NOT NULL,
    "clear_seq" INTEGER NOT NULL,
    "pinned" BOOLEAN NOT NULL,
    "muted" BOOLEAN NOT NULL,

    CONSTRAINT "mail_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "url" TEXT NOT NULL DEFAULT '',
    "expires_at" TIMESTAMPTZ(3),
    "material_id" UUID,
    "revision" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "research_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_slots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "room" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "research_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "research_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "lesson_id" UUID,
    "member_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "research_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_responses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "research_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "active" BOOLEAN NOT NULL,

    CONSTRAINT "research_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preference_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "message" BOOLEAN NOT NULL,
    "lesson" BOOLEAN NOT NULL,
    "task" BOOLEAN NOT NULL,
    "quiet_mode" TEXT NOT NULL,
    "quiet_start" INTEGER NOT NULL,
    "quiet_end" INTEGER NOT NULL,
    "time_zone" TEXT NOT NULL,
    "density" TEXT NOT NULL,
    "eye_care" BOOLEAN NOT NULL,

    CONSTRAINT "preference_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "article" TEXT NOT NULL,

    CONSTRAINT "support_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "article" TEXT,
    "body" TEXT NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "reply" TEXT NOT NULL,

    CONSTRAINT "support_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "community_actions_workspace_id_member_id_request_key_key" ON "community_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE INDEX "mail_teams_workspace_id_group_id_idx" ON "mail_teams"("workspace_id", "group_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_teams_workspace_id_id_key" ON "mail_teams"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "mail_participants_workspace_id_member_id_idx" ON "mail_participants"("workspace_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_participants_workspace_id_team_id_member_id_key" ON "mail_participants"("workspace_id", "team_id", "member_id");

-- CreateIndex
CREATE INDEX "mail_messages_workspace_id_recipient_id_idx" ON "mail_messages"("workspace_id", "recipient_id");

-- CreateIndex
CREATE UNIQUE INDEX "mail_messages_workspace_id_thread_seq_key" ON "mail_messages"("workspace_id", "thread", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "mail_states_workspace_id_member_id_room_revision_key" ON "mail_states"("workspace_id", "member_id", "room", "revision");

-- CreateIndex
CREATE INDEX "research_projects_workspace_id_group_id_created_at_idx" ON "research_projects"("workspace_id", "group_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "research_projects_workspace_id_id_key" ON "research_projects"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "research_slots_workspace_id_project_id_starts_at_idx" ON "research_slots"("workspace_id", "project_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "research_slots_workspace_id_id_key" ON "research_slots"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "research_bookings_workspace_id_slot_id_cancelled_at_idx" ON "research_bookings"("workspace_id", "slot_id", "cancelled_at");

-- CreateIndex
CREATE INDEX "research_bookings_workspace_id_member_id_cancelled_at_idx" ON "research_bookings"("workspace_id", "member_id", "cancelled_at");

-- CreateIndex
CREATE INDEX "research_questions_workspace_id_group_id_created_at_idx" ON "research_questions"("workspace_id", "group_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "research_questions_workspace_id_id_key" ON "research_questions"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "research_responses_workspace_id_question_id_revision_key" ON "research_responses"("workspace_id", "question_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "research_votes_workspace_id_question_id_member_id_key" ON "research_votes"("workspace_id", "question_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "preference_versions_workspace_id_member_id_revision_key" ON "preference_versions"("workspace_id", "member_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "support_votes_workspace_id_member_id_article_key" ON "support_votes"("workspace_id", "member_id", "article");

-- CreateIndex
CREATE INDEX "support_tickets_workspace_id_member_id_created_at_idx" ON "support_tickets"("workspace_id", "member_id", "created_at");

-- CreateIndex
CREATE INDEX "support_tickets_workspace_id_created_at_idx" ON "support_tickets"("workspace_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_workspace_id_id_key" ON "support_tickets"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "support_actions_workspace_id_ticket_id_revision_key" ON "support_actions"("workspace_id", "ticket_id", "revision");

-- AddForeignKey
ALTER TABLE "community_actions" ADD CONSTRAINT "community_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_teams" ADD CONSTRAINT "mail_teams_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_teams" ADD CONSTRAINT "mail_teams_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_participants" ADD CONSTRAINT "mail_participants_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_participants" ADD CONSTRAINT "mail_participants_workspace_id_team_id_fkey" FOREIGN KEY ("workspace_id", "team_id") REFERENCES "mail_teams"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_workspace_id_recipient_id_fkey" FOREIGN KEY ("workspace_id", "recipient_id") REFERENCES "assignment_recipients"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mail_states" ADD CONSTRAINT "mail_states_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_workspace_id_material_id_revision_fkey" FOREIGN KEY ("workspace_id", "material_id", "revision") REFERENCES "resource_versions"("workspace_id", "material_id", "revision") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_slots" ADD CONSTRAINT "research_slots_workspace_id_project_id_fkey" FOREIGN KEY ("workspace_id", "project_id") REFERENCES "research_projects"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_bookings" ADD CONSTRAINT "research_bookings_workspace_id_enrollment_id_member_id_fkey" FOREIGN KEY ("workspace_id", "enrollment_id", "member_id") REFERENCES "enrollments"("workspace_id", "id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_bookings" ADD CONSTRAINT "research_bookings_workspace_id_slot_id_fkey" FOREIGN KEY ("workspace_id", "slot_id") REFERENCES "research_slots"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_questions" ADD CONSTRAINT "research_questions_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_questions" ADD CONSTRAINT "research_questions_workspace_id_lesson_id_group_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "group_id") REFERENCES "lesson_groups"("workspace_id", "lesson_id", "group_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_questions" ADD CONSTRAINT "research_questions_workspace_id_enrollment_id_member_id_fkey" FOREIGN KEY ("workspace_id", "enrollment_id", "member_id") REFERENCES "enrollments"("workspace_id", "id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_responses" ADD CONSTRAINT "research_responses_workspace_id_question_id_fkey" FOREIGN KEY ("workspace_id", "question_id") REFERENCES "research_questions"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_responses" ADD CONSTRAINT "research_responses_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_votes" ADD CONSTRAINT "research_votes_workspace_id_question_id_fkey" FOREIGN KEY ("workspace_id", "question_id") REFERENCES "research_questions"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "research_votes" ADD CONSTRAINT "research_votes_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "preference_versions" ADD CONSTRAINT "preference_versions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "support_votes" ADD CONSTRAINT "support_votes_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "support_actions" ADD CONSTRAINT "support_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "support_actions" ADD CONSTRAINT "support_actions_workspace_id_ticket_id_fkey" FOREIGN KEY ("workspace_id", "ticket_id") REFERENCES "support_tickets"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.community_actions ADD CHECK (digest ~ '^[0-9a-f]{64}$' AND jsonb_typeof(result)='object');
ALTER TABLE public.mail_teams ADD CHECK (length(btrim(title)) BETWEEN 1 AND 30);
ALTER TABLE public.mail_messages ADD CHECK (
  seq>0 AND thread ~ '^[0-9a-f]{64}$' AND length(btrim(body)) BETWEEN 1 AND 2000 AND
  kind IN ('text','notice','task','lesson') AND (kind='task')=(recipient_id IS NOT NULL)
);
ALTER TABLE public.mail_states ADD CHECK (
  room ~ '^[0-9a-f]{64}$' AND revision>0 AND clear_seq>=0 AND read_seq>=clear_seq
);
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['community_actions','mail_teams','mail_participants','mail_messages','mail_states','research_projects','research_slots','research_bookings','research_questions','research_responses','research_votes','preference_versions','support_votes','support_tickets','support_actions']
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

ALTER TABLE public.research_projects ADD CHECK (
  kind IN ('simulation','case','video','preview') AND btrim(title)<>'' AND btrim(body)<>''
  AND (material_id IS NULL)=(revision IS NULL) AND (url='' OR url LIKE 'https://%')
  AND (kind NOT IN ('simulation','video') OR url<>'')
  AND (expires_at IS NULL OR expires_at>created_at)
);
ALTER TABLE public.research_slots ADD CHECK (capacity BETWEEN 1 AND 500 AND starts_at<ends_at AND btrim(room)<>'');
ALTER TABLE public.research_bookings ADD CHECK (cancelled_at IS NULL OR cancelled_at>=created_at);
CREATE UNIQUE INDEX research_booking_active ON public.research_bookings(workspace_id,slot_id,enrollment_id)
  WHERE cancelled_at IS NULL;
ALTER TABLE public.research_questions ADD CHECK (
  kind IN ('concept','exercise','experiment','other') AND btrim(topic)<>'' AND btrim(body)<>''
);
ALTER TABLE public.research_responses ADD CHECK (
  revision>0 AND ((kind='answer' AND btrim(body)<>'') OR (kind IN ('solved','confused') AND body=''))
);
GRANT UPDATE (cancelled_at) ON public.research_bookings TO afterbell_app;
GRANT UPDATE (active) ON public.research_votes TO afterbell_app;

ALTER TABLE preference_versions ADD CONSTRAINT preference_version_values CHECK (
  revision > 0 AND quiet_mode IN ('off', 'schedule', 'lesson-only')
  AND quiet_start BETWEEN 0 AND 1439 AND quiet_end BETWEEN 0 AND 1439 AND quiet_start <> quiet_end
  AND length(time_zone) BETWEEN 1 AND 80 AND density IN ('compact', 'standard', 'comfortable')
);
ALTER TABLE support_votes ADD CONSTRAINT support_vote_article CHECK (length(article) BETWEEN 1 AND 60);
ALTER TABLE support_tickets ADD CONSTRAINT support_ticket_values CHECK (
  category IN ('suggestion', 'experience', 'issue') AND length(trim(body)) BETWEEN 1 AND 1500
  AND (article IS NULL OR length(article) BETWEEN 1 AND 60)
);
ALTER TABLE support_actions ADD CONSTRAINT support_action_values CHECK (
  ((revision = 1 AND status = 'accepted') OR (revision = 2 AND status = 'resolved'))
  AND length(reply) <= 600 AND (status <> 'resolved' OR length(trim(reply)) > 0)
);
COMMIT;
