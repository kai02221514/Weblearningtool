# Supabase Setup

## 前提

- 対象Project Reference ID: `znfwkrhquegvlcmugkoe`
- Project URL: `https://znfwkrhquegvlcmugkoe.supabase.co`
- 用途: D-023で正式指定した**合成データ専用の非本番remote検証環境**
- 禁止データ: 実在個人情報、研究参加者データ、本番データ
- Supabase CLIを利用できること
- Supabase DashboardでPublishable keyを取得できること
- Secret key、service_role key、JWT secretをフロントエンド環境変数へ置かないこと

## 現在の指定remote状態（2026-09-07）

- Organization `httvbvgmiboypecuoyqy`のplanは`free`である。D-024により当面はFreeプランを継続する
- KAI-34で実行基準main `22ca66d662067b639c33912e41bab3a81ee78c2d`に固定した3 migrationを適用済みである
- public tableはRLS有効な`profiles`と`user_diagnoses`で、旧`kv_store_f3d88633`は不存在である
- Edge Function `make-server-f3d88633`はversion 5、ACTIVE、`verify_jwt=false`、artifact SHA-256 `caec2a968e3899ce06fb482af6f43bd824ec93877afac574c5c2213395be7c77`である
- 合成A/B・未認証・無効token・signup失敗境界を検証し、作成したAuth user、profiles、diagnosesは0件へcleanup済みである
- rollbackは実施していない。適用前version 4と既知hash、最小互換KV rollback候補を追加許可が必要な復旧候補として維持する
- 詳細な適用版、時刻、metadata差分、HTTP status、Advisor分類は`docs/operations/kai-34-remote-application-plan.md`を正とする

## Auth leaked-password protectionの既知リスク（D-024）

- 2026-09-07確認時点で、Supabase公式[Password security](https://supabase.com/docs/guides/auth/password-security)はleaked-password protectionをPro Plan以上としており、公式[Pricing](https://supabase.com/pricing)ではFreeに含まれない
- D-024のFreeプラン継続判断により、KAI-35ではleaked-password protectionを有効化しない。Proへの変更、課金、請求設定、独自のHave I Been Pwned連携またはpassword blocklistも行わない
- `password_hibp_enabled`は未変更で、機能は未提供・未有効化・未検証である。Security Advisorの`auth_leaked_password_protection`警告を誤検知または解消済みと扱わない
- KAI-35の既知漏えいpassword拒否、妥当なpassword受付、既存利用者への影響、rollbackに関する元受入条件は未達であり、KAI-35は`Done`ではなく`Canceled`として終了した
- Free継続は合成データ専用非本番環境での利用に限る。実在個人情報・研究参加者データ・本番データを投入しない
- OrganizationをPro以上へ変更する場合、Supabaseの提供条件が変わった場合、別の漏えいpassword対策を検討する場合、または実在参加者利用・予備試行・研究データ収集・本番化の前に認証セキュリティを再判断する
- KAI-35の最終状態は`Canceled`で確定した。Free継続期間、その他のpassword policy強化は未確定である

## Remote変更の許可境界（D-023）

このprojectへのmigration適用とEdge Function deployは、次の条件をすべて満たす変更だけに許可する。

1. schema、migration、FunctionがGit管理されている。
2. fresh local環境とCIで、対象Issueの受入条件に対応する検証が成功している。
3. Draft PRの差分、review thread、対象外、rollbackが監査されている。
4. 対象project ref、変更内容、適用版について研究者本人の明示許可がある。
5. KAI-33でremote KVの行数・利用箇所・停止条件を再確認済みである。KVにデータが存在する場合は、自動移行・削除を行わず停止する。

研究者本人はD-023とその確定契約に基づくKAI-32〜KAI-35の着手判断を指導教員から委任されていると明示しており、この範囲では追加の指導教員承認を開始条件としない。これは指導教員がD-023の技術内容を個別に確認・承認済みであることやremote変更への包括許可を意味せず、上記4の変更ごとの明示許可を置き換えない。

Dashboard上の手作業やad hoc SQLで、Git管理外のschema差分を作らない。RLS policyとPostgres GRANTは別レイヤーであり、片方だけを確認済みとして扱わない。service roleまたはsecret keyはbackendだけで扱い、frontend、配布物、source、検証記録へ公開しない。

### Deploy前確認

- `project ref = znfwkrhquegvlcmugkoe`であり、本番projectでない。
- remote migration履歴とrepository migrationの差分、対象table、RLS有効性、operation別policy、`anon`・`authenticated`・`service_role`のGRANTを確認する。
- 現在のEdge Function versionと、deployするGit commit・artifactを照合する。
- 実在個人情報・研究参加者データがないことと、合成利用者の識別方法を確認する。
- 逆向きmigration、直前Function version、停止判定、復旧確認を含むrollback方法を用意する。

### Deploy後確認

- migration履歴、table、RLS、policy、GRANT、Function versionが監査済み計画と一致する。
- 合成利用者A/Bと未認証要求で、本人read/write成功、他人read/write拒否、未認証拒否を確認する。
- signupから表示名load/update、D-022診断保存、明示的再ログイン後復元までを確認する。
- signup後段の失敗時に、孤立Auth userまたは利用可能な不完全accountを残さないことを確認する。
- Security AdvisorとPerformance Advisorを取得し、警告、判断、未解消事項をPRまたはIssueへ記録する。

### Rollback

異常、計画外差分、停止条件、境界テスト失敗があれば追加変更を止め、事前定義した逆向きmigrationと直前の監査済みFunction versionへ戻す。rollback後もmigration履歴、RLS、GRANT、Function version、合成利用者境界を再確認し、実行時刻と結果を記録する。

この許可はKAI-34等の独立Issueに限って適用する。実在参加者データ、研究データ収集、予備試行、同意、保持、撤回・削除、本人対応表、研究者access/export、評価ログ、学内手続、KAI-12/OQ-009の残余、KAI-16の許可を意味しない。

## ローカル設定

`.env.local` が存在しない初回だけ、`.env.example` をコピーして作成する。既に `.env.local` がある場合はコピーせず、必要な項目だけを確認・更新する。値はコミットしない。

以下は既存の非本番リモートに接続する場合の設定例。本人用の学習記録をローカル実DBで検証する場合は、[合成専用ローカルDBで通常アプリを起動する](#合成専用ローカルdbで通常アプリを起動する) を参照する。

```sh
VITE_SUPABASE_URL=https://znfwkrhquegvlcmugkoe.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<Supabase Dashboardで取得したPublishable key>
VITE_SUPABASE_FUNCTION_NAME=make-server-f3d88633
```

`VITE_SUPABASE_PUBLISHABLE_KEY` 以外の秘密情報をブラウザへ露出させない。

### 合成専用ローカルDBで通常アプリを起動する

別PCで再現する場合は、新規クローンで対象コミットを確認してください。ホストに Git、Node.js 24.x（npm同梱）、Supabase CLI 2.65.5、ローカルのDocker Engine、ブラウザが必要です。DBと付随サービスはDocker、Viteはホストで動きます。コマンド例はBash系のシェル向けです。

1. クローンのルートで `git rev-parse HEAD`、`node --version`、`supabase --version`、`docker context ls`、`docker version` を確認し、`npm ci` を実行します。Dockerはローカルのコンテキストを選び、Serverの版まで取得できることを確認します。既存の `.env.local`、旧PCのDB、設定・キーのコピーは不要です。
2. `SUPABASE_WORKDIR` と `SUPABASE_ENV` が未設定のシェルで、このクローンの `supabase/config.toml` の先頭（最初のセクションの前）に、下記のローカル設定を追加します。既存の `[functions.make-server-f3d88633]` と `verify_jwt = false` は維持します。`weblearningtool-a1-local` とポートは例です。`docker ps -a --filter name=weblearningtool-a1-local`、`docker volume ls --filter name=weblearningtool-a1-local` と `docker ps` のポート欄を照合し、同名のコンテナ・ボリュームがなく、各ポートが空いている組み合わせを選びます。ポートを変更した場合は後述のURLもそろえます。この設定変更はクローン内の合成確認に用いるものです。

   ```toml
   project_id = "weblearningtool-a1-local"

   [api]
   port = 55321

   [db]
   port = 55322
   shadow_port = 55320

   [db.seed]
   enabled = false

   [studio]
   port = 55323

   [inbucket]
   port = 55324

   [analytics]
   port = 55327

   [edge_runtime]
   inspector_port = 18083
   ```

   DockerはViteとは別にポートを公開します。起動前に、LANから隔離した端末か、ホストのファイアウォールで公開ポートへの外部接続を遮断した端末であることを確認します。[Supabase CLIの設定](https://supabase.com/docs/guides/local-development/cli/config)
3. 同じクローンで `supabase start > /dev/null` を実行します。新規のスタック起動時に追跡済みのマイグレーションが適用されます。コマンドが正常終了し、下記のヘルス応答が `{"status":"ok"}` であることを確認します。APIの状態を取得できるまでは登録・学習の確認に進みません。この手順でクラウドへのログインやリンク、既存DBのリセットを行う必要はありません。

   ```sh
   curl --fail --silent --show-error http://127.0.0.1:55321/functions/v1/make-server-f3d88633/health
   ```

4. `git check-ignore .env.local` でファイルが追跡対象外であることを確認します。`supabase status -o json` の出力から、隔離したスタックの `API_URL` と `PUBLISHABLE_KEY` だけを使います。下の例は設定したAPIポートとの一致を確認してから、`.env.local` を新規作成します。既にファイルが存在する場合はエラーになるので、対象クローンと接続先を確認してから手動で直してください。

   ```sh
   supabase status -o json | node --input-type=module -e '
   import { readFileSync, writeFileSync } from "node:fs";
   const { API_URL, PUBLISHABLE_KEY } = JSON.parse(readFileSync(0, "utf8"));
   if (API_URL !== "http://127.0.0.1:55321" || !PUBLISHABLE_KEY) {
     throw new Error("合成専用APIのURLと公開用キーを確認してください");
   }
   writeFileSync(".env.local", [
     `VITE_SUPABASE_URL=${API_URL}`,
     `VITE_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE_KEY}`,
     "VITE_SUPABASE_FUNCTION_NAME=make-server-f3d88633",
     "VITE_ENABLE_LOCAL_LEARNING_PROGRESS=1",
     "",
   ].join("\n"), { flag: "wx" });'
   ```

5. **合成アカウントの登録前**に、`.env.local` の `VITE_SUPABASE_URL` が手順2で設定した専用スタックのループバックURL（例 `http://127.0.0.1:55321`）と一致し、手順3のヘルス確認が同じホストとポートで成功していることを確認します。APIポートを変更した場合は、変更後の設定と照合します。`VITE_SUPABASE_*` と `VITE_ENABLE_LOCAL_LEARNING_PROGRESS` が未設定のシェルで `npm run dev -- --host 127.0.0.1 --no-open` を実行します。

   表示URLの `/` を同じPCのブラウザで開き、開発者ツールの Network 欄を表示します。下の合成確認表に沿って、最初の合成アカウントを「アカウントを作成する」で登録した直後に、認証用の `POST …/signup` の Request URL を確認します。ホストとポートが確認済みのローカルURLに一致したらログインし、初回診断の「診断を保存して推薦を見る」を押した直後に、Functions の `PUT …/diagnosis` の Request URL も同様に確認します。どちらかが一致しなければ後続の操作を止め、接続設定を確認します。

#### 通常アプリの合成確認

| 操作 | 期待値 |
| --- | --- |
| 新規の合成アカウントAで登録・ログイン。診断を `no / none / unknown` で保存 | DG-RULE-1。初回の推薦順は `html-000` → `html-010` → `html-020`。開始単元は `html-000` |
| 新規の合成アカウントBで登録・ログイン。診断を `yes / confident / structure_style` で保存 | DG-RULE-3。初回の推薦順は `html-010` → `html-020` → `html-021`。`html-000` は診断に基づく習得仮定であり、完了一覧や完了数に加わらない |
| 各アカウントで開始単元から教材、確認テスト、実践、振り返りを進め、`html-020`「要素とタグ」まで完了。復元を照合できるよう、振り返りには架空の文を入力して保存する。その後ログアウトして同じアカウントで再ログイン | 保存された診断を再入力せずに学習一覧へ進める。実際に完了した単元と「学習記録」の本人用振り返りが復元される。入れ子 `html-021` とCSS基礎 `css-000` の前提が満たされる |
| Viteを止め、当該クローンで `supabase stop --project-id weblearningtool-a1-local` を実行。名前を変えた場合はそのIDを指定してから、同じ設定で再起動・再ログイン | 専用Dockerボリュームに保存した診断・完了状況が再起動後も一致する |
| [READMEの提出版デモ](../../README.md#提出版デモd-032)を別のVite実行で開く | 合成ログインとHTML基礎4単元の入口が開き、入れ子課題から復習理由を確認できる |

対象コミット・OS・Node・Docker Server・CLI・ブラウザの版、ケースごとの実測と未実施を記録してください。既存の [検証コマンド](testing.md#実行コマンド) と、合成専用スタックでの `npm run test:diagnosis-api`、`npm run test:profile-api` を併用できます。本人用の進捗保存はVite開発モードかつローカル接続時に有効です。公開用ビルドにおける参加者の進捗復元は別途検証が必要です。

通常アプリのローカル開発設定では、単元完了と、入力がある場合の振り返りを一つのトランザクションで保存する。振り返りは本人の単元ごとの最新一件で、目標達成度、つまずきと原因、次の行動計画を保持する。実践課題では「条件を確認」を押した時点の対応済みSRK分類IDだけを単元ごとに上書きする。再ログイン後は学習一覧の「学習記録」で両方を確認できる。

本人の認証IDで行を分離し、DB制約でMVP単元・対応エラーID・文字数を制限する。コード、キー入力、クイズ回答、確認の全履歴は保存しない。アカウント削除時に紐づく行も削除される。推薦の再計算は既存の完了単元と診断を使い、振り返りの自由記述や保存済みのSRKチェックを追加の入力に使わない。合成デモと公開ビルドではこのDB保存を有効にしない。

#### 後続評価B4の公開相当ビルドを合成データで確認する

公開相当の本人用保存を `VITE_ENABLE_EXPERIMENT_PROGRESS=1` のビルドで確認する。合成確認では専用ローカルDBにマイグレーションを適用し、接続先と公開用キーを設定した上で `VITE_ENABLE_EXPERIMENT_PROGRESS=1 npm run build` を実行し、出力した `build/` だけをループバックに静的配信する。通常のビルドは設定値 `0` を使う。

合成利用者の認証アカウントを作成し、検証用のデータベース管理者が `experiment_private.participants` に認証IDを登録する。同意済みケースでは合成用の同意版と同意時刻を設定し、未同意ケースでは両方を空にする。撤回済みケースでは同じ参加者行に撤回時刻を設定する。アプリからの参加登録や同意状態の更新経路は設けていない。実在参加者の登録と同意は、承認された実施手順に従う。

対象ビルドの `/` から、研究登録・同意済み、未登録、未同意、撤回済みの合成利用者でログインする。診断と単元完了を保存し、再ログイン後に診断3項目と完了単元IDが復元され、同じ単元の完了を再送しても件数が増えないことを確認する。認証していない画面や別人のアカウントから本人用記録を参照・変更できないこと、未登録・未同意・撤回済みの研究APIアクセスが拒否されることを確認する。[D-039](../research/09-decision-log.md#d-039) · [D-044](../research/09-decision-log.md#d-044)

12単元の完了時に、単元別の難しかった概念と任意メモを保存できることを確認する。ホームの「学習記録」ボタンで専用画面を開き、別のブラウザーセッションでログインした後も同じ本人用の振り返りを確認する。

#### 学習後アンケートを合成データで確認する

[D-056](../research/09-decision-log.md#d-056) の提出条件を確認する場合は、`20261213032150_require_complete_survey_answers.sql` と対応する画面を一緒に使用する。まず表示中の1問だけを空欄にし、未回答への移動と提出不可を確認する。全問に回答してから提出し、保存完了が見えることと再ログイン後の回答を照合する。提出済みの旧記録は変更しない。切替時には受付を停止して適用日時とアプリ・DBの版を記録する。

B4に加えて `VITE_ENABLE_EXPERIMENT_SURVEY=1` を指定して静的成果物をビルドする。学習後アンケートとB5の研究ログは研究参加の登録と有効な同意がある利用者に限る。B5では、学習一覧の推薦カードに出した最大3件と理由コード、単元の開始入口と完了、教材版で定義した対象エラーの出来事と説明・復習案内の表示を記録する。コード・設問の自由入力・クイズ回答の送信は設けない。

#### 改訂評価票を合成環境で確認する

D-058 の追加計測と任意コメントを合成環境で試す場合は、[追加収集とCSVの手順](extended-learning-data.md) を参照する。既存の同意版には追加しない。

D-048の `follow-up/2` はマイグレーション適用直後に無効の状態で登録される。D-058の新しい同意版 `follow-up-consent/3` と任意記述は[現行票の準備手順](survey-readiness.md)を参照。合成DBでは `experiment_private.survey_versions` の有効版を一つのトランザクションで `follow-up/2` に切り替え、評価票をまだ発行していない合成参加者に同意版 `follow-up-consent/2` を登録してからログインする。対象の同意版がある場合に限り、確認テスト・実践・振り返りへの到達記録が使われる。対象の同意版を持たない参加者には初版を適用し、発行済みの票は発行時の版で開く。

教材版・参照単元・選択肢を照合し、未到達の設問が出ないこと、診断によるスキップを除いた全単元の完了後だけアンケートへ進めること、保存済みの回答が再ログイン後も表示されること、研究者用の `analysis/3` CSVで同じ履修と回答が結び付くことを確認する。設問の文面や尺度は新しい定義として登録し、発行済みの版を編集しない。実参加者向けの適用は説明・同意文面を確定し、D-037の開始判断を経て行う。 [改訂案](../research/follow-up-evaluation-v2.md)

「学習を終了する」を確定した時点で、同じ参加者の表示・履修・エラーから票を1件作る。学習中のログアウトは中断として扱う。再ログイン時は、終了後なら同じ票と保存済み回答を復元する。最初に保存した一括回答を保持し、再送で票や回答を追加しない。保存に失敗したときは同じ画面で再試行できる。サーバーへ届く前にブラウザーを閉じた場合、未送信の操作や回答は復元されない。

設問文・順番・適用条件・数値選択肢の定義は `experiment_private.survey_versions` にある。定義を差し替えるときは新しいマイグレーションで旧版を非アクティブにし、別の `version` の定義を有効化する。既発行票が参照する版の定義は編集しない。設問には一意の `id`、`text`、適用条件の `target` を指定する。実装済みの条件は `recommendation`、`reason`、`completed_recommendation`、`explanation`、`review`。新しい種類の体験を尋ねる場合は、その記録と対象判定も追加する。

#### 後続評価B6の内部出力と撤回停止

DB管理者が研究者本人用の専用認証アカウントを1件だけ作り、管理接続からその認証IDを `experiment_private.research_operators` に登録する。研究者のアカウントは参加者に登録しない。参加者を登録すると、研究用のランダムな仮名IDが `experiment_private.research_participant_ids` に作られる。対応表は管理接続で扱い、参加者用APIやCSVでは公開しない。

[研究ログ閲覧ページの直接取得](research-analysis-viewer.md#supabaseから直接取得する)では同じ専用アカウントと権限を使用し、事前のCSV作成を省略できる。以下は管理コマンドを使う場合の手順。

研究者の管理端末で `RESEARCH_SUPABASE_URL`、`RESEARCH_SUPABASE_PUBLISHABLE_KEY`、`RESEARCH_OPERATOR_EMAIL` を環境変数に指定する。URLはHTTPSを使用し、ループバックの合成環境はHTTPでも検証できる。公開用キー（`sb_publishable_…`）を使い、パスワードは非表示の端末プロンプトで入力する。操作ごとに認証し、DBは作成から5分以内で有効な専用アカウントのセッションを確認する。

- 内部出力は `npm run research:operations -- export <新規ディレクトリ>`。CSVはUTF-8。ディレクトリを新規作成し、ファイルは所有者だけが読める権限で保存する。出力の完了は `manifest.csv` の存在で確認する。
- `participants.csv` と `displays.csv` の件数から参加者と推薦の表示機会をそれぞれ集計できる。ほかに候補、履修、実践エラー、票、設問、回答を別ファイルに保存する。`participant_id` と各出来事ID、設問版を組み合わせて照合する。回答には `answered`、`unseen`、`unanswered`、`unsubmitted`、`not_applicable` を記録し、数値回答だけに点数が入る。 `analysis/2` では、参加者ごとに1から採番する `displays.csv` の `display_sequence` と `visits.csv` の `visit_sequence` で順番を示す。 `visit_stages.csv` に確認テスト・実践・振り返りの到達段階を追加する。 `questions.csv` の尺度は設問ごとの有効値で、設問区分を別列に出す。 `answers.csv` の `reference_visit_id` は、設問ごとに固定した教材・実践・振り返りの履修参照。空欄は記録対象外または参照が設定されていない設問。現行のコマンドは `analysis/1` のサーバーにも対応する。 [研究ログ閲覧とCSV保存](research-analysis-viewer.md)
- `analysis/3` の `visits.csv` では、履修の入口ごとに `material_version` と `question_set_version` で教材と問題集合の版を確認する。旧記録の未収録値は空欄のまま出力する。確認テストを実際に開いたかは `visit_stages.csv` で照合する。
- 本人確認後、対応表で対象の仮名IDを照合して `npm run research:operations -- withdraw-confirmed <仮名ID>` を実行する。成功時刻を確認する。以後の研究用の読み書きと再送が拒否され、新規出力から除外される。本人用学習と記録は継続して利用できる。同じ停止を再実行すると元の停止時刻を返す。保存済みの研究用の行と取得済みの出力の消去は、別に決定する手順で扱う。
- 出力発行と初回停止は、管理接続に限定された `experiment_private.research_operations` で確認する。失敗時はコマンドの終了状態とHTTPステータスを確認する。障害対応の記録には操作種別、時刻、ステータスを残す。回答内容、認証情報、対応表は添付しない。復旧の検証は隔離した合成環境で行い、復元前に確定していた停止を再適用してから読み書きと出力を確認する。

#### 後続評価の単元振り返りを確認する

研究担当者が承認済み手順で追加同意を確認し、管理接続から `experiment_private.participants` の `reflection_consent_version` と `reflection_consented_at` を記録する。合成確認の実装対応版は `metacognition-consent/1`。研究用の保存対象は、研究参加と追加同意が両方有効な時点で新しく保存または変更した振り返りとする。同意を追加する前の本人用記録は取り込まない。

研究者専用の `npm run research:operations -- export-reflections <新規ディレクトリ>` で `reflections.csv` と `manifest.csv` を出力する。振り返りCSVは `participant_id`、`node_id`、`version`、`concept_ids`、`note` を含む。追加同意を解除した利用者と研究参加を撤回した利用者の研究用振り返りについて、新規保存・出力を停止する。再同意後の出力も新しい同意時刻以後に保存された研究用記録を対象とする。

合成環境で、追加同意前の本人用記録、同意後の変更、再送、同意解除・再同意、研究参加の撤回を順に試し、本人用画面と研究者用CSVの該当行を照合する。メールアドレスと表示名が列に含まれないことも確認する。

#### 参加者用環境を受付停止状態で配置する

Supabase Authの「Allow new users to sign up」をオフにする。参加者用のビルドで `VITE_ENABLE_EXPERIMENT_SIGNUP` は未設定または `0` とする。Edge Functionの `POST /signup` は同じAuth設定を確認し、停止中は403、設定を確認できないときは503を返す。Functionの `APP_ALLOWED_ORIGIN` には、確認を許可したHTTPSの配信元1件を指定する。未設定の通常環境では従来のCORS設定を使う。

閉鎖リリースでは、参加者・同意・研究者アカウントを空のままにする。配信先の認証を有効にし、本番ドメイン割り当てを行う前に管理者だけが開ける配信URLとSupabaseの接続先を照合する。ヘルス確認と登録・研究APIの拒否を確認し、研究データが増えていないことを件数で確認する。アカウント登録・研究データ収集の開始は別途判断する。

#### 開始判断後に参加者本人のアカウント作成を有効にする

[D-037の開始条件](../research/09-decision-log.md#d-037)と[D-031 RJ-05の認証保護](../research/09-decision-log.md#d-031)を確認し、研究者が受付の開始を判断した参加者用環境に適用する。[D-043](../research/09-decision-log.md#d-043)と[D-044](../research/09-decision-log.md#d-044)に沿った配備時の確認手順を記す。

1. 対象環境のSupabase Authで「Allow new users to sign up」を有効にし、「Confirm email」をオフにする。ローカルの合成環境では `auth.email.enable_confirmations = false` を使う。[Supabaseのメールとパスワード認証](https://supabase.com/docs/guides/auth/passwords) · [ローカル設定](https://supabase.com/docs/guides/local-development/cli/config#authemailenable_confirmations)
2. `VITE_ENABLE_EXPERIMENT_PROGRESS=1` に加えて `VITE_ENABLE_EXPERIMENT_SIGNUP=1` を指定し、参加者用ビルドを作成する。学習後アンケートを使う場合は `VITE_ENABLE_EXPERIMENT_SURVEY=1` も指定する。本人は登録後、確認メールの操作を経ずにログインと初回診断に進む。
3. 研究参加を希望した利用者について、研究者が承認済み手順で本人と認証IDを照合し、参加登録と版付き同意を確認する。研究用の振り返りを扱う際は追加同意も記録する。
4. 配備前に隔離した合成環境で、メール確認なしの登録、本人用学習・学習記録、研究機能の同意条件、受付停止時の登録拒否を確認する。

## Supabase CLI

ログインする。

```sh
npx supabase login
```

プロジェクトを接続する。

```sh
npx supabase link --project-ref znfwkrhquegvlcmugkoe
```

Edge Functionをデプロイする。

```sh
npx supabase functions deploy make-server-f3d88633 \
  --project-ref znfwkrhquegvlcmugkoe
```

実行環境で通常のデプロイが使えない場合のみ、Supabase CLIの案内に従って以下を検討する。

```sh
npx supabase functions deploy make-server-f3d88633 --use-api
```

## Supabase MCP

Supabase MCPは、CodexがSupabaseの公式文書と現在の構造を確認するためだけに使用する。接続先はProject名ではなくProject Reference IDで識別し、`znfwkrhquegvlcmugkoe`だけに限定する。

リポジトリ固有の`.codex/config.toml`では、次の制約を併用する。

- URLに`project_ref=znfwkrhquegvlcmugkoe`、`read_only=true`、`features=database,docs`を指定する。
- Codex側の`enabled_tools`は`search_docs`、`list_tables`、`list_extensions`、`list_migrations`の4読取ツールだけに限定する。
- server既定の`default_tools_approval_mode = "prompt"`に加え、4読取ツールそれぞれへ`approval_mode = "prompt"`を明示する。
- 2026-07-12のCodex CLI `0.144.0-alpha.4`による対話型試験では、server既定と個別ツール設定のどちらでもCodexのツール承認UIが表示されず、`list_tables`が実行された。そのため現在は`enabled = false`とし、手動承認UIを実環境で確認できるまで正式運用しない。
- OAuth認証は通常のターミナルから`codex mcp login supabase`で行い、OAuth token、PAT、API key、Authorization header等の認証情報をリポジトリへ保存しない。

将来、ユーザーがツール呼び出し内容を確認して承認または拒否できるCodexの承認UIが、実際の`list_tables`実行前に表示されることを対話型セッションで確認できた場合に限り、`enabled = true`への変更を別途レビューする。モデルが会話文で確認を求めるだけの挙動は、Codexのツール承認UIの確認として扱わない。`approval_policy = "never"`、`approvals_reviewer = "auto_review"`、`codex exec`等の非対話モード、`--dangerously-bypass-approvals-and-sandbox`を使用したセッションでは検証・運用しない。

有効化後もMCPで許可する確認範囲は、公式文書、テーブル定義・RLS状態・行数等のコンパクトなメタデータ、extension一覧、migration履歴一覧に限る。行データを取得せず、SQL実行、migration適用、Auth、Storage、Edge Function、ログ、project/account管理を取得・操作しない。DBの現況やMCPの結果から、OQ-009の保存項目、保持期間、削除手順、アクセス権限、同意、評価ログ仕様を確定しない。

Supabase Dashboardでは対象の`main`が`PRODUCTION`と表示されている。2026-07-12時点で対象テーブルが空であることは、将来の永続的な安全保証ではない。氏名、メールアドレス、診断回答、学習履歴、アンケート、同意状態、評価ログ等の研究参加者または実利用者データを投入する前に、`.codex/config.toml`のSupabase設定を`enabled = false`へ変更するか、接続先を専用の非本番Supabaseプロジェクトへ移行する。これらのデータが存在する環境では本MCPを使用しない。

設定を停止またはロールバックする場合は、`enabled = false`へ変更するか、`.codex/config.toml`の`[mcp_servers.supabase]`セクションを削除する。設定差分はtrusted projectの境界に影響するため、`main`へマージする前にレビューする。

## Function設定

`supabase/config.toml` では `make-server-f3d88633` に対して `verify_jwt = false` を設定している。

- `signup`、`signin`、`health` を未認証で呼び出すための暫定設定である。
- `display-name`と`diagnosis`はアプリ内で`Authorization: Bearer <access token>`を検証する。
- D-023で不採用となった5項目用legacy `/profile`とKV helperはKAI-33 / PR #45でrepository mainから撤去し、KAI-34で指定remoteへ反映済みである。remoteではlegacy `/profile` 404、旧KV不存在、表示名・診断の本人境界を確認済みである。適用結果とrollback候補は`docs/operations/kai-34-remote-application-plan.md`を参照する。
- 本番運用時にはレート制限、公開範囲、CORS制限を再検討する。

## Health確認

```sh
curl -i \
  https://znfwkrhquegvlcmugkoe.supabase.co/functions/v1/make-server-f3d88633/health
```

期待値:

```json
{"status":"ok"}
```

## フロントエンド起動

```sh
npm install
npm run dev
```
