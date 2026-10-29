package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;

/** 仅执行 2026 新赛制的后两轮；人工判分，加赛单独留分，不能用队号打破晋级或奖项同分。 */
public final class Competition2026Rules {
    private Competition2026Rules() {}

    public static void apply(RaceState s,String action,Integer no,Integer delta,boolean confirmed,boolean reducedMotion) {
        switch (action) {
            case "SCORE" -> score(s,no,delta);
            case "START_TIEBREAK" -> {
                require(s.phase.equals("ROUND2") && confirmed,"请确认结束第二轮常规计分并进入晋级加赛");
                var tied=boundary(s,false,5);
                require(!tied.isEmpty(),"晋级分界没有同分，无需加赛");
                startTiebreak(s,"ROUND2_TIEBREAK",tied);
            }
            case "QUALIFY" -> {
                require(Set.of("ROUND2","ROUND2_TIEBREAK").contains(s.phase) && confirmed,"请确认晋级前五名");
                require(s.teams.size()==10,"请先设置首轮晋级的 10 支队伍");
                require(boundary(s,false,5).isEmpty(),"晋级分界同分，请完成全部相关队伍的加赛后再确认");
                s.finalists=new ArrayList<>(rank(s,false).subList(0,5).stream().map(RaceState.Team::no).toList());
                s.phase="QUALIFIED"; clearTiebreak(s);
            }
            case "START_FINAL" -> {
                require(s.phase.equals("QUALIFIED") && confirmed,"请确认进入巅峰问鼎，五队本轮从 0 分开始");
                resetFinal(s);
            }
            case "START_BUZZER" -> {
                require(s.phase.equals("ROUND3") && s.finalSection.equals("REQUIRED"),"当前不在必答环节");
                require(s.requiredAnswered.containsAll(s.finalists),"五支队伍须按顺序完成必答后再进入抢答");
                s.finalSection="BUZZER";
            }
            case "NEXT_QUESTION" -> {
                require(s.phase.equals("ROUND3") && s.finalSection.equals("BUZZER"),"只有常规抢答可以完成题目");
                require(s.finalQuestions<25,"25 道抢答已完成");
                s.finalQuestions++;
                if (s.finalQuestions==25) finishRegular(s);
            }
            case "CONFIRM_AWARDS" -> {
                require(Set.of("FINAL_REVIEW","ROUND3_TIEBREAK").contains(s.phase) && confirmed,"请确认本轮最终奖项");
                require(finalTies(s).isEmpty(),"登顶或一、二等奖分界仍同分，请继续加赛");
                if (s.finishers.isEmpty()) s.finishers.add(rank(s,true).getFirst().no());
                s.phase="AWARDS";
            }
            case "RESET_FINAL" -> {
                require(confirmed && Set.of("ROUND3","ROUND3_TIEBREAK","FINAL_REVIEW","AWARDS").contains(s.phase),"请确认清空第三轮成绩");
                resetFinal(s);
            }
            case "RESET" -> {
                require(confirmed,"请确认清空两轮成绩");
                resetFinal(s);
                s.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),0,0));
                s.finalists.clear(); s.phase="ROUND2";
            }
            case "MOTION" -> s.reducedMotion=reducedMotion;
            default -> require(false,"未知比赛操作");
        }
    }

    private static void score(RaceState s,Integer no,Integer delta) {
        require(Set.of("ROUND2","ROUND2_TIEBREAK","ROUND3","ROUND3_TIEBREAK").contains(s.phase),"当前环节已锁定计分");
        require(s.teams.size()==10 && no!=null && s.teams.stream().anyMatch(t->t.no()==no),"请选择本环节参赛队伍");
        require(delta!=null,"请选择本题判分");
        if (s.phase.endsWith("_TIEBREAK")) {
            require(s.tiebreakTeams.contains(no) && (delta==10 || delta==-10),"仅同分队伍可以参加 10 分加赛");
            s.tiebreakScores.put(no,clamp(s.tiebreakScores.getOrDefault(no,0),delta));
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

    private static void finishRegular(RaceState s) {
        var tied=finalTies(s);
        if (tied.isEmpty()) s.phase="FINAL_REVIEW";
        else startTiebreak(s,"ROUND3_TIEBREAK",tied);
    }
    private static void startTiebreak(RaceState s,String phase,List<Integer> teams) {
        s.phase=phase; s.tiebreakTeams=new ArrayList<>(teams); s.tiebreakScores.clear();
        teams.forEach(no->s.tiebreakScores.put(no,0));
    }
    private static void clearTiebreak(RaceState s) { s.tiebreakTeams.clear(); s.tiebreakScores.clear(); }
    private static void resetFinal(RaceState s) {
        s.teams.replaceAll(t->new RaceState.Team(t.no(),t.name(),t.round2Score(),0));
        s.phase="ROUND3"; s.finalSection="REQUIRED"; s.finalQuestions=0; s.requiredAnswered.clear(); s.finishers.clear(); clearTiebreak(s);
    }
    private static void require(boolean allowed,String message) {
        if (!allowed) throw new ApiException("RACE_2026_RULE",message,HttpStatus.CONFLICT);
    }
}
