-- 专用业务表与项目复合外键绑定，禁止跨项目拼接场次、名单、签到和评价。
CREATE TABLE project_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL REFERENCES project_record(id),
    name VARCHAR(160) NOT NULL,kind VARCHAR(16) NOT NULL CHECK(kind IN ('TRAINING','VISIT','ONLINE','HYBRID')),
    starts_at TIMESTAMPTZ NOT NULL,ends_at TIMESTAMPTZ NOT NULL,region VARCHAR(100) NOT NULL,
    capacity INTEGER NOT NULL CHECK(capacity>=0),roster_deadline TIMESTAMPTZ,
    venue_id UUID REFERENCES business_resource(id),venue_details VARCHAR(2000) NOT NULL DEFAULT '',
    logistics VARCHAR(2000) NOT NULL DEFAULT '',meeting_url VARCHAR(1000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','COMPLETED','CANCELLED')),
    result VARCHAR(3000) NOT NULL DEFAULT '',revision BIGINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(project_id,id),CHECK(ends_at>starts_at)
);
CREATE TABLE activity_agenda (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    name VARCHAR(160) NOT NULL,kind VARCHAR(20) NOT NULL CHECK(kind IN ('CHECKIN','SPEECH','POLICY','COURSE','INTERACTION')),
    sort_order INTEGER NOT NULL,starts_at TIMESTAMPTZ NOT NULL,ends_at TIMESTAMPTZ NOT NULL,
    lecturer_id UUID REFERENCES business_resource(id),description VARCHAR(2000) NOT NULL DEFAULT '',
    confirmed_at TIMESTAMPTZ,confirmed_by UUID REFERENCES iam_employee(id),revision BIGINT NOT NULL DEFAULT 0,
    UNIQUE(project_id,activity_id,id),FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id),CHECK(ends_at>starts_at)
);
CREATE TABLE activity_roster (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,phone VARCHAR(40) NOT NULL DEFAULT '',enterprise_id UUID REFERENCES business_resource(id),
    enterprise_name VARCHAR(160) NOT NULL DEFAULT '',position VARCHAR(100) NOT NULL DEFAULT '',source VARCHAR(100) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','FORMAL','WAITLIST','REJECTED','CANCELLED')),
    revision BIGINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(project_id,activity_id,id),FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id)
);
CREATE INDEX idx_roster_phone ON activity_roster(project_id,activity_id,phone);
CREATE TABLE attendance_node (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,occurs_at TIMESTAMPTZ NOT NULL,revision BIGINT NOT NULL DEFAULT 0,
    UNIQUE(project_id,activity_id,id),FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id)
);
CREATE TABLE attendance_record (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL,activity_id UUID NOT NULL,node_id UUID NOT NULL,roster_id UUID NOT NULL,
    status VARCHAR(16) NOT NULL CHECK(status IN ('PRESENT','LATE','EARLY','LEAVE','ABSENT','MAKEUP')),
    reason VARCHAR(1000) NOT NULL,actor_id UUID NOT NULL REFERENCES iam_employee(id),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(node_id,roster_id),FOREIGN KEY(project_id,activity_id,node_id) REFERENCES attendance_node(project_id,activity_id,id),
    FOREIGN KEY(project_id,activity_id,roster_id) REFERENCES activity_roster(project_id,activity_id,id)
);
CREATE TABLE enterprise_service (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),project_id UUID NOT NULL REFERENCES project_record(id),
    name VARCHAR(160) NOT NULL,service_type VARCHAR(100) NOT NULL,enterprise_ids UUID[] NOT NULL DEFAULT '{}',
    expert_ids UUID[] NOT NULL DEFAULT '{}',contact VARCHAR(200) NOT NULL DEFAULT '',situation VARCHAR(3000) NOT NULL DEFAULT '',
    problem VARCHAR(3000) NOT NULL DEFAULT '',objective VARCHAR(2000) NOT NULL DEFAULT '',diagnosis VARCHAR(3000) NOT NULL DEFAULT '',
    advice VARCHAR(3000) NOT NULL DEFAULT '',feedback VARCHAR(3000) NOT NULL DEFAULT '',result VARCHAR(3000) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL CHECK(status IN ('PLANNED','EXECUTED','FOLLOWING','CLOSED')),
    revision BIGINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(project_id,id)
);
ALTER TABLE project_work ADD COLUMN service_id UUID;
ALTER TABLE project_work ADD FOREIGN KEY(project_id,service_id) REFERENCES enterprise_service(project_id,id);
ALTER TABLE project_material ADD COLUMN activity_id UUID;
ALTER TABLE project_material ADD COLUMN agenda_id UUID;
ALTER TABLE project_material ADD COLUMN service_id UUID;
ALTER TABLE project_material ADD FOREIGN KEY(project_id,activity_id) REFERENCES project_activity(project_id,id);
ALTER TABLE project_material ADD FOREIGN KEY(project_id,service_id) REFERENCES enterprise_service(project_id,id);
CREATE UNIQUE INDEX uq_lecturer_evidence ON project_material(agenda_id) WHERE agenda_id IS NOT NULL;
-- 业务历史不提供物理删除；取消、拒绝和关闭都通过带原因的应用操作完成。
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='runshang_runtime') THEN
        GRANT SELECT,INSERT,UPDATE ON project_activity,activity_agenda,activity_roster,attendance_node,attendance_record,enterprise_service TO runshang_runtime;
        REVOKE DELETE,TRUNCATE ON project_activity,activity_agenda,activity_roster,attendance_node,attendance_record,enterprise_service FROM runshang_runtime;
    END IF;
END $$;
