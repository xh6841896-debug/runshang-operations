-- 公开问卷是独立随机入口，不创建外部人员账号，也不向填写者开放答卷或统计查询。
CREATE TABLE activity_survey_link (
 survey_id uuid PRIMARY KEY REFERENCES activity_survey(id),
 token varchar(43) NOT NULL UNIQUE CHECK(token ~ '^[A-Za-z0-9_-]{43}$'),
 enabled boolean NOT NULL DEFAULT true,created_by uuid NOT NULL REFERENCES iam_employee(id),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
-- 匿名答卷没有员工操作者；独立提交标识只用于网络重试幂等，不宣称是一人只能填一次。
ALTER TABLE evaluation_response ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE evaluation_response ADD COLUMN public_submission_id uuid;
CREATE UNIQUE INDEX evaluation_public_submission ON evaluation_response(survey_id,public_submission_id)
 WHERE public_submission_id IS NOT NULL;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON activity_survey_link TO runshang_runtime;
  REVOKE DELETE,TRUNCATE ON activity_survey_link FROM runshang_runtime;
 END IF;
END $$;
