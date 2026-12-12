SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle TO 'ISO, YMD';
-- Concatenate fixed-size row digests, never full game bodies.
SELECT 'records', count(*), encode(sha256(convert_to(coalesce(string_agg(
  encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'), '' ORDER BY kind COLLATE "C", id COLLATE "C"),''),'UTF8')),'hex')
FROM records r;
SELECT 'record_history', count(*), encode(sha256(convert_to(coalesce(string_agg(
  encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'), '' ORDER BY kind COLLATE "C", id COLLATE "C", rev),''),'UTF8')),'hex')
FROM record_history r;
SELECT 'ai_usage', count(*), encode(sha256(convert_to(coalesce(string_agg(
  encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'), '' ORDER BY id),''),'UTF8')),'hex')
FROM ai_usage r;
SELECT 'gemini_quota', count(*), encode(sha256(convert_to(coalesce(string_agg(
  encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex'), '' ORDER BY day),''),'UTF8')),'hex')
FROM gemini_quota r;
