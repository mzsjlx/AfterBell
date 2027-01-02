-- Media inherits the current room, clearance and tenancy of its message.
ALTER TABLE public.mail_messages
  ADD COLUMN media_type text,
  ADD COLUMN media bytea,
  ADD CONSTRAINT mail_media_pair CHECK (
    (media_type IS NULL AND media IS NULL) OR
    (kind='text' AND media IS NOT NULL AND media_type IS NOT NULL
     AND octet_length(media) BETWEEN 1 AND 524288
     AND ((media_type='image/jpeg' AND body='[图片]') OR
          (media_type IN ('audio/webm','audio/ogg','audio/mp4') AND body='[语音]')))
  );
