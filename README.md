# ![Pyramid Crew for Orca](docs/readme/cover.svg)

**日本語** · [简体中文](README.zh-CN.md) · [English](README.en.md) · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · Bot 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crewは、[Pyramid Task](https://github.com/KMerdan/pyramid-task)の計画をOrcaのチームで進めるためのツールです。** チームを表示して開始できるサイドバーと、分担を提案する進行役のBotがあります。どちらか一方だけでも使えます。

[サイドバー](#サイドバー) · [アクセス権](#アクセス権) · [Botを追加](#botを追加する) · [最初の依頼](#最初の依頼) · [システム構成](#システム構成) · [互換性](#互換性と更新)

## サイドバー

![左は動いているチームと次にすること、右は開始前に確認するチームの案。サンプルデータ。](https://raw.githubusercontent.com/KMerdan/pyramid-crew-orca/main/marketplace/board-ja.png)

- **チーム:** いまのワークスペースで誰が何をしているか、答えを待っている質問、計画の進み具合を表示します。
- **次にすること:** 次の一手を一つだけ、誰の番かと一緒に示します。
- **チームの案:** 着手できるタスクから、担当と指示を提案します。読んでから開始できます。

**開き方**　[OrcaのPyramid Crew](https://orca.dev/plugins/kmerdan/pyramid-crew-orca)を追加し、アクセス権を確認して有効にします。Orcaの右サイドバーで **Pyramid Crew** を選びます。サイドバーがあるのはプラグイン0.4.0以降です。0.3.0は `.crew.json` エディターだけなので、追加する前に版を確かめてください。

**必要なもの**　Orcaデスクトップ1.4.328以降、このマシンにあるGit作業ツリー、Pyramid Task 5.4、Python 3.10以降、作成済みの計画。

### チームを始めると

1. 始める前に、対象のタスク、担当、進行役に送る指示の全文を確認できます。開始時に変わるのは、指示の中の開始IDだけです。
2. 開始すると、進行役のチャットが一つ開きます。タスクを引き受け、ほかの担当を呼ぶのは進行役です。プラグイン自身は行いません。チームはこのワークスペースのファイルを変更し、計画を更新します。開始は、ここがコピーではなく元のプロジェクトであるという確認も兼ねます。
3. 公開、マージ、モデルの変更、計画の完了は、あなたが決めます。進行役には、先にあなたへ確認するよう指示します。

チームの作業には、お使いのエージェントの契約プランの利用枠を使います。

### 表示の意味と制限

- **「報告済み」は「検証済み」ではありません。** 担当が終わったと伝えた段階です。検証済みになるのは、Pyramid Taskの検証に合格したときだけです。
- **「不明」は、確認できなかったという意味です。** 推測やゼロで埋めません。
- Orcaが開けるのはチャットのあるワークスペースまでです。チャットそのものは開けないので、表示された名前を見て選んでください。
- リモートのワークスペースには対応していません。
- ここから開始しておらず、このワークスペースに担当もいないチームは表示しません。どのワークスペースのものか分からない場合は、件数だけを示します。

[使い方と、表示されないときの確認](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md) · [`.crew.json` エディター](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)はこれまでどおり使えます。

### アクセス権

プラグインは信頼済みワーカー（`trusted-worker`）です。Orcaのサンドボックスの外で、**あなたのアカウントと同じ権限で動きます**。チームの確認と進行役の起動にはOrcaのコマンドを、計画の読み取りにはPythonを実行します。次の許可は、この二つを制限しません。

| 許可 | 理由 |
| --- | --- |
| `workspace:read` | 開いているワークスペースとその場所を知るため |
| `workspace:write` | 担当のワークスペースやターミナルを前面に出すため。この許可は名前の変更なども含みますが、使いません |
| `agent:read` | エージェントの状態が変わったときに表示を更新するため |
| `agent:launch` | あなたが確認したあとに、進行役を一つ起動するため |
| `storage:own` | 表示言語と開始の記録を保存し、二重の開始を防ぐため |
| `settings:own` | Pyramid TaskとPythonの場所の設定を読むため |

プラグインはプロジェクトに何も書き込みません。未回答の質問は表示のために読みますが、既読にはせず、返信もしません。ほかのメッセージは読みません。

<a name="安装已发布版"></a>
## Botを追加する

| 目的 | 選ぶもの |
| --- | --- |
| まずOrcaで使いたい | [公開版のBot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) と、プロジェクトで使っている [Pyramid Task](https://github.com/KMerdan/pyramid-task) |
| オフラインで試したい | [公開版のZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest)。Task 5.3.0を同梱しています。 |
| Task 5.4の引き継ぎを確認したい | [ソース版](#ソース版を試す) `0.3.0-preview` と、別途用意したTask 5.4 |

Botは開発チームの進行役です。次に実演できる機能を一つ選び、実装と検証の分担を提案します。

1. [Botの共有リンク](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da)をコピーし、Orcaの **Bots → + → From a link…** に貼り付けます。
2. Pyramid CrewのSoulとスキル1件（Markdown 8ファイル）を確認し、**Create bot…** でこのマシンのエージェントを選びます。
3. 新しいチャットで、対象のワークスペースと使用するTaskの場所を指定します。

リンクからコピーされるのはBotの設定と手順です。Taskや補助ツールは別途用意してください。Orca標準のRunとWorkerで分担でき、追加のチーム用プラグインは不要です。

## 最初の依頼

```text
このワークスペースを読み取り専用で確認してください。
CSVの取り込みが50行目で止まったとき、再実行で重複しないかを確かめたいです。
あなたを含めて最大3人で、分担案と最後の確認方法を教えてください。
この段階では、Itemの作成、タスクの引き受け、Workerの起動は控えてください。
```

返ってきた提案で、誰が何を担当しているか、どんな検証が必要か、どこを並行して進められるかを確認してください。1人で進められる作業なら、分担は不要です。

## システム構成

![進行役が Task と Orca Run を確認し、実装担当と独立したレビュー担当に作業を割り振ります。](docs/readme/architecture.svg)

<a name="choose-a-crew-for-the-work"></a>
初期設定は、進行役を含めて同時に3人までです。実装が終わると、空いた枠で別の担当が全体の動作を確かめます。例: 100件の取り込みを50行目で中断して再実行し、全IDが1回ずつ保存されたかを調べます。[再現用サンプル](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01)

<a name="portable-tools"></a>
## ソース版を試す

Python 3.10以上、Git、`fcntl.flock` が使える環境が必要です。以下のコマンドは、一時プロジェクトでサンプルを実行します。Botの登録やWorkerの起動は不要です。

```sh
git clone https://github.com/KMerdan/pyramid-crew-orca.git
git clone https://github.com/KMerdan/pyramid-task.git
cd pyramid-crew-orca
python3 -B prepare.py --runtime ../pyramid-task/plugins/pyramid-task
```

`RESEARCH-101` が着手可能と表示されれば成功です。展開した配布用ZIPでは `python3 prepare.py` だけで同梱版を確認できます。ソース版のBotを試すときは、[SOUL.md](bot/SOUL.md) と [スキル](bot/skills/pyramid-crew/)をテスト専用のBotに設定してください。

既存のプロジェクトは `crew_check.py` で読み取り専用で確認できます。返ってくるのは分担案だけです。手順と結果の読み方は[CLIの説明](CLI.md#portable-tools)にあります。

<a name="compatibility-and-upgrades"></a>
## 互換性と更新

Botと補助ツールの版は `0.3.0-preview` で、サイドバーの版とは別です。公開版のZIPを使う場合は、同梱の手順に従ってください。同梱のTask 5.3.0では、Orca Runとの照合を省略します。

取り込み済みのBotは自動更新されません。進行中の作業を区切ってから、既存の設定を残し、Soulとスキルの差分を確認して反映してください。

[CLIと対応バージョン](CLI.md) · [分担の基準](bot/skills/pyramid-crew/references/planning.md) · [Orcaの操作](bot/skills/pyramid-crew/references/orca.md) · [検証](bot/skills/pyramid-crew/references/verification.md) · [中断後の復旧](bot/skills/pyramid-crew/references/recovery.md) · [開発者向けの手順](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

CrewはApache-2.0、配布用ZIPに同梱するTask 5.3.0はMITライセンスです。
