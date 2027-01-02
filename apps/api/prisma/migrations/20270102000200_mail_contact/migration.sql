-- A favourite does not pin, mute or clear a conversation.
ALTER TABLE public.mail_states ADD COLUMN contact boolean NOT NULL DEFAULT false;
