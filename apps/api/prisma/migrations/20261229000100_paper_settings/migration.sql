-- The default is an editing aid. Only the deadlines on assignment_targets
-- decide whether a particular student can submit an already published paper.
ALTER TABLE public.paper_versions
  ADD COLUMN paper_type text NOT NULL DEFAULT 'homework',
  ADD COLUMN default_due_at timestamptz(3),
  ADD CONSTRAINT paper_version_type CHECK (paper_type IN ('homework', 'quiz', 'exam'));
