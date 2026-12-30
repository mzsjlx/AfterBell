BEGIN;
-- CreateTable
CREATE TABLE "agent_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "agent_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_memories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "agent_memories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "source" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "output" JSONB,
    "checked" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "revision" INTEGER NOT NULL DEFAULT 0,
    "usage" INTEGER NOT NULL DEFAULT 0,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agent_actions_workspace_id_member_id_request_key_key" ON "agent_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "agent_memories_workspace_id_member_id_key" ON "agent_memories"("workspace_id", "member_id");

-- CreateIndex
CREATE INDEX "agent_runs_workspace_id_member_id_group_id_created_at_idx" ON "agent_runs"("workspace_id", "member_id", "group_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "agent_runs_workspace_id_member_id_request_key_key" ON "agent_runs"("workspace_id", "member_id", "request_key");

-- AddForeignKey
ALTER TABLE "agent_actions" ADD CONSTRAINT "agent_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE agent_actions ADD CHECK (digest ~ '^[0-9a-f]{64}$' AND jsonb_typeof(result)='object');
ALTER TABLE agent_memories ADD CHECK (revision>0 AND length(btrim(body)) BETWEEN 1 AND 500);
ALTER TABLE agent_runs ADD CHECK (
  kind IN ('ask','outline','quiz','review','plan','hint','explain')
  AND state IN ('running','completed','cancelled','failed')
  AND mode IN ('template','model','off') AND length(btrim(prompt)) BETWEEN 1 AND 1500
  AND (state='completed')=(output IS NOT NULL) AND revision>=0 AND usage>=0 AND duration_ms>=0
  AND jsonb_typeof(source)='object'
);
DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['agent_actions','agent_memories','agent_runs'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,afterbell_app,afterbell_auditor',t);
    EXECUTE format('GRANT SELECT,INSERT ON public.%I TO afterbell_app',t);
    EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)',t);
    EXECUTE format('CREATE POLICY agent_owner ON public.%I TO afterbell_app
      USING (workspace_id=(SELECT public.academic_scope()) AND member_id=nullif(current_setting(''app.member_id'',true),'''')::uuid)
      WITH CHECK (workspace_id=(SELECT public.academic_scope()) AND member_id=nullif(current_setting(''app.member_id'',true),'''')::uuid)',t);
  END LOOP;
END;
$policies$;
GRANT UPDATE (revision,body,updated_at),DELETE ON public.agent_memories TO afterbell_app;
GRANT UPDATE (state,output,checked,revision,usage,duration_ms) ON public.agent_runs TO afterbell_app;

-- Approval metadata only. The message is resubmitted and verified at confirmation.
CREATE TABLE public.agent_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  member_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('paper','direct','notice','finish')),
  payload_digest text NOT NULL CHECK (payload_digest ~ '^[0-9a-f]{64}$'),
  scope_digest text NOT NULL CHECK (scope_digest ~ '^[0-9a-f]{64}$'),
  scope jsonb NOT NULL CHECK (jsonb_typeof(scope)='object'),
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz(3) NOT NULL,
  CHECK (expires_at>created_at AND expires_at<=created_at+interval '10 minutes'),
  FOREIGN KEY (workspace_id,member_id) REFERENCES public.workspace_members(workspace_id,id)
    ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX agent_approvals_workspace_id_member_id_kind_created_at_idx
  ON public.agent_approvals(workspace_id,member_id,kind,created_at);
ALTER TABLE public.agent_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_approvals FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.agent_approvals FROM PUBLIC,afterbell_app,afterbell_auditor;
GRANT SELECT, INSERT ON public.agent_approvals TO afterbell_app;
CREATE POLICY migrate ON public.agent_approvals TO afterbell_migrator USING (true) WITH CHECK (true);
CREATE POLICY approval_owner ON public.agent_approvals TO afterbell_app
  USING (workspace_id=(SELECT public.academic_scope()) AND current_setting('app.role',true)='teacher'
    AND member_id=nullif(current_setting('app.member_id',true),'')::uuid)
  WITH CHECK (workspace_id=(SELECT public.academic_scope()) AND current_setting('app.role',true)='teacher'
    AND member_id=nullif(current_setting('app.member_id',true),'')::uuid);

CREATE TABLE public.agent_weekly_schedules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL,
    member_id uuid NOT NULL,
    group_id uuid NOT NULL,
    assignment_id uuid NOT NULL,
    time_zone text NOT NULL CHECK (length(time_zone) BETWEEN 1 AND 80),
    quota int NOT NULL CHECK (quota BETWEEN 1 AND 12),
    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','paused','cancelled','expired','revoked','exhausted')),
    revision int NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
    expires_at timestamptz(3) NOT NULL,
    next_at timestamptz(3) NOT NULL,
    CHECK (expires_at > created_at AND expires_at <= created_at + interval '2160 hours'),
    CONSTRAINT weekly_schedule_member FOREIGN KEY (workspace_id,member_id)
      REFERENCES public.workspace_members(workspace_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT weekly_schedule_assignment FOREIGN KEY (workspace_id,group_id,assignment_id)
      REFERENCES public.teaching_assignments(workspace_id,group_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX weekly_schedule_owner ON public.agent_weekly_schedules(workspace_id,member_id,group_id,id);
CREATE UNIQUE INDEX weekly_one_open ON public.agent_weekly_schedules(workspace_id,member_id,group_id)
    WHERE state IN ('active','paused');
CREATE INDEX weekly_schedule_history ON public.agent_weekly_schedules(workspace_id,member_id,group_id,created_at);
CREATE INDEX agent_weekly_schedules_state_next_at_idx ON public.agent_weekly_schedules(state,next_at);
CREATE INDEX agent_weekly_schedules_state_expires_at_idx ON public.agent_weekly_schedules(state,expires_at);

CREATE TABLE public.agent_weekly_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id uuid NOT NULL,
    member_id uuid NOT NULL,
    group_id uuid NOT NULL,
    schedule_id uuid NOT NULL,
    scheduled_at timestamptz(3) NOT NULL,
    created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
    status text NOT NULL,
    summary text NOT NULL DEFAULT '',
    CHECK ((status='ready' AND length(summary) BETWEEN 1 AND 500) OR (status='failed' AND summary='')),
    CONSTRAINT weekly_run_schedule FOREIGN KEY (workspace_id,member_id,group_id,schedule_id)
      REFERENCES public.agent_weekly_schedules(workspace_id,member_id,group_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX weekly_run_occurrence ON public.agent_weekly_runs(workspace_id,schedule_id,scheduled_at);
CREATE INDEX weekly_run_history ON public.agent_weekly_runs(workspace_id,member_id,group_id,created_at);

DO $weekly$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['agent_weekly_schedules','agent_weekly_runs'] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
    END LOOP;
END;
$weekly$;
GRANT SELECT, INSERT ON public.agent_weekly_schedules TO afterbell_app;
GRANT UPDATE (revision,state,next_at) ON public.agent_weekly_schedules TO afterbell_app;
GRANT SELECT ON public.agent_weekly_runs TO afterbell_app;
CREATE POLICY weekly_owner ON public.agent_weekly_schedules TO afterbell_app USING (
    workspace_id=(SELECT public.academic_scope())
    AND member_id::text=current_setting('app.member_id',true) AND current_setting('app.role',true)='teacher'
    AND EXISTS (SELECT 1 FROM public.teaching_assignments a
      WHERE a.workspace_id=agent_weekly_schedules.workspace_id AND a.id=agent_weekly_schedules.assignment_id
        AND a.member_id=agent_weekly_schedules.member_id AND a.group_id=agent_weekly_schedules.group_id
        AND a.status='approved' AND a.can_publish AND a.ended_at IS NULL AND a.started_at<=statement_timestamp())
);
CREATE POLICY weekly_run_owner ON public.agent_weekly_runs FOR SELECT TO afterbell_app USING (
    workspace_id=(SELECT public.academic_scope()) AND member_id::text=current_setting('app.member_id',true)
    AND EXISTS (SELECT 1 FROM public.agent_weekly_schedules s WHERE s.id=agent_weekly_runs.schedule_id)
);

-- Revocation is permanent even if access is later re-granted between ticks.
CREATE FUNCTION public.agent_weekly_revoke() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog, pg_temp AS $$
BEGIN
    IF TG_TABLE_NAME='teaching_assignments' THEN
        UPDATE public.agent_weekly_schedules SET state='revoked', revision=revision+1
          WHERE workspace_id=OLD.workspace_id AND assignment_id=OLD.id AND state IN ('active','paused');
    ELSIF TG_TABLE_NAME='users' THEN
        UPDATE public.agent_weekly_schedules s SET state='revoked', revision=s.revision+1
          FROM public.workspace_members m WHERE m.user_id=OLD.id AND s.workspace_id=m.workspace_id
            AND s.member_id=m.id AND s.state IN ('active','paused');
    ELSIF TG_TABLE_NAME='member_roles' THEN
        UPDATE public.agent_weekly_schedules SET state='revoked', revision=revision+1
          WHERE workspace_id=OLD.workspace_id AND member_id=OLD.member_id AND state IN ('active','paused');
    ELSE
        UPDATE public.agent_weekly_schedules SET state='revoked', revision=revision+1
          WHERE workspace_id=OLD.workspace_id AND member_id=OLD.id AND state IN ('active','paused');
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.agent_weekly_revoke() FROM PUBLIC, afterbell_app, afterbell_auditor;
CREATE TRIGGER weekly_assignment_revoked AFTER UPDATE ON public.teaching_assignments FOR EACH ROW
    WHEN (NEW.status<>'approved' OR NOT NEW.can_publish OR NEW.ended_at IS NOT NULL OR NEW.started_at>statement_timestamp())
    EXECUTE FUNCTION public.agent_weekly_revoke();
CREATE TRIGGER weekly_teacher_left AFTER UPDATE ON public.workspace_members FOR EACH ROW
    WHEN (NOT NEW.active OR NEW.valid_from>statement_timestamp() OR NEW.valid_until<=statement_timestamp()
          OR OLD.valid_until<=statement_timestamp())
    EXECUTE FUNCTION public.agent_weekly_revoke();
CREATE TRIGGER weekly_user_disabled AFTER UPDATE OF disabled_at ON public.users FOR EACH ROW
    WHEN (NEW.disabled_at IS NOT NULL) EXECUTE FUNCTION public.agent_weekly_revoke();
CREATE TRIGGER weekly_teacher_role_lost AFTER DELETE OR UPDATE OF role ON public.member_roles FOR EACH ROW
    WHEN (OLD.role='teacher') EXECUTE FUNCTION public.agent_weekly_revoke();

-- No caller-supplied identity, query, time or recipient. Only the count leaves this worker.
CREATE FUNCTION public.agent_weekly_tick() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog, pg_temp AS $$
DECLARE
    item record;
    job public.agent_weekly_schedules%ROWTYPE;
    moment timestamptz;
    start_at timestamptz;
    following timestamptz;
    used int;
    lessons_count int;
    tasks int;
    recipients int;
    submitted int;
    processed int := 0;
BEGIN
    FOR item IN SELECT s.id,s.workspace_id FROM public.agent_weekly_schedules s
        JOIN public.workspace_members m ON m.workspace_id=s.workspace_id AND m.id=s.member_id
        WHERE s.state IN ('active','paused') AND (
          (s.state='active' AND s.next_at<=statement_timestamp()) OR s.expires_at<=statement_timestamp()
          OR m.valid_until<=statement_timestamp())
        ORDER BY s.next_at,s.id LIMIT 64
    LOOP
        IF NOT pg_try_advisory_xact_lock(hashtextextended('academics:'||item.workspace_id::text,0)) THEN CONTINUE; END IF;
        SELECT * INTO job FROM public.agent_weekly_schedules WHERE id=item.id AND state IN ('active','paused')
          FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN CONTINUE; END IF;
        moment := clock_timestamp();
        IF job.expires_at<=moment THEN
            UPDATE public.agent_weekly_schedules SET state='expired',revision=revision+1 WHERE id=job.id;
            CONTINUE;
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM public.workspace_members m JOIN public.users u ON u.id=m.user_id
              JOIN public.member_roles r ON r.workspace_id=m.workspace_id AND r.member_id=m.id AND r.role='teacher'
              JOIN public.teaching_assignments a ON a.workspace_id=m.workspace_id AND a.member_id=m.id
              WHERE m.workspace_id=job.workspace_id AND m.id=job.member_id AND m.active AND u.disabled_at IS NULL
                AND m.valid_from<=moment AND (m.valid_until IS NULL OR m.valid_until>moment)
                AND a.id=job.assignment_id AND a.group_id=job.group_id
                AND a.status='approved' AND a.started_at<=moment AND a.ended_at IS NULL AND a.can_publish
        ) THEN
            UPDATE public.agent_weekly_schedules SET state='revoked',revision=revision+1 WHERE id=job.id;
            CONTINUE;
        END IF;
        IF job.state<>'active' OR job.next_at>moment THEN CONTINUE; END IF;
        SELECT count(*) INTO used FROM public.agent_weekly_runs
          WHERE workspace_id=job.workspace_id AND schedule_id=job.id AND status='ready';
        IF used>=job.quota THEN
            UPDATE public.agent_weekly_schedules SET state='exhausted',revision=revision+1 WHERE id=job.id;
            CONTINUE;
        END IF;
        BEGIN
            -- Count the teacher's own lessons and assignment targets in this group only.
            -- Repeated attempts count once. No names, answers, grades or free text are read.
            start_at := ((moment AT TIME ZONE job.time_zone)-interval '7 days') AT TIME ZONE job.time_zone;
            SELECT count(*) INTO lessons_count FROM public.lesson_groups g
              JOIN public.lessons l ON l.workspace_id=g.workspace_id AND l.id=g.lesson_id
              WHERE g.workspace_id=job.workspace_id AND g.assignment_id=job.assignment_id AND g.group_id=job.group_id
                AND l.teacher_id=job.member_id AND l.ended_at>start_at AND l.ended_at<=moment;
            SELECT count(DISTINCT t.id), count(r.id), count(r.id) FILTER (WHERE EXISTS (
                SELECT 1 FROM public.submission_attempts b WHERE b.workspace_id=r.workspace_id
                  AND b.recipient_id=r.id AND b.created_at<=moment))
              INTO tasks,recipients,submitted FROM public.assignment_targets t
              JOIN public.assignments a ON a.workspace_id=t.workspace_id AND a.id=t.assignment_id
              LEFT JOIN public.assignment_recipients r ON r.workspace_id=t.workspace_id AND r.target_id=t.id
              WHERE t.workspace_id=job.workspace_id AND t.group_id=job.group_id AND a.teacher_id=job.member_id
                AND t.created_at>start_at AND t.created_at<=moment;
            -- Retain the local weekly slot across DST. Skip missed slots after downtime or a pause.
            following := job.next_at;
            WHILE following<=moment LOOP
                following := ((following AT TIME ZONE job.time_zone)+interval '7 days') AT TIME ZONE job.time_zone;
            END LOOP;
            INSERT INTO public.agent_weekly_runs(workspace_id,member_id,group_id,schedule_id,scheduled_at,status,summary)
              VALUES (job.workspace_id,job.member_id,job.group_id,job.id,job.next_at,'ready',
                format('近七天共结课 %s 次，布置作业 %s 次。新布置的作业已交 %s/%s 份。',lessons_count,tasks,submitted,recipients));
            UPDATE public.agent_weekly_schedules SET revision=revision+1,next_at=following,
              state=CASE WHEN used+1>=quota THEN 'exhausted' ELSE 'active' END WHERE id=job.id;
        EXCEPTION WHEN OTHERS THEN
            -- Keep raw SQL, exceptions and protected content out of the draft and logs.
            INSERT INTO public.agent_weekly_runs(workspace_id,member_id,group_id,schedule_id,scheduled_at,status)
              VALUES (job.workspace_id,job.member_id,job.group_id,job.id,job.next_at,'failed');
            UPDATE public.agent_weekly_schedules SET state='paused',next_at=moment+interval '1 minute',revision=revision+1
              WHERE id=job.id;
        END;
        processed := processed+1;
    END LOOP;
    RETURN processed;
END;
$$;
REVOKE ALL ON FUNCTION public.agent_weekly_tick() FROM PUBLIC, afterbell_auditor;
GRANT EXECUTE ON FUNCTION public.agent_weekly_tick() TO afterbell_app;
COMMIT;
