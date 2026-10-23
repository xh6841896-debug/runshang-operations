package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.sql.Array;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 公开报名仅接受已发布定义中的字段，校验活动时段、微信身份并记录审计。 */
@Service
@Transactional
public class ActivityRegistrationService {
    private final JdbcTemplate jdbc;
    private final ModuleAccess access;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    private final PublicEntryLinks links;
    private final WechatBindingService binding;
    private final WechatIdentityService wechat;
    private final RegistrationPageService pages;

    public ActivityRegistrationService(
        JdbcTemplate jdbc,
        ModuleAccess access,
        ProjectDirectory directory,
        ProjectAudit audit,
        ObjectMapper mapper,
        PublicEntryLinks links,
        WechatBindingService binding,
        WechatIdentityService wechat,
        RegistrationPageService pages
    ) {
        this.jdbc = jdbc;
        this.access = access;
        this.directory = directory;
        this.audit = audit;
        this.mapper = mapper;
        this.links = links;
        this.binding = binding;
        this.wechat = wechat;
        this.pages = pages;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('project:read')")
    public ActivityRegistrationService.LinkView link(UUID project, UUID activity) {
        this.access.read(project, "activities");
        this.access.read(project, "roster");
        this.access.activity(project, activity);
        List<Map<String, Object>> rows = this.jdbc
            .queryForList("SELECT token,enabled FROM activity_registration_link WHERE project_id=? AND activity_id=?", new Object[]{project, activity});
        long count = (Long)Objects.requireNonNull(
            (Long)this.jdbc
                .queryForObject(
                    "SELECT count(*) FROM activity_registration_submission WHERE project_id=? AND activity_id=?", Long.class, new Object[]{project, activity}
                )
        );

        String base;
        try {
            base = this.links.base();
        } catch (ApiException exception) {
            base = "";
        }

        boolean configured = !base.isEmpty();
        if (rows.isEmpty()) {
            return new ActivityRegistrationService.LinkView(false, false, "", "", configured, count);
        }

        Map<String, Object> row = rows.getFirst();
        boolean enabled = Boolean.TRUE.equals(row.get("enabled"));
        Map<String, Object> context = this.context((String)row.get("token"));
        boolean accepting = enabled && this.accepting(context);
        String url = enabled && configured ? base + "/registration/" + row.get("token") : "";
        return new ActivityRegistrationService.LinkView(enabled, accepting, url, url.isBlank() ? "" : this.links.qr(url), configured, count);
    }

    @PreAuthorize("hasAuthority('project:read') and (hasAuthority('project:manage') or hasAuthority('project:assigned-manage'))")
    public ActivityRegistrationService.LinkView manage(UUID project, UUID activity, ActivityRegistrationService.ManageInput input) {
        this.access.write(project, "activities");
        this.access.read(project, "roster");
        this.access.activeActivity(project, activity);
        List<Map<String, Object>> previous = this.jdbc
            .queryForList("SELECT enabled FROM activity_registration_link WHERE project_id=? AND activity_id=?", new Object[]{project, activity});
        if (input.action().equals("ENABLE") && !previous.isEmpty() && Boolean.TRUE.equals(previous.getFirst().get("enabled"))) {
            return this.link(project, activity);
        }

        if (!input.action().equals("DISABLE")) {
            this.links.base();
        }

        if (input.action().equals("DISABLE")) {
            this.jdbc
                .update(
                    "UPDATE activity_registration_link SET enabled=false,updated_at=now() WHERE project_id=? AND activity_id=?", new Object[]{project, activity}
                );
        } else {
            String token = this.links.token();
            this.jdbc
                .update(
                    "INSERT INTO activity_registration_link(project_id,activity_id,token,created_by) VALUES (?,?,?,?)\nON CONFLICT(activity_id) DO UPDATE SET token=excluded.token,enabled=true,updated_at=now()\n",
                    new Object[]{project, activity, token, this.directory.actor().employeeId()}
                );
        }

        this.audit
            .record(
                "REGISTRATION_" + input.action(),
                "project_activity",
                activity,
                project,
                "维护企业报名入口",
                previous.isEmpty() ? null : previous.getFirst(),
                Map.of("enabled", !input.action().equals("DISABLE"))
            );
        return this.link(project, activity);
    }

    @Transactional(readOnly = true)
    public ActivityRegistrationService.PublicView publicInfo(String token) {
        Map<String, Object> row = this.context(token);
        if (!Boolean.TRUE.equals(row.get("enabled"))) {
            this.invalid();
        }

        return new ActivityRegistrationService.PublicView(
            (String)row.get("name"),
            this.time(row, "starts_at"),
            this.time(row, "ends_at"),
            (String)row.get("region"),
            this.deadline(row),
            this.accepting(row),
            this.wechat.enabled(),
            this.wechat.configured(),
            this.wechat.current() != null,
            this.pages.published((UUID)row.get("activity_id"))
        );
    }

    public ActivityRegistrationService.Receipt submit(String token, ActivityRegistrationService.Submission input) {
        Map<String, Object> initial = this.context(token);
        UUID project = (UUID)initial.get("project_id");
        UUID activity = (UUID)initial.get("activity_id");
        this.jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE", new Object[]{project});
        Map<String, Object> row = this.context(token);
        if (!Boolean.TRUE.equals(row.get("enabled"))) {
            this.invalid();
        }

        String enterprise = input.enterpriseName().trim();
        List<ActivityRegistrationService.Person> participants = input.participants()
            .stream()
            .map(p -> new ActivityRegistrationService.Person(p.name().trim(), p.phone(), p.position().trim()))
            .toList();
        if (input.selfIndex() == null || input.selfIndex() >= 0 && input.selfIndex() < participants.size()) {
            if (this.wechat.enabled() || input.selfIndex() != null) {
                this.wechat.require();
            }

            WechatIdentityService.Identity identity = this.wechat.current();
            String submitter = identity == null ? null : RegistrationThrottle.digest(identity.appId() + "\u0000" + identity.openId());
            if (!enterprise.isBlank() && !participants.stream().anyMatch(p -> p.name().isBlank())) {
                String digest;
                try {
                    digest = RegistrationThrottle.digest(
                        this.mapper
                            .writeValueAsString(
                                input.custom() == null
                                    ? (input.selfIndex() == null ? List.of(enterprise, participants) : List.of(enterprise, participants, input.selfIndex()))
                                    : List.of(enterprise, participants, input.selfIndex() == null ? -1 : input.selfIndex(), input.custom())
                            )
                    );
                } catch (JsonProcessingException exception) {
                    throw new IllegalStateException("报名资料序列化失败", exception);
                }

                List<Map<String, Object>> existing = this.jdbc
                    .queryForList(
                        "SELECT payload_digest,roster_ids,submitter_wechat_digest,cardinality(roster_ids) AS total,created_at FROM activity_registration_submission WHERE activity_id=? AND submission_id=?",
                        new Object[]{activity, input.submissionId()}
                    );
                if (!existing.isEmpty()) {
                    Map<String, Object> saved = existing.getFirst();
                    if (!digest.equals(saved.get("payload_digest"))) {
                        throw new ApiException("REGISTRATION_CHANGED", "资料已变化，请重新提交", HttpStatus.CONFLICT);
                    }

                    if (saved.get("submitter_wechat_digest") != null && !saved.get("submitter_wechat_digest").equals(submitter)) {
                        throw new ApiException("REGISTRATION_SUBMITTER", "请使用提交报名时的微信", HttpStatus.FORBIDDEN);
                    }

                    List<UUID> ids = this.savedIds(saved);
                    if (input.selfIndex() != null) {
                        this.binding.verifySelf(ids.get(input.selfIndex()));
                    }

                    boolean owned = this.wechat.enabled() && saved.get("submitter_wechat_digest") != null;
                    return new ActivityRegistrationService.Receipt(
                        input.submissionId().toString(),
                        ((Number)saved.get("total")).intValue(),
                        this.time(saved, "created_at"),
                        owned ? this.binding.cards(project, activity, ids) : List.of()
                    );
                } else {
                    if (!this.accepting(row)) {
                        throw new ApiException("REGISTRATION_CLOSED", "本活动已停止报名", HttpStatus.CONFLICT);
                    }

                    JsonNode pageSnapshot = this.pages.submissionSnapshot(activity, input.custom(), participants.size(), participants);
                    Set<String> phones = new HashSet<>();

                    for (ActivityRegistrationService.Person person : participants) {
                        if (!phones.add(person.phone())) {
                            throw new ApiException("REGISTRATION_DUPLICATE", "参会人手机号不能重复", HttpStatus.CONFLICT);
                        }
                    }

                    ArrayList<Object> duplicateArgs = new ArrayList<>(List.of(project, activity));
                    participants.forEach(p -> {
                        duplicateArgs.add(p.phone());
                        duplicateArgs.add("+86" + p.phone());
                        duplicateArgs.add("86" + p.phone());
                    });
                    String placeholders = String.join(",", Collections.nCopies(participants.size() * 3, "?"));
                    long duplicates = (Long)Objects.requireNonNull(
                        (Long)this.jdbc
                            .queryForObject(
                                "SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=? AND replace(replace(phone,' ',''),'-','') IN ("
                                    + placeholders
                                    + ")",
                                Long.class,
                                duplicateArgs.toArray()
                            )
                    );
                    if (duplicates > 0L) {
                        throw new ApiException("REGISTRATION_DUPLICATE", "资料已登记，请联系活动工作人员核实", HttpStatus.CONFLICT);
                    }

                    long total = (Long)Objects.requireNonNull(
                        (Long)this.jdbc
                            .queryForObject("SELECT count(*) FROM activity_roster WHERE project_id=? AND activity_id=?", Long.class, new Object[]{project, activity})
                    );
                    if (total + participants.size() > 100000L) {
                        throw new ApiException("REGISTRATION_FULL", "报名人数已达上限", HttpStatus.CONFLICT);
                    }

                    ArrayList<UUID> ids = new ArrayList<>();
                    int personIndex = 0;

                    for (ActivityRegistrationService.Person person : participants) {
                        UUID id = UUID.randomUUID();
                        ids.add(id);
                        this.jdbc
                            .update(
                                "INSERT INTO activity_roster(id,project_id,activity_id,name,phone,enterprise_name,position,source,status,registration_data)\nVALUES (?,?,?,?,?,?,?,'企业扫码报名','PENDING',?::jsonb)\n",
                                new Object[]{
                                    id,
                                    project,
                                    activity,
                                    person.name(),
                                    person.phone(),
                                    enterprise,
                                    person.position(),
                                    this.pages.json(this.pages.personSnapshot(pageSnapshot, personIndex++))
                                }
                            );
                    }

                    ArrayList<Object> submissionArgs = new ArrayList<>(
                        List.of(project, activity, input.submissionId(), digest, pageSnapshot.path("version").asInt(), this.pages.json(pageSnapshot))
                    );
                    submissionArgs.add(submitter);
                    submissionArgs.addAll(ids);
                    String rosterPlaceholders = String.join(",", Collections.nCopies(ids.size(), "?::uuid"));
                    Instant submitted = ((Timestamp)Objects.requireNonNull(
                            (Timestamp)this.jdbc
                                .queryForObject(
                                    "INSERT INTO activity_registration_submission(project_id,activity_id,submission_id,payload_digest,page_version,page_snapshot,submitter_wechat_digest,roster_ids)\nVALUES (?,?,?,?,?,?::jsonb,?,ARRAY[\n"
                                        + rosterPlaceholders
                                        + "]) RETURNING created_at",
                                    Timestamp.class,
                                    submissionArgs.toArray()
                                )
                        ))
                        .toInstant();
                    this.audit.externalRegistration((UUID)row.get("department_id"), project, input.submissionId(), ids);
                    if (this.wechat.enabled()) {
                        for (UUID id : ids) {
                            this.binding.issue(project, activity, id);
                        }
                    }

                    if (input.selfIndex() != null) {
                        this.binding.bindSelf(project, activity, ids.get(input.selfIndex()));
                    }

                    return new ActivityRegistrationService.Receipt(
                        input.submissionId().toString(), ids.size(), submitted, this.wechat.enabled() ? this.binding.cards(project, activity, ids) : List.of()
                    );
                }
            } else {
                throw new ApiException("REGISTRATION_FIELDS", "请填写企业名称和参会人姓名", HttpStatus.BAD_REQUEST);
            }
        } else {
            throw new ApiException("REGISTRATION_SELF", "请选择本人参会信息", HttpStatus.BAD_REQUEST);
        }
    }

    private Map<String, Object> context(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) {
            this.invalid();
        }

        List<Map<String, Object>> rows = this.jdbc
            .queryForList(
                "SELECT l.project_id,l.activity_id,l.enabled,a.name,a.starts_at,a.ends_at,a.region,a.roster_deadline,\n    a.status AS activity_status,p.status AS project_status,p.department_id,d.status AS department_status,\n    (coalesce(p.enabled_modules,p.template_snapshot->'definition'->'modules') @> '[\"activities\",\"roster\"]'::jsonb) AS modules_enabled\nFROM activity_registration_link l JOIN project_activity a ON a.project_id=l.project_id AND a.id=l.activity_id\nJOIN project_record p ON p.id=l.project_id JOIN iam_department d ON d.id=p.department_id\nWHERE l.token=? AND p.deleted_at IS NULL\n",
                new Object[]{token}
            );
        if (rows.isEmpty()) {
            this.invalid();
        }

        return rows.getFirst();
    }

    private boolean accepting(Map<String, Object> row) {
        return Boolean.TRUE.equals(row.get("enabled"))
            && Boolean.TRUE.equals(row.get("modules_enabled"))
            && "ACTIVE".equals(row.get("project_status"))
            && "ACTIVE".equals(row.get("department_status"))
            && "PLANNED".equals(row.get("activity_status"))
            && Instant.now().isBefore(this.deadline(row));
    }

    private Instant deadline(Map<String, Object> row) {
        return row.get("roster_deadline") == null ? this.time(row, "starts_at") : this.time(row, "roster_deadline");
    }

    private Instant time(Map<String, Object> row, String key) {
        return ((Timestamp)row.get(key)).toInstant();
    }

    private void invalid() {
        throw new ApiException("REGISTRATION_UNAVAILABLE", "报名链接无效或已停用", HttpStatus.NOT_FOUND);
    }

    private List<UUID> savedIds(Map<String, Object> row) {
        if (row.get("roster_ids") == null) {
            return List.of();
        }

        try {
            return Arrays.<Object>stream((Object[])((Array)row.get("roster_ids")).getArray()).map(value -> (UUID)value).toList();
        } catch (SQLException exception) {
            throw new IllegalStateException("报名收据读取失败", exception);
        }
    }

    public record LinkView(boolean enabled, boolean accepting, String url, String qrDataUrl, boolean addressConfigured, long registrations) {
    }

    public record ManageInput(@NotBlank @Pattern(regexp = "ENABLE|DISABLE|ROTATE") String action) {
    }

    public record Person(
        @NotBlank @Size(max = 100) String name, @NotBlank @Pattern(regexp = "1[3-9][0-9]{9}") String phone, @NotNull @Size(max = 100) String position
    ) {
    }

    public record PublicView(
        String name,
        Instant startsAt,
        Instant endsAt,
        String region,
        Instant deadline,
        boolean accepting,
        boolean wechatEnabled,
        boolean wechatConfigured,
        boolean wechatIdentified,
        RegistrationPageService.PublishedPage design
    ) {
    }

    public record Receipt(String number, int participants, Instant submittedAt, List<WechatBindingService.Card> bindingLinks) {
        public Receipt(String number, int participants, Instant submittedAt) {
            this(number, participants, submittedAt, List.of());
        }
    }

    public record Submission(
        @NotNull UUID submissionId,
        @NotBlank @Size(max = 160) String enterpriseName,
        @NotNull @Size(min = 1, max = 20) List<ActivityRegistrationService.@Valid Person> participants,
        @AssertTrue boolean consent,
        @Min(0L) Integer selfIndex,
        JsonNode custom
    ) {
        public Submission(UUID submissionId, String enterpriseName, List<ActivityRegistrationService.Person> participants, boolean consent) {
            this(submissionId, enterpriseName, participants, consent, null, null);
        }

        public Submission(UUID submissionId, String enterpriseName, List<ActivityRegistrationService.Person> participants, boolean consent, Integer selfIndex) {
            this(submissionId, enterpriseName, participants, consent, selfIndex, null);
        }
    }
}
