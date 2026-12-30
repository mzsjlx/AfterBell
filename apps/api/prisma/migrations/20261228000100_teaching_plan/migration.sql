-- One upcoming lecture per teaching group. Weekly rules and past rosters stay intact.
ALTER TABLE public.teaching_groups
  ADD COLUMN lecture_on date,
  ADD COLUMN lecture_no integer,
  ADD COLUMN lecture_title text,
  ADD CONSTRAINT teaching_group_lecture CHECK (
    (lecture_on IS NOT NULL OR (lecture_no IS NULL AND lecture_title IS NULL))
    AND (lecture_no IS NULL OR lecture_no BETWEEN 1 AND 9999)
    AND (lecture_title IS NULL OR length(trim(lecture_title)) BETWEEN 1 AND 120)
  );
GRANT UPDATE(lecture_on, lecture_no, lecture_title) ON public.teaching_groups TO afterbell_app;
