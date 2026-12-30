BEGIN;

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "materials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "library" TEXT NOT NULL,
    "group_id" UUID,
    "lesson_id" UUID,
    "title" TEXT NOT NULL,
    "folder" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "withdrawn" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "file_id" UUID NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "resource_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_grants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "group_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "download" BOOLEAN NOT NULL DEFAULT false,
    "retrieve" BOOLEAN NOT NULL DEFAULT false,
    "quiz" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "resource_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_bookmarks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "saved" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "material_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "material_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "material_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "material_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "files_workspace_id_owner_id_idx" ON "files"("workspace_id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "files_workspace_id_id_key" ON "files"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "materials_workspace_id_owner_id_updated_at_idx" ON "materials"("workspace_id", "owner_id", "updated_at");

-- CreateIndex
CREATE INDEX "materials_workspace_id_library_group_id_lesson_id_idx" ON "materials"("workspace_id", "library", "group_id", "lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "materials_workspace_id_id_key" ON "materials"("workspace_id", "id");

-- CreateIndex
CREATE INDEX "resource_versions_workspace_id_file_id_idx" ON "resource_versions"("workspace_id", "file_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_versions_workspace_id_material_id_revision_key" ON "resource_versions"("workspace_id", "material_id", "revision");

-- CreateIndex
CREATE INDEX "resource_grants_workspace_id_group_id_active_idx" ON "resource_grants"("workspace_id", "group_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "resource_grants_workspace_id_material_id_group_id_key" ON "resource_grants"("workspace_id", "material_id", "group_id") NULLS NOT DISTINCT;

-- CreateIndex
CREATE INDEX "material_bookmarks_workspace_id_material_id_idx" ON "material_bookmarks"("workspace_id", "material_id");

-- CreateIndex
CREATE UNIQUE INDEX "material_bookmarks_workspace_id_member_id_material_id_key" ON "material_bookmarks"("workspace_id", "member_id", "material_id");

-- CreateIndex
CREATE INDEX "material_actions_workspace_id_material_id_created_at_idx" ON "material_actions"("workspace_id", "material_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "material_actions_workspace_id_member_id_request_key_key" ON "material_actions"("workspace_id", "member_id", "request_key");

-- CreateIndex
CREATE INDEX "material_access_workspace_id_material_id_created_at_idx" ON "material_access"("workspace_id", "material_id", "created_at");

-- CreateIndex
CREATE INDEX "material_access_workspace_id_member_id_created_at_idx" ON "material_access"("workspace_id", "member_id", "created_at");

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_workspace_id_owner_id_fkey" FOREIGN KEY ("workspace_id", "owner_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_workspace_id_owner_id_fkey" FOREIGN KEY ("workspace_id", "owner_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "materials" ADD CONSTRAINT "materials_workspace_id_lesson_id_group_id_fkey" FOREIGN KEY ("workspace_id", "lesson_id", "group_id") REFERENCES "lesson_groups"("workspace_id", "lesson_id", "group_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_workspace_id_material_id_fkey" FOREIGN KEY ("workspace_id", "material_id") REFERENCES "materials"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_workspace_id_file_id_fkey" FOREIGN KEY ("workspace_id", "file_id") REFERENCES "files"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "resource_grants" ADD CONSTRAINT "resource_grants_workspace_id_material_id_fkey" FOREIGN KEY ("workspace_id", "material_id") REFERENCES "materials"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "resource_grants" ADD CONSTRAINT "resource_grants_workspace_id_group_id_fkey" FOREIGN KEY ("workspace_id", "group_id") REFERENCES "teaching_groups"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_bookmarks" ADD CONSTRAINT "material_bookmarks_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_bookmarks" ADD CONSTRAINT "material_bookmarks_workspace_id_material_id_fkey" FOREIGN KEY ("workspace_id", "material_id") REFERENCES "materials"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_actions" ADD CONSTRAINT "material_actions_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_actions" ADD CONSTRAINT "material_actions_workspace_id_material_id_fkey" FOREIGN KEY ("workspace_id", "material_id") REFERENCES "materials"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_access" ADD CONSTRAINT "material_access_workspace_id_member_id_fkey" FOREIGN KEY ("workspace_id", "member_id") REFERENCES "workspace_members"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "material_access" ADD CONSTRAINT "material_access_workspace_id_material_id_fkey" FOREIGN KEY ("workspace_id", "material_id") REFERENCES "materials"("workspace_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- The API validates the file format before creating any records. A stored
-- original must also match the size and digest used to identify its bytes.
ALTER TABLE public.files ADD CHECK (
    btrim(filename) <> '' AND format ~ '^[a-z0-9]+$'
    AND byte_size BETWEEN 1 AND 12582912 AND octet_length(content) = byte_size
    AND sha256 = encode(sha256(content), 'hex')
);
ALTER TABLE public.materials ADD CHECK (
    btrim(title) <> '' AND revision > 0
    AND library IN ('personal','course','school')
    AND (library = 'course') = (group_id IS NOT NULL)
    AND (lesson_id IS NULL OR group_id IS NOT NULL)
);
ALTER TABLE public.resource_versions ADD CHECK (revision > 0);
ALTER TABLE public.material_actions ADD CHECK (
    revision > 0 AND btrim(action) <> '' AND digest ~ '^[0-9a-f]{64}$'
);
ALTER TABLE public.material_access ADD CHECK (revision > 0 AND btrim(action) <> '');

-- The class of a course item is immutable. Personal items can also have
-- grants for individual classes, while a school item has one school grant.
CREATE FUNCTION public.check_material_grant() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    IF EXISTS (
        SELECT FROM public.materials m
         WHERE (m.workspace_id, m.id) = (NEW.workspace_id, NEW.material_id)
           AND m.library <> 'personal' AND m.group_id IS DISTINCT FROM NEW.group_id
    ) THEN
        RAISE EXCEPTION 'Invalid material grant scope' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_material_grant() FROM PUBLIC, afterbell_app, afterbell_auditor;
CREATE TRIGGER check_material_grant
    BEFORE INSERT OR UPDATE OF workspace_id, material_id, group_id ON public.resource_grants
    FOR EACH ROW EXECUTE FUNCTION public.check_material_grant();

-- Scope each transaction to its current active membership. Within this
-- workspace, the API rechecks the caller's rights on every material request.
DO $policies$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['files','materials','resource_versions','resource_grants',
                             'material_bookmarks','material_actions','material_access']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, afterbell_app, afterbell_auditor', t);
        EXECUTE format('GRANT SELECT, INSERT ON public.%I TO afterbell_app', t);
        EXECUTE format('CREATE POLICY migrate ON public.%I TO afterbell_migrator USING (true) WITH CHECK (true)', t);
        EXECUTE format('CREATE POLICY material_space ON public.%I TO afterbell_app
            USING (workspace_id=(SELECT public.academic_scope()))
            WITH CHECK (workspace_id=(SELECT public.academic_scope()))', t);
    END LOOP;
END;
$policies$;

-- Originals, versions, receipts and access events are append-only.
GRANT UPDATE (lesson_id,title,folder,category,revision,withdrawn,updated_at) ON public.materials TO afterbell_app;
GRANT UPDATE (active,download,retrieve,quiz,updated_at) ON public.resource_grants TO afterbell_app;
GRANT UPDATE (saved) ON public.material_bookmarks TO afterbell_app;

COMMIT;
