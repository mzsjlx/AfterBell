BEGIN;

-- A challenge is issued before sign-in. Only the guest cookie can collect it.
-- The scanner is bound to a hash of the current session proof. Neither
-- changing the proof nor signing out may transfer a pending approval.
CREATE TABLE public.qr_login_challenges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    guest_hash text NOT NULL UNIQUE,
    scan_hash text NOT NULL UNIQUE,
    scanner_hash text,
    device text NOT NULL,
    state text NOT NULL DEFAULT 'pending',
    created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz(3) NOT NULL,
    CHECK (state IN ('pending','scanned','approved','cancelled','used')),
    CHECK (state NOT IN ('scanned','approved','used') OR scanner_hash IS NOT NULL)
);
CREATE INDEX qr_login_challenges_expires_at_idx ON public.qr_login_challenges(expires_at);
REVOKE ALL ON public.qr_login_challenges FROM PUBLIC, afterbell_app, afterbell_auditor;
GRANT SELECT, INSERT, DELETE ON public.qr_login_challenges TO afterbell_app;
GRANT UPDATE (id, scan_hash, scanner_hash, device, state, created_at, expires_at)
    ON public.qr_login_challenges TO afterbell_app;

-- Each row is a single choice. Analytics are read on demand, never copied here.
CREATE TABLE public.privacy_choices (
  workspace_id uuid NOT NULL,
  member_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('teacher','student')),
  revision integer NOT NULL CHECK (revision > 0),
  request_key uuid NOT NULL,
  version text NOT NULL CHECK (length(version) BETWEEN 1 AND 80),
  enabled boolean NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT privacy_choices_pkey PRIMARY KEY (workspace_id,member_id,role,revision),
  CONSTRAINT privacy_choices_request_key UNIQUE (workspace_id,member_id,role,request_key),
  CONSTRAINT privacy_choices_workspace_id_member_id_fkey FOREIGN KEY (workspace_id,member_id)
    REFERENCES public.workspace_members(workspace_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
ALTER TABLE public.privacy_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_choices FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.privacy_choices FROM PUBLIC,afterbell_app,afterbell_auditor;
GRANT SELECT,INSERT ON public.privacy_choices TO afterbell_app;
CREATE POLICY migrate ON public.privacy_choices TO afterbell_migrator USING (true) WITH CHECK (true);
CREATE POLICY privacy_owner ON public.privacy_choices TO afterbell_app
  USING (workspace_id=(SELECT public.academic_scope()) AND member_id=nullif(current_setting('app.member_id',true),'')::uuid
    AND role=current_setting('app.role',true))
  WITH CHECK (workspace_id=(SELECT public.academic_scope()) AND member_id=nullif(current_setting('app.member_id',true),'')::uuid
    AND role=current_setting('app.role',true));

-- No free-text notes or names in this log. Only the operator can change school access.
CREATE TABLE public.pilot_access_events (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  revision integer NOT NULL CHECK (revision > 0),
  paused boolean NOT NULL,
  reason text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  CHECK ((paused AND reason IN ('school_request','incident','drill')) OR (NOT paused AND reason='reviewed')),
  PRIMARY KEY(workspace_id,revision)
);
ALTER TABLE public.pilot_access_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilot_access_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.pilot_access_events FROM PUBLIC,afterbell_app,afterbell_auditor;
CREATE POLICY migrate ON public.pilot_access_events TO afterbell_migrator USING (true) WITH CHECK (true);

-- Also applies to the previous API during an application rollback.
CREATE OR REPLACE FUNCTION public.auth_members(p_user uuid)
RETURNS TABLE (member_id uuid, workspace_id uuid, workspace_name text, role text, number text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT m.id, m.workspace_id, coalesce(s.name, '个人教学空间'), r.role, r.number
      FROM public.workspace_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.member_roles r ON r.member_id = m.id AND r.workspace_id = m.workspace_id
      JOIN public.workspaces w ON w.id = m.workspace_id
      LEFT JOIN public.schools s ON s.id = w.school_id
     WHERE u.id = p_user AND u.disabled_at IS NULL AND m.active
       AND NOT coalesce((SELECT e.paused FROM public.pilot_access_events e
             WHERE e.workspace_id=m.workspace_id ORDER BY e.revision DESC LIMIT 1), false)
       AND m.valid_from <= statement_timestamp()
       AND (m.valid_until IS NULL OR m.valid_until > statement_timestamp())
     ORDER BY m.valid_from, m.id, r.role
$$;

CREATE OR REPLACE FUNCTION public.academic_scope() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT m.workspace_id
      FROM public.workspace_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.member_roles r ON r.workspace_id=m.workspace_id AND r.member_id=m.id
     WHERE m.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
       AND m.id=nullif(current_setting('app.member_id',true),'')::uuid
       AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid
       AND r.role=current_setting('app.role',true) AND u.disabled_at IS NULL
       AND m.active AND NOT coalesce((SELECT e.paused FROM public.pilot_access_events e
             WHERE e.workspace_id=m.workspace_id ORDER BY e.revision DESC LIMIT 1), false)
       AND m.valid_from <= statement_timestamp()
       AND (m.valid_until IS NULL OR m.valid_until > statement_timestamp())
$$;

-- Called from an operator transaction, never the HTTP application role.
CREATE FUNCTION public.pilot_access(p_workspace uuid, p_expected integer, p_reason text)
RETURNS TABLE (revision integer, paused boolean, closed_sessions integer, stopped_schedules integer)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  prev integer;
  previous_state boolean;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id=p_workspace AND school_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Expected school workspace' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('pilot:' || p_workspace,0));
  SELECT e.revision,e.paused INTO prev,previous_state FROM public.pilot_access_events e
     WHERE e.workspace_id=p_workspace ORDER BY e.revision DESC LIMIT 1;
  paused := p_reason <> 'reviewed';
  IF coalesce(prev,0) IS DISTINCT FROM p_expected OR coalesce(previous_state,false)=paused THEN
    RAISE EXCEPTION 'Re-read current access before changing it' USING ERRCODE='40001';
  END IF;
  revision := p_expected + 1;
  closed_sessions := 0;
  stopped_schedules := 0;
  -- Take session rows before the teaching lock, matching normal request order.
  IF paused THEN
    UPDATE public.sessions s SET revoked_at=clock_timestamp() FROM public.workspace_members m
      WHERE m.workspace_id=p_workspace AND s.member_id=m.id AND s.revoked_at IS NULL;
    GET DIAGNOSTICS closed_sessions = ROW_COUNT;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('academics:' || p_workspace,0));
  INSERT INTO public.pilot_access_events(workspace_id,revision,paused,reason)
    VALUES (p_workspace,p_expected+1,p_reason<>'reviewed',p_reason);
  IF paused THEN
    UPDATE public.agent_weekly_schedules SET state='revoked',revision=agent_weekly_schedules.revision+1
      WHERE workspace_id=p_workspace AND state IN ('active','paused');
    GET DIAGNOSTICS stopped_schedules = ROW_COUNT;
    UPDATE public.agent_runs SET state='cancelled' WHERE workspace_id=p_workspace AND state='running';
    UPDATE public.agent_approvals SET expires_at=created_at+interval '1 millisecond'
      WHERE workspace_id=p_workspace AND expires_at>clock_timestamp();
  END IF;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.pilot_access(uuid,integer,text) FROM PUBLIC,afterbell_app,afterbell_auditor;
COMMIT;
