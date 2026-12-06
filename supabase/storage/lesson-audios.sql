-- Akademi ders TTS CDN — public bucket `lesson-audios`.
-- ops:migrate kilitli sekiz SQL'e EKLENMEZ. Dashboard SQL Editor (Storage).
-- Okuma herkese açıktır. Yazma yalnız service_role (yayın servisi).
-- Vatandaş JWT bu kovaya INSERT/UPDATE/DELETE yapamaz.
-- Kod SSOT: lib/academy/lesson-audio-grant.ts (lisanslı ses bu kovaya yazılmaz).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'lesson-audios',
  'lesson-audios',
  true,
  20971520,
  ARRAY['audio/wav', 'audio/mpeg']::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 20971520,
  allowed_mime_types = ARRAY['audio/wav', 'audio/mpeg']::text[];

DROP POLICY IF EXISTS "lesson_audios_public_read" ON storage.objects;
DROP POLICY IF EXISTS "lesson_audios_authenticated_insert" ON storage.objects;
DROP POLICY IF EXISTS "lesson_audios_authenticated_update" ON storage.objects;
DROP POLICY IF EXISTS "lesson_audios_service_insert" ON storage.objects;
DROP POLICY IF EXISTS "lesson_audios_service_update" ON storage.objects;
DROP POLICY IF EXISTS "lesson_audios_service_delete" ON storage.objects;

CREATE POLICY "lesson_audios_public_read"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'lesson-audios');

CREATE POLICY "lesson_audios_service_insert"
ON storage.objects
FOR INSERT
TO service_role
WITH CHECK (
  bucket_id = 'lesson-audios'
  AND (storage.foldername(name))[1] IN ('lessons', 'demo')
);

CREATE POLICY "lesson_audios_service_update"
ON storage.objects
FOR UPDATE
TO service_role
USING (
  bucket_id = 'lesson-audios'
  AND (storage.foldername(name))[1] IN ('lessons', 'demo')
)
WITH CHECK (
  bucket_id = 'lesson-audios'
  AND (storage.foldername(name))[1] IN ('lessons', 'demo')
);

CREATE POLICY "lesson_audios_service_delete"
ON storage.objects
FOR DELETE
TO service_role
USING (
  bucket_id = 'lesson-audios'
  AND (storage.foldername(name))[1] IN ('lessons', 'demo')
);
