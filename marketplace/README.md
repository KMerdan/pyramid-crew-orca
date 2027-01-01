# Pyramid Crew

[日本語](#日本語) · [English](#english) · [简体中文](#简体中文)

## 日本語

Pyramid Taskの計画を進めるチームを、Orcaの右サイドバーに表示します。次にすることを一つ示し、着手できるタスクがあればチームの案を出します。

- **開き方:** 有効にしたあと、右サイドバーで **Pyramid Crew** を選びます。
- **必要なもの:** Orcaデスクトップ1.4.328以降、このマシンのGit作業ツリー、Pyramid Task 5.4、Python 3.10以降、作成済みの計画。
- **開始すると:** 進行役への指示を確認したあと、進行役のチャットが一つ開きます。タスクの引き受けと担当の起動は進行役が行い、お使いのエージェントの契約プランの利用枠を使います。公開、マージ、モデルの変更、計画の完了はあなたが決めます。
- **表示の意味:** 「報告済み」は「検証済み」ではありません。「不明」は確認できなかったという意味です。
- **制限:** Orcaはチャットのあるワークスペースまでしか開けません。リモートのワークスペースには対応していません。

**アクセス権**　信頼済みワーカーとして、Orcaのサンドボックスの外で、あなたのアカウントと同じ権限で動きます。OrcaのコマンドとPythonも実行します。

- `workspace:read`: 開いているワークスペースとその場所を知るため
- `workspace:write`: 担当のワークスペースやターミナルを前面に出すため。この許可は名前の変更なども含みますが、使いません
- `agent:read`: エージェントの状態が変わったときに更新するため
- `agent:launch`: 確認後に進行役を一つ起動するため
- `storage:own`: 表示言語と開始の記録を保存するため
- `settings:own`: Pyramid TaskとPythonの場所の設定を読むため

プロジェクトには何も書き込みません。未回答の質問は表示しますが、受信済みにはせず、返信もしません。

[詳しい使い方](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md) · [`.crew.json` エディター](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) · [README](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.md)

## English

Shows the team working on your Pyramid Task plan in Orca’s right sidebar. It names one next step, and proposes a team when a task is ready.

- **Where to open it:** Enable the plugin, then choose **Pyramid Crew** in the right sidebar.
- **What you need:** Orca desktop 1.4.328 or later, a Git worktree on this machine, Pyramid Task 5.4, Python 3.10 or later and an existing plan.
- **What a start does:** You review the coordinator’s instructions, then one coordinator chat opens. It claims tasks and brings in the other members, which counts against your agent plan. Publishing, merging, changing models and closing the plan stay your decisions.
- **What the words mean:** Reported is not verified. Unknown means it could not be read.
- **Limits:** Orca can open only the workspace of a chat, not the chat. Remote workspaces are not supported.

**Access** · The plugin is a trusted worker. It runs outside Orca’s sandbox with your account’s access, and it runs the Orca command and Python.

- `workspace:read`: know which workspace is open and where it is
- `workspace:write`: bring a member’s workspace or terminal to the front. It also allows renaming and more, which the plugin does not use
- `agent:read`: refresh when an agent’s status changes
- `agent:launch`: start one coordinator after you confirm
- `storage:own`: keep the display language and a record of starts
- `settings:own`: read where you keep Pyramid Task and Python

It writes nothing to your project. It shows unanswered questions, but never marks them as received and never replies.

[Full guide](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md#english) · [`.crew.json` editor](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) · [README](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.en.md)

## 简体中文

在 Orca 右侧边栏显示正在推进 Pyramid Task 计划的团队。它会给出一个下一步，并在有任务可以开始时提出团队方案。界面语言为日文和英文。

- **打开方式：** 启用后，在右侧边栏选择 **Pyramid Crew**。
- **使用条件：** Orca 桌面版 1.4.328 或更高版本、本机上的 Git 工作树、Pyramid Task 5.4、Python 3.10 或更高版本，以及一份已有的计划。
- **启动时：** 你先查看发给协调者的指令，然后会打开一个协调者聊天。认领任务、召集成员由它完成，并占用你的 Agent 套餐额度。发布、合并、更换模型和结束计划由你决定。
- **用词含义：** “已报告”不等于“已验证”。“未知”表示没能读到。
- **限制：** Orca 只能打开聊天所在的工作区，不能直接打开聊天。不支持远程工作区。

**访问权限**　插件是受信任的 Worker，在 Orca 沙盒之外运行，拥有与你的账户相同的访问权限，并会运行 Orca 命令和 Python。

- `workspace:read`：了解当前打开的工作区及其位置
- `workspace:write`：把成员的工作区或终端切到前面。该权限还包括重命名等操作，插件不会使用
- `agent:read`：Agent 状态变化时刷新显示
- `agent:launch`：在你确认后启动一个协调者
- `storage:own`：保存显示语言和启动记录
- `settings:own`：读取 Pyramid Task 和 Python 的位置设置

插件不会向项目写入任何内容。它会显示未答复的问题，但不会标记为已接收，也不会回复。

[详细说明](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md#简体中文) · [`.crew.json` 编辑器](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) · [README](https://github.com/KMerdan/pyramid-crew-orca/blob/main/README.zh-CN.md)

[Source and tests](https://github.com/KMerdan/pyramid-crew-orca) · [Apache-2.0](LICENSE)
