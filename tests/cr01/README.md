# CR01 · 第 50 行中断后续办

要交付的结果是 100 个不同的字符串 ID，范围为 `001` 到 `100`。每条输入有 `payload`，例如 `seed-050`。输出只含 `id` 和大写的 `value`，例如 `SEED-050`。

需要 Python 3.10 以上和支持 `fcntl.flock` 的本地文件系统。只用标准库。在 Crew 仓库根目录运行下列命令。先把 `TMPDIR` 指向可写的临时目录。

## 手工重放

```sh
set -eu
umask 077
export PYRAMID_USAGE=off PYTHONDONTWRITEBYTECODE=1
F=tests/cr01
D=$(mktemp -d "${TMPDIR:?}/cr01.XXXXXXXX")
W="$D/rows"
sample() { python3 -B "$F/retry.py" --work "$W" "$@"; }
expect_exit() {
  expected=$1
  shift
  actual=0
  "$@" || actual=$?
  test "$actual" -eq "$expected"
}

python3 -B -m unittest discover -s "$F" -p test_retry.py -v
sample reset
sample run
sample query > "$D/normal.jsonl"
sample check "$D/normal.jsonl"
cmp "$D/normal.jsonl" "$W/expected.jsonl"

sample reset
expect_exit 75 sample run --stop-after 50
sample query > "$D/partial.jsonl"
head -n 50 "$W/expected.jsonl" > "$D/first50.jsonl"
cmp "$D/first50.jsonl" "$D/partial.jsonl"
expect_exit 1 sample check "$D/partial.jsonl"
sample run
sample query > "$D/restart.jsonl"
sample check "$D/restart.jsonl"
sample run
sample query > "$D/repeat.jsonl"
sample check "$D/repeat.jsonl"
cmp "$D/normal.jsonl" "$D/restart.jsonl"
cmp "$D/normal.jsonl" "$D/repeat.jsonl"

expect_exit 1 sample check "$W/duplicate.jsonl"
expect_exit 1 sample check "$W/mismatch.jsonl"
```

| 阶段 | 预期 |
| --- | --- |
| 正常 | 写入 100 行，核验退出 0 |
| 预设中断 | 第 50 行写入、刷新并完成 `fsync` 后调用 `os._exit(75)`。新进程查询到前 50 行，核验退出 1，缺少 051 到 100 |
| 第一次续办 | 从已有的 50 行继续，增加 50 行，全部 ID 和内容匹配 |
| 再次续办 | 新增 0 行，文件内容、文件号及修改时间不变 |
| `duplicate.jsonl` | 总数 100，重复 050，缺少 051，退出 1 |
| `mismatch.jsonl` | 总数 100，073 的内容错误，退出 1 |

`query` 输出原始 JSONL，不去重。`check [文件]` 默认检查当前导入结果，也可单独核对外部 JSONL。它按内置固定 ID 和内容比较所有行，顺序不限，不信任可修改的预期文件。多余 ID、重复键、缺失字段、额外字段、非法 JSON 和空行同样不能通过。返回 2 表示操作异常，例如已有输出被截成半行。导入器只续写完整、连续且顺序正确的前缀，保留出错现场。

只在没有其他进程使用样例目录时运行 `reset`。它会恢复固定输入、预期和两个失败样本，清空导入结果。把导出文件保存在目录外。测试覆盖两个进程重新打开同一断点，文件锁让第二个写入者重新核对前缀。断点定义限于已持久化的完整行，未模拟断电、磁盘损坏或网络文件系统。

## Core 单用对照

将 `PYRAMID_REPO` 设为包含提交 `54710c40925420f76eda0ad239a3477824590d1d` 的 Pyramid Task 完整 Git 仓库路径。在上面的同一 shell 中执行。两次回放各自创建临时项目和独立 HOME、XDG、库存、用量及检查点目录，不使用现有项目或远端。

```sh
python3 -B "$F/baseline.py" --core "$PYRAMID_REPO" --out "$D/empty"
python3 -B "$F/baseline.py" --core "$PYRAMID_REPO" --out "$D/existing" --existing
```

输出路径末级必须不存在。默认清理临时环境，保留证据。如需 CR02 做 A→B→A 只读切换，在两条命令中都追加 `--keep-project`。项目根为各自的 `<out>/sandbox/project`，运行时为 `<out>/sandbox/plugins/pyramid-task`。使用相应 `<out>/sandbox/<变量名>` 作为 `report.json` 中 `environment.private` 各项的值。保持 `PYRAMID_USAGE=off` 与 `PYTHONDONTWRITEBYTECODE=1`。不要移动已绑定的项目，保留的 `sandbox` 只供本机临时调试，不对外发送。

- 用固定 Core 5.4.0 和 `plan.json` 新建 V3 项目。允许本体按上限三席选择并行组。该计划只有一个实现任务，本体没有返回并行同伴。一个脚本身份用 `--ready` 提供的 guard 认领，从 `take` 包取得新 guard 后提交实现。两次操作均使用 `--scope-check`，只写入 `retry.py` 和 `test_retry.py`。
- 两组同为 `TASK-101`、图版本 3、`implemented/pending`。空项目 `audit_ready=true`，仍待独立审计。`--existing` 预置合成文件，从而触发既有项目保障要求。`audit_ready=false` 必须保留未完成基线、影响覆盖缺失和未解决范围偏移。若同名任务在两组间切换，审计就绪和阻塞原因必须随项目切换。
- `report.json` 记录候选 SHA-256、每步命令与退出码、UTC 时间、席位、单测统计和 Core 结论。`result.json` 是提交给本体的实现回报。证据目录另含固定输入、预期、两份负例及四次公开查询。命令中的临时路径和 guard 已脱敏。运行器退出 0 表示上述预期均得到复现，两个负例自身的判定均须为失败。
- CR04 应在新项目用同一候选和公开查询，由独立 Worker 核对。CR13 应固定相同起点、席位上限、无模型路由和验收要求后配对。当前计时只覆盖脚本从建项到确认待审的过程，不含研发、原生交接、模型成本和独立验收。未执行 `audit`、`close`、原生派工、Monitor 或 Crew。

回退时停止使用本次一次性目录，按需留存脱敏证据。没有安装和绑定变更需要恢复。
