# Pyramid Crew サイドバー

**日本語** · [English](#english) · [简体中文](#简体中文)

サイドバーはプラグイン0.4.0以降にあります。できること、必要なもの、アクセス権は[README](../README.md#サイドバー)を見てください。`.crew.json` エディターの説明は[別のページ](collaboration.md)（英語）です。

## 最初のチームを始める

1. Orcaで、計画のあるGit作業ツリーを開きます。計画がなければ、エージェントのチャットでPyramid Taskに作成を頼みます。
2. 右サイドバーで **Pyramid Crew** を選びます。コマンドなら `orca plugin open kmerdan.pyramid-crew-view` です。
3. 着手できるタスクがあれば、チームの案を開きます。同時に動く人数を、進行役を含めて2〜4人から選びます。
4. 担当、注意点、進行役への指示の全文を読みます。エージェントと、必要ならモデルを選んで開始します。
5. 進行役のチャットが開きます。質問への返答や方針の変更は、そのチャットで行います。

Pyramid Taskは、Claude CodeまたはCodexのプラグインとして入っていれば自動で見つかります。別の場所にある場合は、OrcaのPyramid Crewの設定で指定します。Pythonの場所も同じ設定で変えられます。

## 状態の読み方

| 状態 | 意味 |
| --- | --- |
| 報告済み | 担当が終わったと伝えました。まだ誰も確かめていません。 |
| 実装済み・検証待ち | 計画上は実装が終わりました。検証には合格していません。 |
| 検証済み | Pyramid Taskの検証に合格しました。 |
| 前のタスクの完了待ち | 順番を待っているだけです。対応は要りません。 |
| 止まっている | 誰かが原因を取り除く必要があります。 |
| 進行役がチームの報告待ち | 正常です。報告や質問が届くと、Orcaが進行役を起こします。 |
| 報告なしで停止 | 担当が報告せずに手を止めました。ほかに誰も動いていなければ、チャットを読んで続け方を決めてください。 |
| 不明 | 確認できませんでした。終わったという意味でも、ゼロという意味でもありません。 |

表示は、開いている間だけ更新されます。Orcaから変化の通知が来たときと、約20秒ごとです。古い内容が残っているときは、その旨が表示されます。

## チームを開始できないとき

次の場合、プラグインは何も開始しません。

- チームがすでに動いているか、動いていないと確認できない。
- 担当がいるか、一時停止中のタスクがある。別のチャットが作業中かもしれません。そのチャットを確かめ、待つか、続けるか、手放すかを決めます。
- 着手できるタスクがない、または計画が完了している。
- 案を見ている間に計画が変わった。新しい案を確認します。
- 選んだエージェントを使えない。

**Orcaの返事が届かなかったとき**　チームが動いている可能性があります。自動では再試行しません。ワークスペースを開いて進行役のチャットを探してください。ないと確かめた場合だけ、開始の記録を消します。記録を消しても、動いているチームは止まりません。

**チームが止まったとき**　誰も作業しておらず、検証も残っている場合です。まず進行役のチャットを読んでください。理由か質問が書かれているはずです。このチームを続けないなら、サイドバーで終わりにできます。チャットは止まらないので、あとから元のチャットを続けると、同じ作業が二重に進むことがあります。引き受けたままのタスクがあれば、先に手放すまで新しいチームは始められません。ここから始めていないチームは、Orcaで進行役のチャットを閉じると終わります。Orcaの一覧からは、作業の途中で休止したエージェントも消えます。報告していないメンバーがいるときは、先にそのチャットを確かめるよう、開始の画面に表示します。

**あとの検証に失敗し、結合検証が止まったとき**　原因が片づくまで、Pyramidが結合検証を保留にします。チームではこの保留を解除できません。チャットでPyramid Taskに、問題のある部分をやり直せる状態に戻すよう頼んでください。サイドバーがその修正と検証を案内します。終わったら、結合検証をもう一度行うようチャットで頼みます。

## 情報が欠けているとき

- **計画が出ない:** Pyramid Taskの版、Pythonの版、設定した場所を確かめます。読めない計画は、ないものとして扱いません。
- **チームが出ない:** ここから開始したチームと、このワークスペースかその直下の子ワークスペースに担当がいるチームだけを表示します。
- **ほかのチームの件数だけが出る:** どのワークスペースのものか分からないチームです。別のワークスペースのチームは、件数にも含めません。
- **モデルが不明:** 計画に記録がありません。開始すると、進行役がどれを使うか質問します。

## 保存する情報

プラグインの保存領域には、表示言語と開始の記録だけを保存します。記録に含まれるのは、ワークスペースのID（場所を含みます）、計画とタスクのID、選んだエージェントとモデル、チャットのID、時刻、結果です。プロジェクトには書き込みません。開始後のチームは通常のエージェントなので、タスクに応じてファイルを変更します。

---

# English

[日本語](#pyramid-crew-サイドバー) · **English** · [简体中文](#简体中文)

The sidebar is part of plugin version 0.4.0 and later. For what it offers, what it needs and its access, see the [README](../README.en.md#sidebar). The `.crew.json` editor has [its own page](collaboration.md).

## Start your first team

1. In Orca, open a Git worktree that has a plan. If there is none, ask Pyramid Task for one in an agent chat.
2. Choose **Pyramid Crew** in the right sidebar, or run `orca plugin open kmerdan.pyramid-crew-view`.
3. When a task is ready, open the proposed team. Choose how many work at once, from two to four, coordinator included.
4. Read the seats, the notes and the full instructions for the coordinator. Choose an agent, and a model if you want, then start.
5. The coordinator’s chat opens. Answer its questions and change direction there.

Pyramid Task is found by itself when it is installed as a Claude Code or Codex plugin. If it is elsewhere, set its folder in Orca’s settings for Pyramid Crew. You can set the location of Python there too.

## Read the states

| State | Meaning |
| --- | --- |
| Reported | The member said that it is done. Nobody has checked it yet. |
| Built, waiting for its check | The plan records the work as built. It has not passed its check. |
| Verified | It passed its Pyramid Task check. |
| Waiting for earlier tasks | It only waits its turn. You need to do nothing. |
| Blocked | Somebody has to remove the cause. |
| Coordinator waiting for its team | This is normal. Orca wakes it for a report or a question. |
| Stopped without a report | The member ended its turn without reporting. If nobody else works either, read its chat and decide how to go on. |
| Unknown | It could not be read. This does not mean finished, and it does not mean zero. |

The sidebar updates only while it is open: when Orca signals a change, and about every 20 seconds. If it still shows older content, it says so.

## When a team cannot start

In these cases the plugin starts nothing.

- A team is already running, or that cannot be ruled out.
- A task is taken or paused. Another chat may be working on it now. Find that chat, then wait for it, or continue or release the task.
- No task is ready, or the plan is complete.
- The plan changed while you read the proposal. Review the new one.
- The chosen agent is not available.

**Orca’s answer never arrived** · A team may be running. The plugin does not try again by itself. Open the workspace and look for a coordinator chat. Clear the record of the start only when you are sure there is none. Clearing it does not stop a running team.

**The team has stopped** · Nobody is working, and checks are still open. Read the coordinator’s chat first. It should say why, or ask you something. If you do not want to go on with this team, you can end it in the sidebar. That does not stop its chats, so if an old chat goes on later, the same work could be done twice. While a task is still claimed, a new team cannot start until you release it. A team that was not started here ends when you close its coordinator’s chat in Orca. Orca also stops listing an agent that sleeps in the middle of a turn. So if one of its members never reported, the start screen asks you to look at its chats first.

**A joint check is stuck after a later check failed** · Pyramid holds it until the cause is settled, and a team cannot lift that hold. Ask Pyramid Task in a chat to reopen the part that is wrong. The sidebar then offers that repair and its check. Afterwards ask in the chat to check the joint result again.

## When something is missing

- **No plan:** Check the versions of Pyramid Task and Python, and the folders you set. A plan that cannot be read is never treated as absent.
- **No team:** Only teams started here, and teams with a member in this workspace or one directly below it, are shown.
- **Only a number of other teams:** Nothing tells which workspace they belong to. Teams of other workspaces are not in that number.
- **Unknown models:** The plan has no record of them. After the start, the coordinator asks which ones to use.

## What is stored

The plugin’s own storage holds the display language and a record of each start: the workspace ID (which includes its location), plan and task IDs, the chosen agent and model, the chat ID, the time and the result. Nothing is written to your project. Once started, the team consists of ordinary agents, and they change files as their tasks require.

---

# 简体中文

[日本語](#pyramid-crew-サイドバー) · [English](#english) · **简体中文**

侧边栏从插件 0.4.0 版开始提供。功能、使用条件和访问权限见 [README](../README.zh-CN.md#侧边栏)。`.crew.json` 编辑器有[单独的说明](collaboration.md)（英文）。界面语言为日文和英文。

## 启动第一个团队

1. 在 Orca 中打开一个有计划的 Git 工作树。如果还没有计划，请在 Agent 聊天里让 Pyramid Task 制定。
2. 在右侧边栏选择 **Pyramid Crew**，或运行 `orca plugin open kmerdan.pyramid-crew-view`。
3. 有任务可以开始时，打开团队方案。选择同时工作的人数，含协调者为 2 到 4 人。
4. 阅读分工、注意事项和发给协调者的完整指令。选择 Agent，需要时再选模型，然后启动。
5. 协调者的聊天会打开。答复问题或调整方向，都在这个聊天里进行。

如果 Pyramid Task 是作为 Claude Code 或 Codex 插件安装的，会自动找到。放在别处时，请在 Orca 的 Pyramid Crew 设置中指定目录。Python 的位置也在那里设置。

## 看懂状态

| 状态 | 含义 |
| --- | --- |
| 已报告 | 成员说自己做完了，还没有人核对。 |
| 已实现，等待检查 | 计划中记录为已实现，但还没有通过检查。 |
| 已验证 | 已通过 Pyramid Task 的检查。 |
| 等待前面的任务 | 只是在排队，你不需要处理。 |
| 受阻 | 需要有人排除原因。 |
| 协调者在等团队 | 这是正常状态。有报告或问题时，Orca 会唤醒它。 |
| 未报告就停下 | 成员没有报告就结束了这一轮。如果也没有其他人在工作，请阅读它的聊天，再决定怎么继续。 |
| 未知 | 没能读到。既不表示已完成，也不表示数量为 0。 |

侧边栏只在打开时更新：收到 Orca 的变化通知时更新，另外大约每 20 秒更新一次。如果显示的仍是旧内容，界面会注明。

## 无法启动团队时

遇到以下情况，插件不会启动任何东西。

- 已有团队在工作，或无法排除这种可能。
- 有任务已被认领或处于暂停，可能有别的聊天正在处理。请找到那个聊天，再决定等待、继续还是放弃认领。
- 没有可以开始的任务，或计划已经完成。
- 你查看方案期间，计划发生了变化。请查看新方案。
- 所选的 Agent 不可用。

**没有收到 Orca 的答复时**　团队可能已经在工作，插件不会自动重试。请打开工作区，查找协调者聊天。确认没有之后，再清除这条启动记录。清除记录不会停止正在工作的团队。

**团队停下时**　没有人在工作，但还有检查没完成。请先阅读协调者的聊天，里面应该写着原因或问题。如果不想继续用这个团队，可以在侧边栏中结束它。这不会停止已打开的聊天，之后再继续旧聊天，同一项工作可能会做两遍。如果还有任务处于认领状态，要先放弃认领，才能启动新团队。不是从这里启动的团队，在 Orca 中关闭协调者的聊天后就会结束。工作到一半就休眠的 Agent，也会从 Orca 的列表中消失。如果有成员一直没有报告，启动页面会提醒你先查看对应的聊天。

**后续检查失败，联合检查卡住时**　在原因解决之前，Pyramid 会暂缓联合检查，团队无法解除。请在聊天中让 Pyramid Task 重新打开有问题的部分。侧边栏随后会提供这项修复和对应的检查。完成后，再在聊天中要求重新进行联合检查。

## 信息缺失时

- **看不到计划：** 检查 Pyramid Task 和 Python 的版本，以及设置的位置。读不到的计划不会被当作不存在。
- **看不到团队：** 只显示从这里启动的团队，以及在此工作区或其直接子工作区有成员的团队。
- **只显示其他团队的数量：** 无法判断它们属于哪个工作区。其他工作区的团队不计入这个数量。
- **模型未知：** 计划中没有记录。启动后，协调者会询问使用哪个模型。

## 保存的信息

插件自己的存储区只保存显示语言和启动记录。记录包括工作区 ID（其中含有所在位置）、计划和任务的 ID、所选 Agent 和模型、聊天 ID、时间和结果。插件不会写入项目。启动后的团队由普通 Agent 组成，会按任务需要修改文件。
