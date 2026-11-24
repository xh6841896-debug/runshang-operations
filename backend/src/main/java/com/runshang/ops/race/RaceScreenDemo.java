package com.runshang.ops.race;

import com.runshang.ops.common.exception.ApiException;
import java.util.Comparator;
import java.util.List;
import java.util.stream.IntStream;
import org.springframework.http.HttpStatus;

/** 三套投屏画面共用彩排快照。规则只操作示例队伍，无法写入正式计分、晋级或颁奖结果。 */
record RaceScreenDemo(String phase, List<RaceState.Team> teams, List<Integer> finalists, RaceState.AwardResult awards) {
    static RaceScreenDemo initial() {
        var teams=IntStream.rangeClosed(1,10).mapToObj(no->
                new RaceState.Team(no,"演示队伍 %02d".formatted(no),190-no*10,0)).toList();
        return new RaceScreenDemo("ROUND2",teams,List.of(),null);
    }

    RaceScreenDemo apply(String action,Integer teamNo,Integer delta) {
        if ("RESET".equals(action)) return initial();
        if ("SCORE".equals(action)) return score(teamNo,delta);
        if ("ROUND2".equals(action)) return new RaceScreenDemo(action,teams,List.of(),null);

        // 相同示例成绩下，所有版本按同一名次和队号顺序产生五强与颁奖名单。
        var ranked=teams.stream().sorted(Comparator.comparingInt(RaceState.Team::round2Score).reversed()
                .thenComparingInt(RaceState.Team::no)).map(RaceState.Team::no).toList();
        var top=ranked.subList(0,5);
        RaceState.AwardResult result=null;
        if ("AWARDS".equals(action)) {
            var order=teams.stream().filter(team->top.contains(team.no()))
                    .sorted(Comparator.comparingInt(RaceState.Team::round3Score).reversed()
                            .thenComparingInt(team->top.indexOf(team.no())))
                    .map(RaceState.Team::no).toList();
            result=new RaceState.AwardResult(order.subList(0,2),order.subList(2,5),ranked.subList(5,10));
        }
        return new RaceScreenDemo(action,teams,top,result);
    }

    private RaceScreenDemo score(Integer teamNo,Integer delta) {
        boolean last="ROUND3".equals(phase);
        if (teamNo==null || delta==null || (!(last || "ROUND2".equals(phase))) ||
                last&&!finalists.contains(teamNo)) {
            throw new ApiException("RACE_DEMO_SCORE","请在第二或第三环节选择参赛队伍演示加减分",HttpStatus.CONFLICT);
        }
        var next=teams.stream().map(team->{
            if (team.no()!=teamNo) return team;
            int points=Math.max(0,Math.min(last?100:240,(last?team.round3Score():team.round2Score())+delta));
            return new RaceState.Team(teamNo,team.name(),last?team.round2Score():points,last?points:team.round3Score());
        }).toList();
        return new RaceScreenDemo(phase,next,finalists,awards);
    }
}
