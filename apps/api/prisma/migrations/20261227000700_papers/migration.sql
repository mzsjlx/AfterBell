BEGIN;

-- CreateTable
CREATE TABLE "paper_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "lesson_id" UUID,
    "materials" JSONB NOT NULL DEFAULT '[]',
    "focus" TEXT NOT NULL DEFAULT '',
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "extension" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "paper_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "question_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_targets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "assignment_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_recipients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "status" TEXT NOT NULL DEFAULT 'open',
    "exception" TEXT NOT NULL DEFAULT 'none',
    "extra_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "assignment_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_drafts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "part" INTEGER NOT NULL DEFAULT 0,
    "extension" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "body" TEXT NOT NULL DEFAULT '',
    "file_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "answer_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answer_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "part" INTEGER NOT NULL DEFAULT 0,
    "extension" BOOLEAN NOT NULL DEFAULT false,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "answer_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "submission_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "object_id" UUID NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "paper_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paper_versions_workspace_id_owner_id_created_at_idx" ON "paper_versions"("workspace_id", "owner_id", "created_at");

-- CreateIndex
CREATE INDEX "paper_versions_workspace_id_lesson_id_idx" ON "paper_versions"("workspace_id", "lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_versions_workspace_id_id_key" ON "paper_versions"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_versions_workspace_id_id_owner_id_key" ON "paper_versions"("workspace_id", "id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_versions_workspace_id_paper_id_revision_key" ON "paper_versions"("workspace_id", "paper_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "question_versions_workspace_id_version_id_question_id_key" ON "question_versions"("workspace_id", "version_id", "question_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_versions_workspace_id_version_id_position_key" ON "question_versions"("workspace_id", "version_id", "position");

-- CreateIndex
CREATE INDEX "assignments_workspace_id_teacher_id_created_at_idx" ON "assignments"("workspace_id", "teacher_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_workspace_id_id_key" ON "assignments"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_workspace_id_version_id_key" ON "assignments"("workspace_id", "version_id");

-- CreateIndex
CREATE INDEX "assignment_targets_workspace_id_group_id_due_at_idx" ON "assignment_targets"("workspace_id", "group_id", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_targets_workspace_id_id_key" ON "assignment_targets"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_targets_workspace_id_assignment_id_group_id_key" ON "assignment_targets"("workspace_id", "assignment_id", "group_id");

-- CreateIndex
CREATE INDEX "assignment_recipient_inbox" ON "assignment_recipients"("workspace_id", "member_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "assignment_recipients_workspace_id_enrollment_id_idx" ON "assignment_recipients"("workspace_id", "enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_recipients_workspace_id_id_key" ON "assignment_recipients"("workspace_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_recipients_workspace_id_target_id_member_id_key" ON "assignment_recipients"("workspace_id", "target_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "answer_draft_slot" ON "answer_drafts"("workspace_id", "recipient_id", "question_id", "part", "extension");

-- CreateIndex
CREATE INDEX "answer_file_slot" ON "answer_files"("workspace_id", "recipient_id", "question_id", "part", "extension");

-- CreateIndex
CREATE UNIQUE INDEX "answer_files_workspace_id_file_id_key" ON "answer_files"("workspace_id", "file_id");

-- CreateIndex
CREATE UNIQUE INDEX "submission_attempts_workspace_id_recipient_id_attempt_key" ON "submission_attempts"("workspace_id", "recipient_id", "attempt");

-- CreateIndex
CREATE INDEX "paper_actions_workspace_id_object_id_created_at_idx" ON "paper_actions"("workspace_id", "object_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "paper_actions_workspace_id_member_id_request_key_key" ON "paper_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_workspace_id_id_member_id_key" ON "enrollments"("workspace_id", "id", "member_id");

-- AddForeignKey
ALTER TABLE "paper_versions" ADD CONSTRAINT "paper_versions_workspace_id_owner_id_fkey" FOREIGN KEY ("workspace_id", "owner_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "paper_versions" ADD CONSTRAINT "paper_versions_workspace_id_lesson_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id") REFERENCES "lessons"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "question_versions" ADD CONSTRAINT "question_versions_workspace_id_version_id_fkey" FOREIGN KEY ("workspace_id", "version_id") REFERENCES "paper_versions"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_workspace_id_version_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "version_id", "teacher_id") REFERENCES "paper_versions"("workspace_id", "id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_workspace_id_teacher_id_fkey" FOREIGN KEY ("workspace_id", "teacher_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_workspace_id_assignment_id_fkey" FOREIGN KEY ("workspace_id", "assignment_id") REFERENCES "assignments"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignment_recipients" ADD CONSTRAINT "assignment_recipients_workspace_id_target_id_fkey" FOREIGN KEY ("workspace_id", "target_id") REFERENCES "assignment_targets"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assignment_recipients" ADD CONSTRAINT "assignment_recipients_workspace_id_enrollment_id_member_id_fkey" FOREIGN KEY ("workspace_id", "enrollment_id", "member_id") REFERENCES "enrollments"("workspace_id", "id", "member_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "answer_drafts" ADD CONSTRAINT "answer_drafts_workspace_id_recipient_id_fkey" FOREIGN KEY ("workspace_id", "recipient_id") REFERENCES "assignment_recipients"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "answer_files" ADD CONSTRAINT "answer_files_workspace_id_recipient_id_fkey" FOREIGN KEY ("workspace_id", "recipient_id") REFERENCES "assignment_recipients"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "answer_files" ADD CONSTRAINT "answer_files_workspace_id_file_id_fkey" FOREIGN KEY ("workspace_id", "file_id") REFERENCES "files"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "submission_attempts" ADD CONSTRAINT "submission_attempts_workspace_id_recipient_id_fkey" FOREIGN KEY ("workspace_id", "recipient_id") REFERENCES "assignment_recipients"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "paper_actions" ADD CONSTRAINT "paper_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.paper_versions ADD CHECK (
    btrim(title) <> '' AND revision > 0 AND minutes BETWEEN 0 AND 1440
    AND source IN ('manual', 'lesson', 'materials')
    AND (source = 'lesson') = (lesson_id IS NOT NULL)
    AND jsonb_typeof(materials) = 'array'
);
ALTER TABLE public.question_versions ADD CHECK (position > 0 AND jsonb_typeof(content) = 'object');
ALTER TABLE public.assignment_recipients ADD CHECK (
    status IN ('open', 'submitted', 'graded')
    AND exception IN ('none', 'requested', 'approved', 'rejected')
    AND (exception = 'approved') = (extra_until IS NOT NULL)
);
ALTER TABLE public.answer_drafts ADD CHECK (part BETWEEN 0 AND 12 AND revision > 0);
ALTER TABLE public.answer_files ADD CHECK (part BETWEEN 0 AND 12);
ALTER TABLE public.submission_attempts ADD CHECK (
    attempt > 0 AND jsonb_typeof(answers) IN ('array', 'object')
);
ALTER TABLE public.paper_actions ADD CHECK (
    btrim(action) <> '' AND digest ~ '^[0-9a-f]{64}$' AND jsonb_typeof(details) = 'object'
);

-- The enrollment FK binds the student. Check that the snapshot also belongs
-- to the target's class, without changing the snapshot on subsequent drops.
CREATE FUNCTION public.check_recipient_group() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    IF EXISTS (
        SELECT FROM public.assignment_targets t
        JOIN public.enrollments e ON e.workspace_id = t.workspace_id AND e.id = NEW.enrollment_id
        WHERE (t.workspace_id, t.id) = (NEW.workspace_id, NEW.target_id)
          AND e.group_id <> t.group_id
    ) THEN
        RAISE EXCEPTION 'Enrollment outside target group' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_recipient_group() FROM PUBLIC, afterbell_app, afterbell_auditor;
CREATE TRIGGER check_recipient_group
    BEFORE INSERT OR UPDATE OF workspace_id, target_id, enrollment_id ON public.assignment_recipients
    FOR EACH ROW EXECUTE FUNCTION public.check_recipient_group();

-- Uploads are immutable. A student may attach only their own original file.
CREATE FUNCTION public.check_answer_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    IF EXISTS (
        SELECT FROM public.assignment_recipients r
        JOIN public.files f ON f.workspace_id = r.workspace_id AND f.id = NEW.file_id
        WHERE (r.workspace_id, r.id) = (NEW.workspace_id, NEW.recipient_id)
          AND f.owner_id <> r.member_id
    ) THEN
        RAISE EXCEPTION 'File outside recipient scope' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_answer_owner() FROM PUBLIC, afterbell_app, afterbell_auditor;
CREATE TRIGGER check_answer_owner
    BEFORE INSERT OR UPDATE OF workspace_id, recipient_id, file_id ON public.answer_files
    FOR EACH ROW EXECUTE FUNCTION public.check_answer_owner();

-- A draft holds an ordered selection of its own uploads. A unique file_id
-- per workspace also makes this count reject duplicate or null entries.
CREATE FUNCTION public.check_draft_files() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    IF cardinality(NEW.file_ids) <> (
        SELECT count(*) FROM public.answer_files f
         WHERE (f.workspace_id, f.recipient_id, f.question_id, f.part, f.extension)
             = (NEW.workspace_id, NEW.recipient_id, NEW.question_id, NEW.part, NEW.extension)
           AND f.file_id = ANY(NEW.file_ids)
    ) THEN
        RAISE EXCEPTION 'File outside draft scope' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_draft_files() FROM PUBLIC, afterbell_app, afterbell_auditor;
CREATE TRIGGER check_draft_files
    BEFORE INSERT OR UPDATE OF workspace_id, recipient_id, question_id, part, extension, file_ids ON public.answer_drafts
    FOR EACH ROW WHEN (cardinality(NEW.file_ids) > 0) EXECUTE FUNCTION public.check_draft_files();

-- The database verifies the active workspace. The API verifies the current
-- teaching assignment, enrollment and access to individual papers and answers.
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['paper_versions', 'question_versions', 'assignments', 'assignment_targets',
                             'assignment_recipients', 'answer_drafts', 'answer_files',
                             'submission_attempts', 'paper_actions']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY paper_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;

GRANT UPDATE (started_at, status, exception, extra_until) ON public.assignment_recipients TO afterbell_app;
GRANT UPDATE (revision, body, file_ids, updated_at) ON public.answer_drafts TO afterbell_app;

COMMIT;
