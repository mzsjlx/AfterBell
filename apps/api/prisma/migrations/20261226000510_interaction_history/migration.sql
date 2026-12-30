BEGIN;

-- Older questions have no explicit round. Reconstruct it from the recorded
-- launch time, with zero reserved for questions before the first activity.
ALTER TABLE public.lesson_questions ADD COLUMN round INTEGER NOT NULL DEFAULT 0 CHECK (round >= 0);
UPDATE public.lesson_questions q SET round = coalesce((
  SELECT max(a.round) FROM public.activities a
   WHERE a.workspace_id=q.workspace_id AND a.lesson_id=q.lesson_id AND a.created_at<=q.created_at
),0);

CREATE TABLE public.response_versions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL,
  lesson_id UUID NOT NULL,
  response_id UUID NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  answer TEXT NOT NULL CHECK (btrim(answer) <> ''),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT response_version_parent FOREIGN KEY (workspace_id,lesson_id,response_id)
    REFERENCES public.responses(workspace_id,lesson_id,id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX response_version_unique ON public.response_versions(workspace_id,lesson_id,response_id,revision);

-- No fabricated earlier answers. Preserve only the actual submitted text, if present.
INSERT INTO public.response_versions(workspace_id,lesson_id,response_id,revision,answer,created_at)
  SELECT workspace_id,lesson_id,id,revision,answer,updated_at FROM public.responses
  WHERE status='answered' AND btrim(answer)<>'';

ALTER TABLE public.response_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.response_versions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.response_versions FROM PUBLIC, afterbell_app, afterbell_auditor;
GRANT SELECT, INSERT ON public.response_versions TO afterbell_app;
CREATE POLICY migrate ON public.response_versions TO afterbell_migrator USING(true) WITH CHECK(true);
CREATE POLICY response_owner ON public.response_versions TO afterbell_app
  USING (workspace_id=(SELECT public.academic_scope()) AND EXISTS (
    SELECT FROM public.responses r WHERE r.id=response_id
      AND r.member_id=nullif(current_setting('app.member_id',true),'')::uuid
  ))
  WITH CHECK (workspace_id=(SELECT public.academic_scope()) AND EXISTS (
    SELECT FROM public.responses r WHERE r.id=response_id
      AND r.member_id=nullif(current_setting('app.member_id',true),'')::uuid
      AND r.status='answered' AND r.revision=response_versions.revision AND r.answer=response_versions.answer
  ));

COMMIT;
