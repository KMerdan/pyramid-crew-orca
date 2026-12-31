# ![Pyramid Crew for Orca](docs/readme/cover.svg)

**日本語** · [简体中文](README.zh-CN.md) · [English](README.en.md) · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crewは、Orcaで開発チームの進行役を務めるBotです。** 次に実演できる機能を一つ選び、実装と検証の分担を提案します。変更をまとめたら、実装者とは別の担当者が実際に操作して確かめます。

[Botを追加](#botを追加する) · [最初の依頼](#最初の依頼) · [システム構成](#システム構成) · [5.4で試す](#ソース版を試す) · [互換性](#互換性と更新)

**読み取り専用のエディター**　[Orca の Pyramid Crew](https://orca.dev/plugins/kmerdan/pyramid-crew-orca)（`kmerdan.pyramid-crew-view`、v0.3.0）は、Orca デスクトップ 1.4.328 以降で使えます。[手順](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)に沿って作成した `.crew.json` を元の作業ツリーで開くと、担当者、検証結果、次の引き継ぎを確認できます。Bot は別途追加してください。

<a name="安装已发布版"></a>
## Botを追加する

| 目的 | 選ぶもの |
| --- | --- |
| まずOrcaで使いたい | [公開版のBot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) と、プロジェクトで使っている [Pyramid Task](https://github.com/KMerdan/pyramid-task) |
| オフラインで試したい | [公開版のZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest)。Task 5.3.0を同梱しています。 |
| Task 5.4の引き継ぎを確認したい | [ソース版](#ソース版を試す) `0.3.0-preview` と、別途用意したTask 5.4 |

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

| 記録 | 何がわかるか |
| --- | --- |
| **Orca Item** | 依頼者と合意した成果 |
| **Orca Run** | 今回の担当者、報告、返答を待っている質問 |
| **Pyramid Task** | 目標、ルール、作業の状態、受け入れの判定 |

<a name="choose-a-crew-for-the-work"></a>
### 分担から検証まで

1. **分担を決める。** 初期設定は進行役を含めて同時に3人までです。Task上で並行作業が可能で、作業環境を分けられる場合に限り、保存処理と再試行画面を別々に実装します。
2. **結果を集める。** 進行役が質問に答え、報告と実際の変更を照合します。実装が終わったら、空いた枠をレビュー担当者に割り当てられます。
3. **まとめて動作を確かめる。** 50行目で中断して再実行し、100件のIDが1回ずつ保存されたかを調べます。
   記録が足りなければ追加でテストし、重複があれば該当箇所を修正します。[再現用サンプル](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01)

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

### 既存のプロジェクトを確認する

`PROJECT` に元のプロジェクトの絶対パスを、`RUNTIME` にそのプロジェクトで使用しているTaskの実行環境のパスを指定します。実行環境は作業ディレクトリの外に置き、既存の固定設定を優先します。

```sh
python3 -B crew_check.py --project "$PROJECT" --runtime "$RUNTIME" --json
```

`crew_check.py` は分担案を返すだけです。`requires_original_root=true` の場合は、元の進行役に作業場所を確認してください。`resolve_hold` の間は引き継ぎを止めます。`--run` で `not_read` が返ったら、未回答の質問は元のチャットで確認してください。

<a name="compatibility-and-upgrades"></a>
### 担当者と次の作業を確認する

ソース版では、調整役が用意した要約を[読み取り専用の画面](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)で確認できます。作業の報告と検証結果を分けて表示します。返信や引き継ぎは元のチャットで行ってください。画面は任意で、共有リンクやZIPには含まれません。

## 互換性と更新

以下の確認手順は、このリポジトリの `0.3.0-preview` 向けです。公開版を使う場合は、ダウンロードしたZIPに同梱の手順を確認してください。

- 同梱のTask 5.3.0ではRunとの照合を省略します。照合には、対応する実行環境と、元のプロジェクトで保存した正規の `--prior` 記録が必要です。コピー先で作成した記録では元のRunとの関係を確認できません。
- 共有ロックを使えない環境ではプレビューが停止します。進行中の作業は元のチャットで引き継ぎ、ロックを削除しないでください。
- 取り込み済みのBotは自動更新されません。進行中の作業を区切ってから、既存の設定を残し、Soulとスキルの差分を確認して反映してください。

[CLIと対応バージョン](CLI.md) · [分担の基準](bot/skills/pyramid-crew/references/planning.md) · [Orcaの操作](bot/skills/pyramid-crew/references/orca.md) · [検証](bot/skills/pyramid-crew/references/verification.md) · [中断後の復旧](bot/skills/pyramid-crew/references/recovery.md) · [開発者向けの手順](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

CrewはApache-2.0、配布用ZIPに同梱するTask 5.3.0はMITライセンスです。
