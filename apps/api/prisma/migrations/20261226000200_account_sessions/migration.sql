BEGIN;

-- CreateTable
CREATE TABLE "auth_identities" (
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,

    CONSTRAINT "auth_identities_pkey" PRIMARY KEY ("kind","subject")
);

-- CreateTable
CREATE TABLE "credentials" (
    "user_id" UUID NOT NULL,
    "password_hash" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credentials_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "member_roles" (
    "member_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "number" TEXT NOT NULL,

    CONSTRAINT "member_roles_pkey" PRIMARY KEY ("member_id","role")
);

-- CreateTable
CREATE TABLE "workspace_invitations" (
    "token_hash" TEXT NOT NULL,
    "workspace_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "used_by" UUID,

    CONSTRAINT "workspace_invitations_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "member_id" UUID,
    "role" TEXT,
    "device" TEXT NOT NULL,
    "personal" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "event" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_consents" (
    "user_id" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_consents_pkey" PRIMARY KEY ("user_id","version")
);

-- CreateTable
CREATE TABLE "sms_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "sms_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deletion_requests" (
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deletion_requests_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_user_id_kind_key" ON "auth_identities"("user_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "member_roles_workspace_id_role_number_key" ON "member_roles"("workspace_id", "role", "number");

-- CreateIndex
CREATE INDEX "workspace_invitations_workspace_id_expires_at_idx" ON "workspace_invitations"("workspace_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_expires_at_idx" ON "sessions"("user_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE INDEX "sessions_member_id_role_idx" ON "sessions"("member_id", "role");

-- CreateIndex
CREATE INDEX "login_events_key_hash_created_at_idx" ON "login_events"("key_hash", "created_at");

-- CreateIndex
CREATE INDEX "login_events_user_id_created_at_idx" ON "login_events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "sms_challenges_phone_purpose_created_at_idx" ON "sms_challenges"("phone", "purpose", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_members_id_user_id_key" ON "workspace_members"("id", "user_id");

-- AddForeignKey
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "member_roles" ADD CONSTRAINT "member_roles_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_used_by_fkey" FOREIGN KEY ("used_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_member_id_user_id_fkey" FOREIGN KEY ("member_id", "user_id") REFERENCES "workspace_members"("id", "user_id") ON DELETE NO ACTION ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_member_id_role_fkey" FOREIGN KEY ("member_id", "role") REFERENCES "member_roles"("member_id", "role") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "login_events" ADD CONSTRAINT "login_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "deletion_requests" ADD CONSTRAINT "deletion_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE public.auth_identities ADD CHECK (kind IN ('account', 'phone') AND btrim(subject) <> '');
ALTER TABLE public.member_roles ADD CHECK (role IN ('student', 'teacher', 'admin') AND btrim(number) <> '');
ALTER TABLE public.workspace_invitations ADD CHECK (role IN ('student', 'teacher', 'admin') AND btrim(number) <> '');
ALTER TABLE public.sessions ADD CHECK ((member_id IS NULL) = (role IS NULL));
ALTER TABLE public.sms_challenges ADD CHECK (attempts >= 0);

-- Authentication must work before a user or workspace has been selected.
-- The auditor has no access to credentials, tokens or login history.
REVOKE ALL ON public.auth_identities, public.credentials, public.member_roles, public.workspace_invitations,
    public.sessions, public.login_events, public.user_consents, public.sms_challenges, public.deletion_requests
    FROM PUBLIC, afterbell_app, afterbell_auditor;
GRANT SELECT, INSERT ON public.auth_identities, public.credentials, public.sessions, public.login_events,
    public.user_consents, public.sms_challenges, public.deletion_requests TO afterbell_app;
GRANT UPDATE (subject) ON public.auth_identities TO afterbell_app;
GRANT UPDATE (password_hash, updated_at) ON public.credentials TO afterbell_app;
GRANT UPDATE (token_hash, member_id, role, last_seen_at, expires_at, revoked_at) ON public.sessions TO afterbell_app;
GRANT UPDATE (attempts, used_at) ON public.sms_challenges TO afterbell_app;

-- Preserve P01 RLS. The API supplies a user ID only after authentication.
-- None of these functions accepts an arbitrary role, workspace or member number.
CREATE FUNCTION public.auth_members(p_user uuid)
RETURNS TABLE (member_id uuid, workspace_id uuid, workspace_name text, role text, number text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT m.id, m.workspace_id, coalesce(s.name, '个人教学空间'), r.role, r.number
      FROM public.workspace_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.member_roles r ON r.member_id = m.id AND r.workspace_id = m.workspace_id
      JOIN public.workspaces w ON w.id = m.workspace_id
      LEFT JOIN public.schools s ON s.id = w.school_id
     WHERE u.id = p_user AND u.disabled_at IS NULL AND m.active
       AND m.valid_from <= statement_timestamp()
       AND (m.valid_until IS NULL OR m.valid_until > statement_timestamp())
     ORDER BY m.valid_from, m.id, r.role
$$;

CREATE FUNCTION public.auth_register(p_name text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    INSERT INTO public.users(display_name) VALUES (btrim(p_name)) RETURNING id
$$;

CREATE FUNCTION public.auth_personal(p_user uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    space_id uuid;
    membership uuid;
BEGIN
    -- Serialise concurrent first-time requests for this account.
    PERFORM 1 FROM public.users WHERE id = p_user AND disabled_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT w.id INTO space_id FROM public.workspaces w WHERE owner_id = p_user ORDER BY created_at, id LIMIT 1;
    IF FOUND THEN
        -- Never reactivate an explicitly disabled membership or revoked role.
        SELECT member_id INTO membership FROM public.auth_members(p_user)
         WHERE workspace_id = space_id AND role = 'teacher';
        RETURN membership;
    END IF;
    INSERT INTO public.workspaces(owner_id) VALUES (p_user) RETURNING id INTO space_id;
    INSERT INTO public.workspace_members(workspace_id, user_id) VALUES (space_id, p_user) RETURNING id INTO membership;
    INSERT INTO public.member_roles(workspace_id, member_id, role, number)
        VALUES (space_id, membership, 'teacher', 'P' || upper(left(membership::text, 8)));
    RETURN membership;
END;
$$;

CREATE FUNCTION public.auth_join(p_user uuid, p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    invitation public.workspace_invitations%ROWTYPE;
    existing public.workspace_members%ROWTYPE;
    membership uuid;
BEGIN
    PERFORM 1 FROM public.users WHERE id = p_user AND disabled_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT i.* INTO invitation FROM public.workspace_invitations i
      JOIN public.workspaces w ON w.id = i.workspace_id AND w.school_id IS NOT NULL
     WHERE i.token_hash = p_hash AND i.used_at IS NULL FOR UPDATE OF i;
    IF NOT FOUND OR invitation.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
    SELECT * INTO existing FROM public.workspace_members
     WHERE user_id = p_user AND workspace_id = invitation.workspace_id FOR UPDATE;
    IF FOUND THEN
        IF NOT existing.active OR existing.valid_from > statement_timestamp()
           OR existing.valid_until <= statement_timestamp() THEN RETURN NULL; END IF;
        membership := existing.id;
    ELSE
        INSERT INTO public.workspace_members(workspace_id, user_id)
            VALUES (invitation.workspace_id, p_user) RETURNING id INTO membership;
    END IF;
    INSERT INTO public.member_roles(workspace_id, member_id, role, number)
        VALUES (invitation.workspace_id, membership, invitation.role, invitation.number);
    UPDATE public.workspace_invitations SET used_at = clock_timestamp(), used_by = p_user WHERE token_hash = p_hash;
    RETURN membership;
EXCEPTION
    -- Duplicate number or existing role. Roll back all effects of this call.
    WHEN unique_violation THEN RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.auth_members(uuid), public.auth_register(text),
    public.auth_personal(uuid), public.auth_join(uuid, text) FROM PUBLIC, afterbell_auditor;
GRANT EXECUTE ON FUNCTION public.auth_members(uuid), public.auth_register(text),
    public.auth_personal(uuid), public.auth_join(uuid, text) TO afterbell_app;

COMMIT;
