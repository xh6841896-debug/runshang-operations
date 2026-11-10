package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 按快照版本分派规则；历史场次保留 150 分赛制，新场次执行 2026 后两轮，客户端不自行裁定比赛。 */
public final class RaceRules {
    private RaceRules() {}
    public static List<String> names(List<String> names) {
        if (names==null || names.size()<6 || names.size()>20) fail("RACE_TEAMS","请设置 6 至 20 支队伍");
        var clean=names.stream().map(n->n==null?"":n.trim()).toList();
        if (clean.stream().anyMatch(n->n.isBlank() || n.length()>32) || new HashSet<>(clean).size()!=clean.size())
            fail("RACE_TEAM_NAMES","队名须为 1 至 32 个字符，且不能重复");
        return clean;
    }
    public static RaceState create(List<String> names) {
        // 场次可先创建为空，再到控制台配置队伍；空场次禁止计分和晋级。
        var state=new RaceState(); var clean=names!=null && names.isEmpty() ? List.<String>of() : names(names);
        for (int i=0;i<clean.size();i++) state.teams.add(new RaceState.Team(i+1,clean.get(i),0,0));
        return state;
    }
    public static RaceState create(List<String> names,int rulesVersion) {
        if (rulesVersion!=1 && rulesVersion!=2) fail("RACE_RULES_VERSION","未知赛事规则版本");
        var state=create(names); state.rulesVersion=rulesVersion;
        if (rulesVersion==2 && !state.teams.isEmpty() && state.teams.size()!=10) fail("RACE_TEAMS","新赛制请设置首轮晋级的 10 支队伍");
        return state;
    }
    public static void rename(RaceState state,List<String> names) {
        if (names!=null && names.isEmpty() && state.teams.isEmpty()) return;
        var clean=names(names);
        if (state.rulesVersion==2 && clean.size()!=10) fail("RACE_TEAMS","新赛制请设置首轮晋级的 10 支队伍");
        // 尚未计分时允许调整队伍数量；有成绩后只改队名，避免换队导致成绩错配。
        if (clean.size()!=state.teams.size()) {
            if (!state.phase.equals("ROUND2") || state.teams.stream().anyMatch(t->t.round2Score()!=0 || t.round3Score()!=0))
                fail("RACE_TEAM_COUNT","已有比赛成绩，只能修改队名；调整队伍数量请先重置整场");
            state.teams=create(clean).teams;
            return;
        }
        state.teams.replaceAll(t->new RaceState.Team(t.no(),clean.get(t.no()-1),t.round2Score(),t.round3Score()));
    }
    public static void apply(RaceState state,String action,Integer teamNo,Integer delta,boolean confirmed,boolean reducedMotion) {
        apply(state,action,teamNo,delta,confirmed,reducedMotion,null);
    }
    /** 新题单使用题号校验判分，旧指令仍走原场次规则。 */
    public static void apply(RaceState state,String action,Integer teamNo,Integer delta,boolean confirmed,boolean reducedMotion,Integer questionNo) {
        if (state.rulesVersion==2) { Competition2026Rules.apply(state,action,teamNo,delta,confirmed,reducedMotion,questionNo); return; }
        switch(action) {
            case "SCORE" -> score(state,teamNo,delta);
            case "QUALIFY" -> {
                phase(state,"ROUND2");
                if (state.teams.size()<6) fail("RACE_TEAMS","请先设置 6 至 20 支队伍再开始比赛");
                var order=state.teams.stream().sorted(Comparator.comparingInt(RaceState.Team::round2Score).reversed().thenComparingInt(RaceState.Team::no)).toList();
                if (order.get(4).round2Score()==order.get(5).round2Score()) fail("RACE_QUALIFICATION_TIE","第五、第六名同分，请处理同分后再确认晋级");
                state.finalists=new ArrayList<>(order.subList(0,5).stream().map(RaceState.Team::no).toList()); state.phase="QUALIFIED";
            }
            case "START_FINAL" -> { phase(state,"QUALIFIED"); state.phase="ROUND3"; }
            case "CONFIRM_AWARDS" -> {
                phase(state,"FINAL_REVIEW");
                if (!confirmed) fail("RACE_AWARDS_CONFIRM","请确认发布最终奖项");
                state.awards=previewAwards(state); state.phase="AWARDS";
            }
            case "RESET_FINAL" -> {
                if (!confirmed || !Set.of("ROUND3","FINAL_REVIEW","AWARDS").contains(state.phase)) fail("RACE_RESET_CONFIRM","请确认清空第三环节成绩");
                state.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),t.round2Score(),0)); state.finishers.clear(); state.awards=null; state.phase="ROUND3";
            }
            case "RESET" -> {
                if (!confirmed) fail("RACE_RESET_CONFIRM","请确认清空两轮成绩并返回第二环节");
                state.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),0,0)); state.finalists.clear(); state.finishers.clear(); state.awards=null; state.phase="ROUND2";
            }
            case "MOTION" -> state.reducedMotion=reducedMotion;
            default -> fail("RACE_ACTION","未知比赛操作");
        }
    }
    private static void score(RaceState state,Integer no,Integer delta) {
        if (!Set.of("ROUND2","ROUND3").contains(state.phase)) fail("RACE_SCORE_LOCKED","当前环节已锁定计分");
        boolean finalRound=state.phase.equals("ROUND3");
        if (no==null || state.teams.stream().noneMatch(t->t.no()==no) || finalRound&&!state.finalists.contains(no)) fail("RACE_TEAM","请选择本环节参赛队伍");
        if (delta==null || !(finalRound?Set.of(10L,30L):Set.of(10L,20L,30L,50L)).contains(Math.abs((long)delta))) fail("RACE_POINTS","请选择本环节允许的分值");
        if (state.finishers.contains(no)) fail("RACE_FINISHER_LOCKED","已达线队伍不能继续计分");
        var team=state.teams.stream().filter(t->t.no()==no).findFirst().orElseThrow();
        int score=Math.max(0,(finalRound?team.round3Score():team.round2Score())+delta);
        if (score>10000) fail("RACE_SCORE_LIMIT","分数超过允许范围，请核对计分");
        state.teams.set(no-1,new RaceState.Team(no,team.name(),finalRound?team.round2Score():score,finalRound?score:team.round3Score()));
        // 首队达线时才检查其余四队；当时存在同分，即使稍后解开同分也须等第二队达线。
        if (finalRound && score>=150) {
            state.finishers.add(no);
            var remaining=state.teams.stream().filter(t->state.finalists.contains(t.no())&&!state.finishers.contains(t.no())).toList();
            boolean distinct=remaining.stream().map(RaceState.Team::round3Score).distinct().count()==remaining.size();
            if (state.finishers.size()>=2 || distinct) state.phase="FINAL_REVIEW";
        }
    }
    /** 导播预览与确认发布共用规则，旧场次保留达线先后和原有的两档奖项。 */
    static RaceState.AwardResult previewAwards(RaceState state) {
        if (state.rulesVersion==2) return Competition2026Rules.previewAwards(state);
        if (!state.phase.equals("FINAL_REVIEW")) return null;
        var order=new ArrayList<>(state.finishers);
        state.teams.stream().filter(t->state.finalists.contains(t.no())&&!state.finishers.contains(t.no()))
            .sorted(Comparator.comparingInt(RaceState.Team::round3Score).reversed().thenComparingInt(RaceState.Team::no))
            .map(RaceState.Team::no).forEach(order::add);
        return new RaceState.AwardResult(order.subList(0,2),order.subList(2,5),List.of());
    }
    private static void phase(RaceState state,String phase) { if (!state.phase.equals(phase)) fail("RACE_PHASE","比赛环节已变化，请刷新核对"); }
    private static void fail(String code,String message) { throw new ApiException(code,message,HttpStatus.CONFLICT); }
}
