package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 仅执行 2026 新赛制的后两轮；人工判分，加赛单独留分，不能用队号打破晋级或奖项同分。 */
public final class Competition2026Rules {
    private static final int ROUND2_SINGLE_QUESTIONS=20;
    private Competition2026Rules() {}

    public static void apply(RaceState s,String action,Integer no,Integer delta,boolean confirmed,boolean reducedMotion,Integer questionNo) {
        switch (action) {
            case "SCORE" -> {
                require(s.scenarioQuestionTypes==null,"请按当前题号提交判分");
                score(s,no,delta);
            }
            case "JUDGE_QUESTION" -> judge(s,no,delta,questionNo);
            case "UNDO_JUDGMENT" -> undo(s,confirmed);
            case "START_TIEBREAK" -> {
                if (s.phase.equals("FINAL_REVIEW")) {
                    var tied=finalTies(s);
                    require(confirmed && !tied.isEmpty(),"仅在决赛仍有分界同分时可确认开始加时");
                    startTiebreak(s,"ROUND3_TIEBREAK",tied);
                    return;
                }
                require(s.phase.equals("ROUND2") && confirmed,"请确认结束第二轮常规计分并进入晋级加赛");
                requireRound2Complete(s);
                var tied=boundary(s,false,5);
                require(!tied.isEmpty(),"晋级分界没有同分，无需加赛");
                startTiebreak(s,"ROUND2_TIEBREAK",tied);
            }
            case "QUALIFY" -> {
                require(Set.of("ROUND2","ROUND2_TIEBREAK").contains(s.phase) && confirmed,"请确认晋级前五名");
                require(s.teams.size()==10,"请先设置首轮晋级的 10 支队伍");
                requireRound2Complete(s);
                require(boundary(s,false,5).isEmpty(),"晋级分界同分，请完成全部相关队伍的加赛后再确认");
                s.finalists=new ArrayList<>(rank(s,false).subList(0,5).stream().map(RaceState.Team::no).toList());
                s.phase="QUALIFIED"; clearTiebreak(s); s.lastJudgment=null;
            }
            case "START_FINAL" -> {
                require(s.phase.equals("QUALIFIED") && confirmed,"请确认进入巅峰问鼎，五队本轮从 0 分开始");
                resetFinal(s);
            }
            case "START_BUZZER" -> {
                require(s.phase.equals("ROUND3") && s.finalSection.equals("REQUIRED"),"当前不在必答环节");
                require(s.requiredAnswered.containsAll(s.finalists),"五支队伍须按顺序完成必答后再进入抢答");
                s.finalSection="BUZZER"; s.lastJudgment=null;
            }
            case "NEXT_QUESTION" -> {
                require(s.scenarioQuestionTypes==null,"请提交本题判分或跳过，系统会同时推进题号");
                require(s.phase.equals("ROUND3") && s.finalSection.equals("BUZZER"),"只有常规抢答可以完成题目");
                require(s.finalQuestions<25,"25 道抢答已完成");
                s.finalQuestions++;
                if (s.finalQuestions==25) finishRegular(s);
            }
            case "CONFIRM_AWARDS" -> {
                require(Set.of("FINAL_REVIEW","ROUND3_TIEBREAK").contains(s.phase) && confirmed,"请确认本轮最终奖项");
                var awards=previewAwards(s);
                require(awards!=null,"登顶或一、二等奖分界仍同分，请完成加时");
                if (s.finishers.isEmpty()) s.finishers.add(awards.firstPrize().getFirst());
                s.awards=awards;
                s.phase="AWARDS"; s.lastJudgment=null;
            }
            case "RESET_FINAL" -> {
                require(confirmed && Set.of("ROUND3","ROUND3_TIEBREAK","FINAL_REVIEW","AWARDS").contains(s.phase),"请确认清空第三轮成绩");
                resetFinal(s);
            }
            case "RESET" -> {
                require(confirmed,"请确认清空两轮成绩");
                resetFinal(s);
                s.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),0,0));
                s.finalists.clear(); s.phase="ROUND2"; s.round2Questions=0;
            }
            case "MOTION" -> s.reducedMotion=reducedMotion;
            default -> require(false,"未知比赛操作");
        }
    }

    /** 题单只能在赛前设置，避免更改已录入判分对应的题型或题数。 */
    public static void configureQuestions(RaceState s,List<String> types) {
        if (types==null || Objects.equals(types,s.scenarioQuestionTypes)) return;
        require(s.rulesVersion==2 && s.phase.equals("ROUND2") && s.round2Questions==0
                && s.teams.stream().allMatch(team->team.round2Score()==0),"题单只能在第二轮开始前设置");
        require(!types.isEmpty() && types.size()<=40 && types.stream().allMatch(type->"SINGLE".equals(type)||"MULTIPLE".equals(type)),"请设置每道情景小题的题型");
        s.scenarioQuestionTypes=List.copyOf(types);
    }

    private static int round2Limit(RaceState s) { return ROUND2_SINGLE_QUESTIONS+s.scenarioQuestionTypes.size(); }

    private static void requireRound2Complete(RaceState s) {
        require(s.scenarioQuestionTypes==null || s.round2Questions==round2Limit(s),"请先完成第二轮题单");
    }

    /** 先校验题号和合法判分，再在同一快照中保存分数、题次和阶段。 */
    private static void judge(RaceState s,Integer no,Integer delta,Integer questionNo) {
        var phase=s.phase;
        require((s.scenarioQuestionTypes!=null || phase.equals("ROUND3_TIEBREAK")) && s.teams.size()==10,"请先设置十支队伍和本场题单");
        boolean round2=phase.equals("ROUND2"), tiebreak=phase.endsWith("_TIEBREAK");
        boolean required=phase.equals("ROUND3") && s.finalSection.equals("REQUIRED");
        require(round2 || tiebreak || phase.equals("ROUND3"),"当前阶段已锁定判分");
        int done=round2?s.round2Questions:tiebreak?s.tiebreakQuestions:required?s.requiredAnswered.size():s.finalQuestions;
        require(Objects.equals(questionNo,done+1),"题号已变化，请核对当前题再提交");
        require(!round2 || done<round2Limit(s),"第二轮题单已完成");
        require(delta!=null,"请填写本题判分结果");
        if (no==null) {
            require(!required && delta==0,"必答题须由当值队伍完成，跳过题目不计分");
            if (phase.equals("ROUND3_TIEBREAK")) require(!finalTies(s).isEmpty(),"决赛加时已经结束，请复核奖项");
        }
        if (round2 && no!=null) {
            boolean multiple=done>=ROUND2_SINGLE_QUESTIONS && s.scenarioQuestionTypes.get(done-ROUND2_SINGLE_QUESTIONS).equals("MULTIPLE");
            require(delta==10 || delta==(multiple?0:-10),"判分与当前题型不符");
        }
        var team=s.teams.stream().filter(t->Objects.equals(t.no(),no)).findFirst().orElse(null);
        var before=new RaceState.JudgmentCheckpoint(phase,team,s.round2Questions,s.finalQuestions,s.tiebreakQuestions,
                List.copyOf(s.requiredAnswered),List.copyOf(s.finishers),List.copyOf(s.tiebreakTeams),Map.copyOf(s.tiebreakScores));
        if (no!=null) score(s,no,delta);
        if (round2) s.round2Questions++;
        else if (tiebreak) s.tiebreakQuestions++;
        // 达线判分已在 score 中登记最后一题；只有仍在常规赛时由这里推进。
        else if (!required && s.phase.equals("ROUND3") && ++s.finalQuestions==25) finishRegular(s);
        s.lastJudgment=before;
    }

    private static void undo(RaceState s,boolean confirmed) {
        var before=s.lastJudgment;
        require(confirmed && before!=null && !s.phase.equals("AWARDS"),"只有未发布结果的最近一题可以撤销");
        if (before.team()!=null) {
            var team=before.team();
            var current=s.teams.get(team.no()-1);
            s.teams.set(team.no()-1,new RaceState.Team(team.no(),current.name(),team.round2Score(),team.round3Score()));
        }
        s.phase=before.phase();
        s.round2Questions=before.round2Questions(); s.finalQuestions=before.finalQuestions(); s.tiebreakQuestions=before.tiebreakQuestions();
        s.requiredAnswered=new ArrayList<>(before.requiredAnswered());
        s.finishers=new ArrayList<>(before.finishers()); s.tiebreakTeams=new ArrayList<>(before.tiebreakTeams());
        s.tiebreakScores=new LinkedHashMap<>(before.tiebreakScores());
        s.lastJudgment=null;
    }

    private static void score(RaceState s,Integer no,Integer delta) {
        require(Set.of("ROUND2","ROUND2_TIEBREAK","ROUND3","ROUND3_TIEBREAK").contains(s.phase),"当前环节已锁定计分");
        require(s.teams.size()==10 && no!=null && s.teams.stream().anyMatch(t->t.no()==no),"请选择本环节参赛队伍");
        require(delta!=null,"请选择本题判分");
        if (s.phase.endsWith("_TIEBREAK")) {
            boolean finalTiebreak=s.phase.equals("ROUND3_TIEBREAK");
            if (finalTiebreak) require(!finalTies(s).isEmpty(),"决赛加时已经结束，请复核奖项");
            require(s.tiebreakTeams.contains(no) && (delta==10 || delta==-10),"仅同分队伍可以参加 10 分加赛");
            s.tiebreakScores.put(no,clamp(s.tiebreakScores.getOrDefault(no,0),delta));
            if (finalTiebreak && finalTies(s).isEmpty()) finishRegular(s);
            return;
        }
        var team=s.teams.get(no-1);
        if (s.phase.equals("ROUND2")) {
            require(delta==10 || delta==-10 || delta==0,"第二轮只允许 +10、−10 或情景题记 0 分");
            s.teams.set(no-1,new RaceState.Team(no,team.name(),clamp(team.round2Score(),delta),team.round3Score()));
            return;
        }
        require(s.finalists.contains(no),"该队未进入本轮决赛");
        if (s.finalSection.equals("REQUIRED")) {
            require(delta==10 || delta==-10 || delta==30 || delta==-30,"必答题只能选择 10 或 30 分");
            var next=s.finalists.stream().sorted().filter(n->!s.requiredAnswered.contains(n)).findFirst();
            require(next.isPresent() && Objects.equals(next.get(),no),"必答题须按队号依次进行，每队一题");
            s.requiredAnswered.add(no);
        } else {
            require(delta==20 || delta==-20,"常规多选抢答每题 20 分");
            require(s.finalQuestions<25,"25 道抢答已完成");
        }
        int points=clamp(team.round3Score(),delta);
        s.teams.set(no-1,new RaceState.Team(no,team.name(),team.round2Score(),points));
        if (points>=100) {
            if (s.finalSection.equals("BUZZER")) s.finalQuestions++;
            s.finishers.add(no); finishRegular(s);
        }
    }

    private static int clamp(int before,int delta) {
        int result=Math.max(0,before+delta);
        require(result<=10000,"分数超过允许范围，请核对计分");
        return result;
    }

    /** 常规成绩优先、同分再比较本轮加赛分；队号只稳定显示顺序，不作为业务胜负依据。 */
    private static List<RaceState.Team> rank(RaceState s,boolean finals) {
        return s.teams.stream().filter(t->!finals || s.finalists.contains(t.no()))
            .sorted(Comparator.<RaceState.Team>comparingInt(t->finals?t.round3Score():t.round2Score()).reversed()
                .thenComparing(Comparator.<RaceState.Team>comparingInt(t->s.tiebreakScores.getOrDefault(t.no(),0)).reversed())
                .thenComparingInt(RaceState.Team::no)).toList();
    }

    private static List<Integer> boundary(RaceState s,boolean finals,int seats) {
        var order=rank(s,finals);
        if (order.size()<=seats) return List.of();
        var before=order.get(seats-1); var after=order.get(seats);
        int score=finals?before.round3Score():before.round2Score();
        if (score!=(finals?after.round3Score():after.round2Score()) || !Objects.equals(s.tiebreakScores.getOrDefault(before.no(),0),s.tiebreakScores.getOrDefault(after.no(),0))) return List.of();
        int extra=s.tiebreakScores.getOrDefault(before.no(),0);
        return order.stream().filter(t->(finals?t.round3Score():t.round2Score())==score && s.tiebreakScores.getOrDefault(t.no(),0)==extra).map(RaceState.Team::no).toList();
    }

    private static List<Integer> finalTies(RaceState s) {
        var tied=new LinkedHashSet<>(boundary(s,true,2));
        // 题库耗尽时若最高分并列，也须先分出登顶者，不能让队号替裁判选冠军。
        if (s.finishers.isEmpty()) tied.addAll(boundary(s,true,1));
        return new ArrayList<>(tied);
    }

    /** 常规赛或加时结束都停在复核，有同分时等裁判开加时，分出名次后等裁判发布。 */
    private static void finishRegular(RaceState s) {
        s.phase="FINAL_REVIEW";
        s.tiebreakTeams=new ArrayList<>(finalTies(s));
    }
    /** 兼容更新前已在加时中决出名次的场次；复核名单与确认落库使用同一计算。 */
    static RaceState.AwardResult previewAwards(RaceState s) {
        if (!Set.of("FINAL_REVIEW","ROUND3_TIEBREAK").contains(s.phase) || !finalTies(s).isEmpty()) return null;
        var order=rank(s,true).stream().map(RaceState.Team::no).toList();
        var third=rank(s,false).stream().map(RaceState.Team::no).filter(no->!s.finalists.contains(no)).toList();
        return new RaceState.AwardResult(order.subList(0,2),order.subList(2,5),third);
    }
    private static void startTiebreak(RaceState s,String phase,List<Integer> teams) {
        s.phase=phase; s.tiebreakTeams=new ArrayList<>(teams); s.tiebreakScores.clear();
        s.tiebreakQuestions=0;
        // 决赛加时尚未判题时仍可撤销触发加时的常规判分，避免误判后只能重置整轮。
        if (phase.equals("ROUND2_TIEBREAK")) s.lastJudgment=null;
        teams.forEach(no->s.tiebreakScores.put(no,0));
    }
    private static void clearTiebreak(RaceState s) { s.tiebreakTeams.clear(); s.tiebreakScores.clear(); s.tiebreakQuestions=0; }
    private static void resetFinal(RaceState s) {
        s.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),t.round2Score(),0));
        s.phase="ROUND3"; s.finalSection="REQUIRED"; s.finalQuestions=0; s.requiredAnswered.clear(); s.finishers.clear(); clearTiebreak(s);
        s.awards=null; s.lastJudgment=null;
    }
    private static void require(boolean allowed,String message) {
        if (!allowed) throw new ApiException("RACE_2026_RULE",message,HttpStatus.CONFLICT);
    }
}
