-- Older sessions keep the category in their recap, if one was recorded.
ALTER TABLE public.lessons ADD COLUMN launch_kind text
  CHECK (launch_kind IN ('讲授课','习题课','实验课','实践课','讨论课','其他'));
