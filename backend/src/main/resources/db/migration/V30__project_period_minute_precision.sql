-- 项目周期采用业务本地日期时间，与活动的带时区时刻分开；旧日期无损保留在当天零点。
ALTER TABLE project_record ALTER COLUMN start_date TYPE timestamp(0) WITHOUT TIME ZONE USING start_date::timestamp;
ALTER TABLE project_record ALTER COLUMN end_date TYPE timestamp(0) WITHOUT TIME ZONE USING end_date::timestamp;
COMMENT ON COLUMN project_record.start_date IS '项目开始时间，Asia/Shanghai业务本地时间，界面精确到分钟';
COMMENT ON COLUMN project_record.end_date IS '项目结束时间，Asia/Shanghai业务本地时间，界面精确到分钟';
