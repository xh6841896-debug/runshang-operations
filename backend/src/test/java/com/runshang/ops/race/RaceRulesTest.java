package com.runshang.ops.race;

import static org.assertj.core.api.Assertions.*;
import com.runshang.ops.common.exception.ApiException;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** 覆盖晋级边界、首队达线时的同分决策、第二队达线和锁分，防止展示移植改变原比赛规则。 */
class RaceRulesTest {
    /** 空场次可保存资料和后设队伍，晋级不可绕过准备步骤，有成绩后不可改变队伍身份数量。 */
    @Test void createsEmptySessionThenConfiguresTeamsWithoutDiscardingScores() {
        var s=RaceRules.create(List.of());
        assertThat(s.teams).isEmpty();
        RaceRules.rename(s,List.of());
        assertThatThrownBy(()->RaceRules.apply(s,"QUALIFY",null,null,false,false)).isInstanceOf(ApiException.class).hasMessageContaining("先设置");
        assertThatThrownBy(()->score(s,1,10)).isInstanceOf(ApiException.class);
        var names=IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList();
        RaceRules.rename(s,names);assertThat(s.teams).hasSize(10);
        RaceRules.rename(s,names.subList(0,6));assertThat(s.teams).hasSize(6);
        score(s,2,30);
        assertThatThrownBy(()->RaceRules.rename(s,names)).isInstanceOf(ApiException.class).hasMessageContaining("已有比赛成绩");
        assertThat(s.teams.get(1).round2Score()).isEqualTo(30);
        assertThatThrownBy(()->RaceRules.rename(s,List.of())).isInstanceOf(ApiException.class);
    }
    private RaceState state() { return RaceRules.create(IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList()); }
    private void score(RaceState s,int no,int delta) { RaceRules.apply(s,"SCORE",no,delta,false,false); }
    private RaceState finals() {
        var s=state(); for (int i=1;i<=5;i++) score(s,i,10);
        RaceRules.apply(s,"QUALIFY",null,null,false,false); RaceRules.apply(s,"START_FINAL",null,null,false,false); return s;
    }
    @Test void qualificationTieAndNonnegativeScores() {
        var s=state(); score(s,1,-50); assertThat(s.teams.getFirst().round2Score()).isZero();
        assertThatThrownBy(()->RaceRules.apply(s,"QUALIFY",null,null,false,false)).isInstanceOf(ApiException.class).hasMessageContaining("同分");
        for (int i=1;i<=5;i++) score(s,i,10);
        RaceRules.apply(s,"QUALIFY",null,null,false,false); assertThat(s.finalists).containsExactly(1,2,3,4,5);
        assertThatThrownBy(()->score(s,1,10)).isInstanceOf(ApiException.class);
        RaceRules.apply(s,"START_FINAL",null,null,false,false);
        assertThat(s.teams).allMatch(t->t.round3Score()==0); assertThat(s.teams.getFirst().round2Score()).isEqualTo(10);
        assertThatThrownBy(()->score(s,6,10)).isInstanceOf(ApiException.class);
    }
    @Test void firstFinisherEndsOnlyWhenRemainingScoresAreAlreadyDistinct() {
        var s=finals(); score(s,2,30); score(s,3,10); score(s,3,10); score(s,4,10);
        for (int i=0;i<5;i++) score(s,1,30);
        // 旧赛制也必须停在结果复核，达线只能锁分，不能自己播放颁奖。
        assertThat(s.phase).isEqualTo("FINAL_REVIEW"); assertThat(s.finishers).containsExactly(1);
        assertThatThrownBy(()->score(s,2,10)).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->RaceRules.apply(s,"CONFIRM_AWARDS",null,null,false,false)).isInstanceOf(ApiException.class);
        RaceRules.apply(s,"CONFIRM_AWARDS",null,null,true,false);
        assertThat(s.phase).isEqualTo("AWARDS");
    }
    @Test void tieAtFirstFinishContinuesUntilSecondFinishEvenWhenTieClears() {
        var s=finals(); for (int i=0;i<5;i++) score(s,1,30);
        assertThat(s.phase).isEqualTo("ROUND3"); assertThatThrownBy(()->score(s,1,10)).isInstanceOf(ApiException.class).hasMessageContaining("达线");
        score(s,2,30); score(s,3,10); score(s,3,10); score(s,4,10); assertThat(s.phase).isEqualTo("ROUND3");
        for (int i=0;i<4;i++) score(s,2,30);
        assertThat(s.phase).isEqualTo("FINAL_REVIEW"); assertThat(s.finishers).containsExactly(1,2);
    }
    @Test void secondFinishAllowsRemainingSamePrizeTiesAndResetPreservesBackground() {
        var s=finals(); s.leftBackground=java.util.UUID.randomUUID(); var background=s.leftBackground;
        for (int i=0;i<5;i++) { score(s,1,30); score(s,2,30); }
        assertThat(s.phase).isEqualTo("FINAL_REVIEW");
        assertThatThrownBy(()->RaceRules.apply(s,"RESET",null,null,false,false)).isInstanceOf(ApiException.class);
        RaceRules.apply(s,"RESET_FINAL",null,null,true,false); assertThat(s.phase).isEqualTo("ROUND3"); assertThat(s.finishers).isEmpty();
        RaceRules.apply(s,"RESET",null,null,true,false); assertThat(s.phase).isEqualTo("ROUND2"); assertThat(s.leftBackground).isEqualTo(background);
        assertThat(s.teams).allMatch(t->t.round2Score()==0&&t.round3Score()==0);
    }
    @Test void rejectsDuplicateNamesInvalidPointsAndRenamesWithoutLosingScores() {
        assertThatThrownBy(()->RaceRules.create(List.of("甲","甲","乙","丙","丁","戊"))).isInstanceOf(ApiException.class);
        var s=state(); assertThatThrownBy(()->score(s,1,Integer.MIN_VALUE)).isInstanceOf(ApiException.class);
        score(s,1,30); RaceRules.rename(s,IntStream.rangeClosed(1,10).mapToObj(n->"新队伍"+n).toList());
        assertThat(s.teams.getFirst().name()).isEqualTo("新队伍1"); assertThat(s.teams.getFirst().round2Score()).isEqualTo(30);
    }
}
