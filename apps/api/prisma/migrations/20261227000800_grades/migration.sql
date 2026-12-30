BEGIN;

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "recipient_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "state" TEXT NOT NULL,
    "score" DECIMAL(8,2),
    "marks" JSONB NOT NULL,
    "feedback" TEXT NOT NULL DEFAULT '',
    "reason" TEXT NOT NULL DEFAULT '',
    "reveal_answers" BOOLEAN NOT NULL DEFAULT false,
    "return_until" TIMESTAMPTZ(3),

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "teacher_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "weights" JSONB NOT NULL,

    CONSTRAINT "grade_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "teacher_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "rule_id" UUID,

    CONSTRAINT "grade_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_exports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "teacher_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "format" TEXT NOT NULL,
    "scope" JSONB NOT NULL,

    CONSTRAINT "grade_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "result" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "grade_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "study_minutes" INTEGER NOT NULL,
    "assist" BOOLEAN NOT NULL,

    CONSTRAINT "grade_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_recipient_id_submission_id_revision_idx" ON "reviews"("recipient_id", "submission_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_workspace_id_submission_id_revision_key" ON "reviews"("workspace_id", "submission_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "grade_rules_workspace_id_group_id_id_key" ON "grade_rules"("workspace_id", "group_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "grade_rules_workspace_id_group_id_revision_key" ON "grade_rules"("workspace_id", "group_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "grade_records_workspace_id_group_id_member_id_revision_key" ON "grade_records"("workspace_id", "group_id", "member_id", "revision");

-- CreateIndex
CREATE INDEX "grade_exports_workspace_id_group_id_created_at_idx" ON "grade_exports"("workspace_id", "group_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "grade_actions_workspace_id_member_id_request_key_key" ON "grade_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "grade_preferences_workspace_id_member_id_revision_key" ON "grade_preferences"("workspace_id", "member_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "submission_attempts_workspace_id_recipient_id_id_key" ON "submission_attempts"("workspace_id", "recipient_id", "id");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_workspace_id_reviewer_id_fkey" FOREIGN KEY ("workspace_id", "reviewer_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_workspace_id_recipient_id_submission_id_fkey" FOREIGN KEY ("workspace_id", "recipient_id", "submission_id") REFERENCES "submission_attempts"("workspace_id", "recipient_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_rules" ADD CONSTRAINT "grade_rules_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_rules" ADD CONSTRAINT "grade_rules_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_records" ADD CONSTRAINT "grade_records_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_records" ADD CONSTRAINT "grade_records_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_records" ADD CONSTRAINT "grade_records_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_records" ADD CONSTRAINT "grade_records_workspace_id_group_id_rule_id_fkey" FOREIGN KEY ("workspace_id", "group_id", "rule_id") REFERENCES "grade_rules"("workspace_id", "group_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_exports" ADD CONSTRAINT "grade_exports_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_exports" ADD CONSTRAINT "grade_exports_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_actions" ADD CONSTRAINT "grade_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "grade_preferences" ADD CONSTRAINT "grade_preferences_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- All assessment records are append-only, including corrections.
ALTER TABLE public.reviews ADD CHECK (
  revision>0 AND state IN ('ai','objective','draft','returned','confirmed','published','corrected')
  AND jsonb_typeof(marks)='array' AND (score IS NULL OR score BETWEEN 0 AND 5000)
  AND (state IN ('draft','returned') OR score IS NOT NULL)
  AND (state='returned')=(return_until IS NOT NULL)
  AND (NOT reveal_answers OR state IN ('published','corrected'))
  AND (state NOT IN ('returned','corrected') OR btrim(reason)<>'')
);
ALTER TABLE public.grade_rules ADD CHECK (revision>0 AND jsonb_typeof(weights)='object');
ALTER TABLE public.grade_records ADD CHECK (
  revision>0 AND status IN ('provisional','confirmed','published','corrected')
  AND (status='provisional' OR rule_id IS NOT NULL)
  AND (status<>'corrected' OR btrim(reason)<>'')
  AND jsonb_typeof(snapshot)='object'
);
ALTER TABLE public.grade_exports ADD CHECK (format IN ('csv','print') AND jsonb_typeof(scope)='object');
ALTER TABLE public.grade_actions ADD CHECK (digest ~ '^[0-9a-f]{64}$' AND jsonb_typeof(result)='object');
ALTER TABLE public.grade_preferences ADD CHECK (revision>0 AND study_minutes BETWEEN 0 AND 600);
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['reviews','grade_rules','grade_records','grade_exports','grade_actions','grade_preferences']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY grade_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;
COMMIT;
