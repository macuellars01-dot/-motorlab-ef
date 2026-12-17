BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SELECT json_build_object('items',coalesce(json_agg(json_build_object(
 'id',id,'type',type,'data',data,'updatedAt',updated_at,'deleted',deleted
) ORDER BY id COLLATE "C"),'[]'::json)) FROM public.items;
COMMIT;
