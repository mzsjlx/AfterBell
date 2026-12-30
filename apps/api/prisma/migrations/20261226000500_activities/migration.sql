BEGIN;

-- CreateTable
CREATE TABLE "activities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "round" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "responses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "activity_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "label" TEXT NOT NULL DEFAULT '',
    "points" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "response_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "delta" INTEGER NOT NULL,

    CONSTRAINT "score_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_feedback" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "round" INTEGER NOT NULL,
    "member_id" UUID NOT NULL,
    "pace" TEXT NOT NULL,

    CONSTRAINT "lesson_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "lesson_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "question_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,

    CONSTRAINT "question_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_recaps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "summary" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "lesson_recaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_bookmarks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "saved" BOOLEAN NOT NULL,

    CONSTRAINT "lesson_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "activities_workspace_id_lesson_id_id_key" ON "activities"("workspace_id", "lesson_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "activities_workspace_id_lesson_id_round_key" ON "activities"("workspace_id", "lesson_id", "round");

-- CreateIndex
CREATE INDEX "responses_workspace_id_lesson_id_member_id_idx" ON "responses"("workspace_id", "lesson_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "responses_workspace_id_lesson_id_id_key" ON "responses"("workspace_id", "lesson_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "responses_workspace_id_lesson_id_activity_id_member_id_key" ON "responses"("workspace_id", "lesson_id", "activity_id", "member_id");

-- CreateIndex
CREATE INDEX "score_entries_workspace_id_lesson_id_response_id_created_at_idx" ON "score_entries"("workspace_id", "lesson_id", "response_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_feedback_workspace_id_lesson_id_round_member_id_key" ON "lesson_feedback"("workspace_id", "lesson_id", "round", "member_id");

-- CreateIndex
CREATE INDEX "lesson_questions_workspace_id_lesson_id_created_at_idx" ON "lesson_questions"("workspace_id", "lesson_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_questions_workspace_id_lesson_id_id_key" ON "lesson_questions"("workspace_id", "lesson_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "question_votes_workspace_id_lesson_id_question_id_member_id_key" ON "question_votes"("workspace_id", "lesson_id", "question_id", "member_id");

-- CreateIndex
CREATE INDEX "lesson_recaps_workspace_id_kind_created_at_idx" ON "lesson_recaps"("workspace_id", "kind", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_recaps_workspace_id_lesson_id_key" ON "lesson_recaps"("workspace_id", "lesson_id");

-- CreateIndex
CREATE INDEX "lesson_bookmarks_workspace_id_member_id_saved_idx" ON "lesson_bookmarks"("workspace_id", "member_id", "saved");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_bookmarks_workspace_id_lesson_id_member_id_key" ON "lesson_bookmarks"("workspace_id", "lesson_id", "member_id");

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "responses" ADD CONSTRAINT "responses_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "responses" ADD CONSTRAINT "responses_workspace_id_lesson_id_activity_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "activity_id") REFERENCES "activities"("workspace_id", "lesson_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "score_entries" ADD CONSTRAINT "score_entries_workspace_id_lesson_id_response_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "response_id") REFERENCES "responses"("workspace_id", "lesson_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "score_entries" ADD CONSTRAINT "score_entries_workspace_id_actor_id_fkey" FOREIGN KEY ("workspace_id", "actor_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_feedback" ADD CONSTRAINT "lesson_feedback_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_questions" ADD CONSTRAINT "lesson_questions_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "question_votes" ADD CONSTRAINT "question_votes_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "question_votes" ADD CONSTRAINT "question_votes_workspace_id_lesson_id_question_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "question_id") REFERENCES "lesson_questions"("workspace_id", "lesson_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_recaps" ADD CONSTRAINT "lesson_recaps_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lesson_bookmarks" ADD CONSTRAINT "lesson_bookmarks_workspace_id_lesson_id_member_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "member_id") REFERENCES "lesson_members"("workspace_id", "lesson_id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.activities ADD CHECK (
    round > 0 AND kind IN ('hand','quiz') AND (closed_at IS NULL OR closed_at >= created_at)
);
ALTER TABLE public.responses ADD CHECK (
    revision > 0 AND status IN ('raised','withdrawn','approved','confirmed','answered')
);
ALTER TABLE public.score_entries ADD CHECK (delta <> 0);
ALTER TABLE public.lesson_feedback ADD CHECK (round >= 0 AND pace IN ('fast','good','slow'));
ALTER TABLE public.lesson_questions ADD CHECK (btrim(body) <> '');
ALTER TABLE public.lesson_recaps ADD CHECK (revision > 0 AND btrim(kind) <> '');

-- Overlapping hand and quiz rounds are valid. Overlapping rounds of the same kind are not.
CREATE UNIQUE INDEX open_activity_per_kind ON public.activities (workspace_id, lesson_id, kind)
    WHERE closed_at IS NULL;

-- Every classroom request must pass the same transaction-local workspace checks as P04.
-- The API narrows the result shape further by authorized lesson, student or teacher.
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['activities','responses','score_entries','lesson_feedback',
                             'lesson_questions','question_votes','lesson_recaps','lesson_bookmarks']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY activity_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;

-- Score changes, including reversals, are append-only. A vote cannot be moved to a different question.
GRANT UPDATE (closed_at) ON public.activities TO afterbell_app;
GRANT UPDATE (revision,status,answer,label,points,updated_at) ON public.responses TO afterbell_app;
GRANT UPDATE (pace) ON public.lesson_feedback TO afterbell_app;
GRANT UPDATE (resolved) ON public.lesson_questions TO afterbell_app;
GRANT UPDATE (summary,kind,revision,updated_at) ON public.lesson_recaps TO afterbell_app;
GRANT UPDATE (saved) ON public.lesson_bookmarks TO afterbell_app;
COMMIT;
