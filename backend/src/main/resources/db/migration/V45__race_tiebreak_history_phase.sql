-- 新赛制明确记录晋级加赛、决赛加赛与结果复核阶段；只扩展字段，不修改历史指令及原迁移。
ALTER TABLE race_command ALTER COLUMN phase TYPE varchar(24);
