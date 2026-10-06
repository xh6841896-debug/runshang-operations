-- 取消议程保留讲师、评价及文件历史；排期冲突与复制只使用未取消记录。
ALTER TABLE activity_agenda ADD COLUMN cancelled boolean NOT NULL DEFAULT false;
ALTER TABLE activity_agenda ADD COLUMN cancellation_reason varchar(1000) NOT NULL DEFAULT '';
COMMENT ON COLUMN activity_agenda.cancelled IS '取消后不占讲师排期，保留全部业务历史';
