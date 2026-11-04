-- 常用文本区分个人与所属部门；收藏只保存目录标识，读取时重新验证业务范围。
CREATE TABLE common_text_option (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),field_key varchar(40) NOT NULL,
 employee_id uuid REFERENCES iam_employee(id),department_id uuid REFERENCES iam_department(id),
 value varchar(100) NOT NULL CHECK(length(btrim(value))>0),created_by uuid NOT NULL REFERENCES iam_employee(id),
 CHECK((employee_id IS NULL) <> (department_id IS NULL)),
 UNIQUE NULLS NOT DISTINCT(field_key,employee_id,department_id,value)
);
CREATE TABLE file_folder_favorite (
 employee_id uuid NOT NULL REFERENCES iam_employee(id),folder varchar(300) NOT NULL,label varchar(500) NOT NULL,
 PRIMARY KEY(employee_id,folder)
);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
  GRANT SELECT,INSERT,DELETE ON common_text_option,file_folder_favorite TO runshang_runtime;
  REVOKE UPDATE,TRUNCATE ON common_text_option,file_folder_favorite FROM runshang_runtime;
 END IF;
END $$;
