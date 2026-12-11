# AI引継ぎ手順

## 提出版の現在地（2026-12-08）

照合対象は [main `2ef4727`](https://github.com/kai02221514/Weblearningtool/commit/2ef47270c84186c4cc9b8c46ce6f953eff05cdd3)。D-032のHTML基礎4単元デモと固定順との合成比較を維持する。D-033の通常アプリはMVP 12単元を合成データで通し検証済み。D-034の本人用記録はローカル実DBに保存する（PR #66）。D-035の限定エラーと選択式振り返りはセッション内で推薦に反映する（PR #68〜#70）。再現方法はREADME、実装と検証の対象版は [実装状態](06-implementation-status.md) を参照する。

D-036（PR #76・#77）は `route-spec/1.1` に反映済み。受験単元への主推薦（P3）と誤答別の前提単元への補助復習推薦（P4）をセッション内で生成する。

2026-12-08（日本時間）にLinearで確認した状態を示す。

| 状態 | Issue |
| --- | --- |
| Done | [KAI-13](https://linear.app/kai02221514/issue/KAI-13/)、[KAI-19](https://linear.app/kai02221514/issue/KAI-19/)、[KAI-15](https://linear.app/kai02221514/issue/KAI-15/)、[KAI-17](https://linear.app/kai02221514/issue/KAI-17/)、[KAI-41](https://linear.app/kai02221514/issue/KAI-41/)、[KAI-43](https://linear.app/kai02221514/issue/KAI-43/)、[KAI-44](https://linear.app/kai02221514/issue/KAI-44/)、[KAI-49](https://linear.app/kai02221514/issue/KAI-49/)、[KAI-50](https://linear.app/kai02221514/issue/KAI-50/)、[KAI-51](https://linear.app/kai02221514/issue/KAI-51/)、[KAI-52](https://linear.app/kai02221514/issue/KAI-52/) |
| Canceled | [KAI-12](https://linear.app/kai02221514/issue/KAI-12/)、[KAI-16](https://linear.app/kai02221514/issue/KAI-16/)、[KAI-37](https://linear.app/kai02221514/issue/KAI-37/)、[KAI-40](https://linear.app/kai02221514/issue/KAI-40/)、[KAI-45](https://linear.app/kai02221514/issue/KAI-45/)、[KAI-46](https://linear.app/kai02221514/issue/KAI-46/)、[KAI-47](https://linear.app/kai02221514/issue/KAI-47/) |

KAI-15のDoneは教材・課題等の整備に関する状態で、追加教材の研究者内容レビューは未確認である。KAI-12はCanceled。保存年数、正式起算日、個別承認証跡、参加者用環境・権限、具体的な研究イベント・保存先・バックアップ期限・研究者用取得／出力は [OQ-009](02-open-questions.md#oq-009-データ保存期間と管理方法) の残余として未確定。研究用の同意・評価ログ・エクスポートは未実装で、実参加者評価・学習効果・教育上の優位性は未評価である。D-034の指導教員確認と、履修計画書の利用評価から技術検証への変更に伴う学内手続の要否は確認待ち。

以下の募集・参加者用環境・本評価の手順と当時のIssue状態は、旧計画の記録とする。提出版はローカルの合成データで検証した。研究判断と外部確認の担当はD-031、後続評価の採用範囲と開始条件はD-037〜D-042を参照する。

## リポジトリ情報

- Repository: `kai02221514/Weblearningtool`
- Default branch: `main`
- GitHub取得時点（2026-07-02）の`main`: `1a8efb5aa28a9ef08042a9e275cc171dccf8b6a2`
- KAI-9/KAI-10反映確認時点（2026-07-03）の`main`: `1a6216b01e9d49315f9bee84e67c93b449b44432`
- KAI-11/OQ-006仕様案作業開始時点（2026-07-03）の`main`: `31ed4e247d44bfbf877716783a16e7f2323d3962`
- 反映PR: `#1`（`docs/phase3-route-spec-proposal` -> `main`、2026-07-03T08:11:37Z merged）
- KAI-26アプリケーション実装の検証基準`main`: `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`
- 参照日: 2026-09-07（KAI-34指定remote適用・合成統合検証時）
- KAI-29: Linear `KAI-29`はDone。PR #36の最終head `8aa559b8f07a4f201cdef6b8a7ace8498cc1dd18`をmerge commit `db6f4dc017ca062db050469e07332a9977c06a4a`として`main`へ反映した。作業開始baseは`356ddfd3290327a269218b0e8efaa57cd7540995`
- 正式RQ・中間発表時点の主張範囲反映日: 2026-09-03
- PR #28によるKAI-26完了証跡反映時の`main`: `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`
- KAI-15教材接続作業開始時点の`main`: `7029c8d236b20d09c05fdc38ed7501cbb690d1d5`
- KAI-15 PR #24: merged。最終head `6d3f6e4cfd270e38526a295208970ea70cb4ecdc`、2026-09-02T10:31:21Z、merge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`
- KAI-15 main push Actions: workflow `Check` / job `check`、run `33619901600`、job `100214272558`、`push`、対象SHA `bb8b172a3726a5a2612edaac2436fdc9518a1631`、`success`
- KAI-26 Linear: Done。実装・検証・PR #28の完了証跡を含む完了コメントを記録済みであり、再オープンは不要。
- KAI-26 PR #27: merged。branch `feat/kai-26-route-generator`、最終head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`、2026-09-03T12:50:37Z、merge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`
- KAI-26 PR段階Actions: workflow `Check`、run `33717266789`、`pull_request`、対象head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`、`success`
- KAI-26 main push Actions: workflow `Check`、run `33757559017`、`push`、対象SHA `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`、`success`
- KAI-26完了証跡同期PR #28: merged。最終head `56ad79d82ff5cc4026dbe0c5519c8299cd041291`、2026-09-03T13:39:07Z、merge commit `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`
- KAI-26完了証跡同期Actions: PR head run `33758471060`（`pull_request`、対象head `56ad79d82ff5cc4026dbe0c5519c8299cd041291`）とmain push run `33762334541`（`push`、対象SHA `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`）はいずれも`success`
- KAI-27 Linear: Done。変更前はIn Reviewであり、PR URL、最終head、merge commit、PR CI、main CI、対象外・未確認事項を含む完了コメントを記録済みである。
- KAI-27 PR #30: merged。branch `feat/kai-27-route-generator-dashboard-integration`、開始base `c14c36acc192c115690691d496772ebba8afff3e`、最終head `3e74f087f206fc35948e0756428554349171da68`、2026-09-04T06:11:28Z、merge commit `101ac22f3cb645aa0727c66a6447aeb97d98accf`
- KAI-27 PR段階Actions: workflow `Check`、run `33840997363`、`pull_request`、対象head `3e74f087f206fc35948e0756428554349171da68`、`success`
- KAI-27 main push Actions: workflow `Check`、run `33843351139`、`push`、対象SHA `101ac22f3cb645aa0727c66a6447aeb97d98accf`、`success`
- KAI-25作業開始時点の`main`: `1b99f49fb8d8377cc951de363d58589ad21463cc`
- KAI-25 PR #22: merged。PR head `cd56ce91e54f450dc41de661f476d0c3f7e4b68f`、merge commit `b134f8c6fe2612821fd2285899711806724fb27e`
- KAI-25 main push Actions: workflow `Check` / job `check`、run `29354376730`、`success`

[注意] `1a8efb5...`と`0f09e5...`は2026-07-02監査時点の旧スナップショットである。`42c298c...`はコード実装状態を再確認した基準コミットであり、`1a6216b...`はKAI-9/KAI-10仕様文書をPR #1で`main`へ取り込んだマージコミットである。`31ed4e...`はKAI-11/OQ-006仕様案作業開始時点の最新`main`である。新規担当者は作業開始時にさらに最新`main`との差分を確認する。

## 2026-11-12時点の開始条件（KAI-12研究者承認済み残余判断反映）

- [D-029／KAI-12] 研究者本人は2026-11-11に、研究データ最小化、サーバー生成のランダム仮名ID、本人対応表の分離・暗号化・最小権限、研究者経路分離、D-028最小項目へのexport限定、不可逆匿名化・集約前までの撤回、削除台帳、backupの隔離・期限失効・復旧時再削除、初回予備試行の自由記述不収集、連絡先分離、同意版、欠損区分、小セル非集計および版追跡が、必要な判断主体により可決済みであると明示した。
- [承認境界] 個別の指導教員・学内担当者の氏名、個別承認日、規程名、議事録・資料名および証跡URLは未提示である。保存年数、正式起算日、撤回後の削除日数、実保存先、具体的schema・event・policyおよび研究者用access/exportの実装方式も未記録・未実装である。
- [状態維持] KAI-12は`In Review`、OQ-009はD-030までの研究者判断反映済み／外部確認・具体値・実装契約待ちである。KAI-16、KAI-40、KAI-45、KAI-46、KAI-37は未完了のまま維持し、募集、参加者データ収集、予備試行およびGo判定を開始しない。
- [次のゲート] KAI-16へ完全な実装契約を渡す前に、未記録の具体値・証跡・実装単位を確定する。KAI-40で学内手続と同意文書、KAI-45で参加者環境、KAI-46で合成通し検証、KAI-37で最終Go/No-Goを別途扱う。
- [D-030／研究者判断] 研究者本人は2026-11-12に、承認台帳、規程がない場合の必要最短期間・正式終了日基準、条件付き30暦日削除、参加者環境分離、研究参加専用導線、限定backend export、小人数データの仮名化管理、S群・A群等の初回不収集、DB側UTC・冪等・版付きeventの原則を承認した。
- [D-030／外部確認待ち] 指導教員・学内担当者の個別承認、学内規程の実内容、保存年数、正式起算日、参加者用project・保存先、実担当者・role、backup最大残存期間、外部共有版の再発番方式、具体event/schema/policyは未確定である。30暦日は上位要件に反しない場合の既定候補である。
- [初回予備試行境界] 非同意者を研究参加者として登録せず研究ログを記録しない。D-023の合成データ専用remoteを実在参加者へ流用せず、本人対応表を通常Data APIへ公開しない。3〜5名のデータを匿名化済みとせず、D-028の項目別全体集計と実行可能性記述だけを公表する。
- [実装分割待ち] KAI-16-A〜Eは、外部確認・具体値・KAI-41の契約をKAI-12の最終仕様へ反映した後にIssue化する。今回の正本化では新規Issue作成、実装、remote変更を行わない。

- KAI-39作業開始時main: `1089efb306e6e50f232b863a1c5874bea09d55d7`。2026-10-21に最新`origin/main`から独立checkoutを作成し、元checkoutの旧ブランチと未追跡発表資料を変更せず、文書だけを更新した。KAI-48時点の実行時mainは`d3f2bf56326bfa3cd5411b27bfbacf0efcba9d87`、KAI-38文書作業開始時mainは`85599d29c5561db4fba980c6b3e4f2e173e85d41`である。
- KAI-39 Linear: Done。PR [#56](https://github.com/kai02221514/Weblearningtool/pull/56)は最終head `e8b3e50593af71014190d4dea1a5baa13ebcf5f1`を2026-10-28T04:53:48Zにmerge commit `41ca65a1288a3be560e1a41b14419b8642ae54f2`として`main`へ反映した。main push `Check` run [40634872663](https://github.com/kai02221514/Weblearningtool/actions/runs/40634872663)は対象SHA `41ca65a1288a3be560e1a41b14419b8642ae54f2`で`success`である。PR headの`Check` run [40617803465](https://github.com/kai02221514/Weblearningtool/actions/runs/40617803465)と`Supabase Diagnosis` run [40617803757](https://github.com/kai02221514/Weblearningtool/actions/runs/40617803757)も`success`である。
- [完了済みの実装・技術検証] KAI-26/27/28/34/36はDone、PR #51/#52/#53はmerged。KAI-36の完了文書待ちは解消している。下段の2026-10-01以前の記録は当時の経緯として残す。対象SHA・PR・CIと最終予稿の対照は [06-implementation-status.md](06-implementation-status.md) に集約する。
- [現在の実装境界] 教材・クイズ・実践課題は`html-010`/`html-021`/`css-011`の3ノード。未整備9ノード、通常画面からの誤り・振り返り入力、表示名・診断以外の永続化は残る。診断保存・復元と通常運用の表示名保存は合成検証済みであり、「保存全般が未実装」とは扱わない。
- [未完了の研究判断・参加者評価] 実LinearではKAI-38/KAI-39はDone、KAI-41はIn Progress、KAI-12はIn Review、KAI-15はIn Progress、KAI-13/16/17/37/40/42〜47はBacklogである。KAI-39は、D-028の研究者判断、2026-10-28の指導教員確認、PR #56の`main`反映およびmain CI成功まで完了した。これはOQ-009全体、KAI-12残余、学内手続、募集、参加者データ収集、予備試行または実装開始の承認を意味しない。
- [残存リスク] KAI-35はCanceledのまま。D-024の認証セキュリティ再判断はKAI-45で扱い、Free継続やCanceledを参加者利用許可・警告解消と解釈しない。
- [資料と承認] 最終予稿の研究者指定日・ファイル名・ハッシュ、履修計画書の照合は [00-research-overview.md](00-research-overview.md) を参照する。「教授レビュー記録」というファイル名から指導教員承認を推測しない。2026-10-28の確認はD-028に限定する。D-029は2026-11-11の研究者本人による必要主体の可決済み報告を根拠とし、個別氏名・承認日・証跡は未記録である。
- [研究者判断] D-025〜D-029により、予備試行を12ノード全体・単群・学生3〜5名の実行可能性確認とし、研究用アクティブ学習時間、エラー・選択式振り返りのルート入力境界、評価票8項目、項目別分析、最小ログ・非収集項目および研究データ管理方針を確定した。初回予備試行では自由記述を収集しない。学内手続、募集開始、参加者データ収集開始および予備試行開始は未確認である。

### KAI-37に登録された段階別条件

以下は [KAI-37](https://linear.app/kai02221514/issue/KAI-37/)の2026-10-01登録内容を同期したもので、新しい開始許可ではない。募集準備と募集送信、合成検証と実参加者の試行を区別する。

| 段階 | 確認すべき条件・証跡 | 対応Issue・判断境界 |
| --- | --- | --- |
| 募集準備 | 未確定論点の比較、既存資料・教材・環境の棚卸しを確定範囲と分離して進める | KAI-38〜41/KAI-12等。資料作成は採否確定・募集開始ではない |
| 募集開始 | 対象・人数・負担・募集方法、説明同意文書、必要な学内手続、連絡先・日程調整情報等の管理が確定し、判断者・日付・根拠が記録されている | KAI-38/39/40とKAI-12の募集時データ管理を確認して研究者本人が判断。Issueのblocking全体を募集開始の一律条件と取り違えない |
| 予備試行開始 | 採用した教材・機能・環境・データ管理・評価票が承認された版で揃い、KAI-46の合成通し検証に重大な未解消問題がない | 下表の依存を確認し、KAI-37で研究者本人が実施可否を記録。AIやCI成功のみでは開始しない。EG-08/09等の別ゲートを維持 |
| 本評価移行 | 予備試行結果を見直し、教材・手順・仕様・問題集合・同意・評価票・データ版を固定し、変更差分の再検証と必要な再確認・再判定を終える | KAI-47はKAI-37の開始判定後の作業。KAI-47がKAI-37をブロックする逆向き関係ではない。予備・本評価データの扱いも研究者が判断 |

### 既存Issueの依存関係と独立作業

2026-10-07に実Issueの`blockedBy`を取得し、2026-11-12にD-030の後続順序へ同期した。表の「直接の前提」はLinear上のblocking関係であり、各Issue本文にある承認条件・採用範囲も併せて確認する。研究判断の採否は研究者本人、必要な指導教員・学内確認は実際の確認主体・日付・証拠を記録し、未記録の承認は未確認とする。Issueの重複登録・既存Done/Canceledの変更は行わない。

| Issue | 状態 | 直接の前提 | 作業・再開条件 |
| --- | --- | --- | --- |
| [KAI-37](https://linear.app/kai02221514/issue/KAI-37/) | Backlog | KAI-46、KAI-48 | 募集・予備試行・本評価の判定を統括。段階別条件は上表 |
| [KAI-38](https://linear.app/kai02221514/issue/KAI-38/) | Done | なし | D-025とPR #55のmain反映・CI証跡を確認済み。募集経路と所要時間・休憩は後続ゲートに残る |
| [KAI-39](https://linear.app/kai02221514/issue/KAI-39/) | Done | KAI-38（解消済み） | D-028で副次RQ→評価票8項目→最小データ→分析→主張限界を研究者確定し、KAI-12へ引き渡した。評価票・分析方法・自由記述は2026-10-28に指導教員確認済み・変更指示なし。PR #56を`main`へ反映し、main `Check` run `40634872663`の成功を確認済み |
| [KAI-40](https://linear.app/kai02221514/issue/KAI-40/) | Backlog | KAI-38、KAI-39 | KAI-12完了前に承認台帳、学内要件、必要手続の根拠確認、説明・同意・撤回案内の検討を進め、その結果をKAI-12最終仕様へ戻す。募集文・説明同意文書の最終受入はKAI-12最終仕様との整合確認後とし、block解除を募集開始許可としない |
| [KAI-41](https://linear.app/kai02221514/issue/KAI-41/) | In Progress（実Issueを正とする） | なし | D-027でルート入力の境界は反映済み。具体的なerrorId、主・補助nodeId、記録契機、解消・再発、振り返り項目、正規ID、未回答・重複・再回答・解除の詳細契約は未完了。D-029により初回予備試行では自由記述を入力・送信・保存しない |
| [KAI-42](https://linear.app/kai02221514/issue/KAI-42/) | Backlog | KAI-38 | KAI-15の教材整備。12ノードの棚卸しは分離可能、採用範囲の作成・内容確認は判断後。前提・復習先と`html-000`の欠落を隠さない |
| [KAI-43](https://linear.app/kai02221514/issue/KAI-43/) | Backlog | KAI-41 | 承認済みエラー履歴を通常フローへ接続。KAI-36の補助復習・主エラー/不合格だけの仮定反証を維持。保存はKAI-16と分離 |
| [KAI-44](https://linear.app/kai02221514/issue/KAI-44/) | Backlog | KAI-41 | 承認済み選択式振り返りを正規ノードで接続。自由記述の解析・送信・保存を独自に加えない |
| [KAI-45](https://linear.app/kai02221514/issue/KAI-45/) | Backlog | KAI-38 | KAI-12完了前に参加者環境候補、D-024の再判断材料、認証・公開範囲・保存先・role・backup・残存リスクを調査し、その結果をKAI-12最終仕様へ戻す。参加者用環境の採用・利用判断はKAI-12最終仕様との整合確認後とし、現行の合成専用環境を流用しない。remote変更には対象・差分・適用版の個別許可が必要 |
| [KAI-46](https://linear.app/kai02221514/issue/KAI-46/) | Backlog | KAI-13、KAI-16、KAI-17、KAI-39、KAI-40、KAI-42、KAI-43、KAI-44、KAI-45 | 採用版の説明同意から取得・集計・撤回削除まで合成データで通し検証。版・期待/実結果・失敗・復旧を記録 |
| [KAI-47](https://linear.app/kai02221514/issue/KAI-47/) | Backlog | KAI-37 | 承認後に研究者が予備試行し、本評価版を最終化。KAI-15の教材・許容解・問題版の再確認にも接続 |
| [KAI-48](https://linear.app/kai02221514/issue/KAI-48/) | 文書同期・レビュー対象 | なし | 今回の独立作業。最終予稿・正本・Linearの現在状態だけを同期。進捗の正本は実Issue |
| [KAI-12](https://linear.app/kai02221514/issue/KAI-12/) | In Review | KAI-38、KAI-39 | D-029の方針を維持し、D-030で研究者判断の残余原則を反映済み。承認台帳への実証跡、保存年数・正式起算日、参加者環境・保存先・担当者・role・backup期限、KAI-41の契約、具体event/schema/export/delete契約は残る |
| [KAI-13](https://linear.app/kai02221514/issue/KAI-13/) | Backlog | なし | 現行package/CIを基に3受入条件の充足監査と未達の分離。今回の存在確認だけではDoneにしない |
| [KAI-15](https://linear.app/kai02221514/issue/KAI-15/) | In Progress | なし | 教材の親Issue。KAI-42の整備とKAI-47の試行後最終化を残す。3ノード接続で全体Doneにしない |
| [KAI-16](https://linear.app/kai02221514/issue/KAI-16/) | Backlog | KAI-12、KAI-39 | D-029/D-030の原則を、KAI-12の具体値・実装契約確定後にA〜Eへ分割する。A: 同意・仮名ID・対応表、B: 版付きevent・欠損区分・冪等性、C: access/export・監査、D: 撤回・削除・backup、E: 派生・版固定・項目別集計。診断・表示名を重複実装しない |
| [KAI-17](https://linear.app/kai02221514/issue/KAI-17/) | Backlog | なし | 通常経路の仮値・旧score/level表示・集計・リセット等を棚卸し。未確定の表示用途は判断へ分離し、確定済みの修正だけ進める |

KAI-43/44はD-025で確定した12ノードモデル全体の通常フローを評価する前提である。D-027に従い、KAI-43では承認済みで自動検出可能なエラー、KAI-44では選択式振り返りだけを接続し、観察・自己申告または自由記述を独自に自動判定・解析・保存しない。12ノードMVPを3ノードへ縮小しない。KAI-18/19は一律に開始必須へ引き上げず、実験へ影響する事項だけを分離する。

**今回と次作業の境界**: D-030の研究者承認済み残余判断反映は文書変更だけであり、アプリ、DB、remote、評価票UI、ログ保存、新規実装Issue、募集送信または参加者実施を含まない。KAI-12は外部確認・具体値・実装契約が残るため`In Review`を維持する。次はKAI-40で承認台帳・学内要件・説明同意、KAI-45で参加者環境・role・backup、KAI-41でID・解除契約を確定し、その結果をKAI-12の最終仕様へ反映する。その後にKAI-16-A〜Eを作成し、KAI-46で説明同意から取得・集計・撤回削除・backup復旧まで合成通し検証する。募集・予備試行の可否はKAI-37で別途判断する。

KAI-12からKAI-40・KAI-45へのblockは、上記の根拠確認・環境調査を先行可能にするため解除する。KAI-12からKAI-16へのblockは維持する。この同期はKAI-40・KAI-45の完了、募集文・同意文書の最終受入、参加者用環境の採用、remote変更、募集・参加者利用または予備試行の開始許可を意味しない。

### KAI-16-A〜Eの実装分割案

| 実装Issue | 内容 | 主な依存 |
|---|---|---|
| KAI-16-A | 同意ゲート、研究用仮名ID、本人対応表 | KAI-40、KAI-45、KAI-12最終仕様 |
| KAI-16-B | 版付き研究event保存、欠損等の別コード、DB側UTC、冪等性 | KAI-41、KAI-16-A |
| KAI-16-C | 研究者access、固定版export、監査ログ | KAI-16-A/B、環境・role承認 |
| KAI-16-D | 撤回、削除台帳、backup再適用、結果通知 | KAI-16-A〜C、削除期限・backup期限確定 |
| KAI-16-E | 分析用派生、版固定、D-028の項目別全体集計 | KAI-16-B/C |

各Issueは別branch・Draft PR・独立受入条件を持たせ、隣接Issueの未確定事項を補完しない。正本文書の監査・main反映前にはIssueを作成・着手しない。

### 旧記述の読み方

- KAI-12の2026-10-01追記は当時の記録である。Canceledとなった現在の状態とOQ-009の残余は冒頭を参照する。PR [#19](https://github.com/kai02221514/Weblearningtool/pull/19)は2026-09-05T10:42:08Zに`006a89ff1fea60e2d1b62ab4033ea726d4568709`としてmerged。旧Draft維持・Task A開始前という記述は当時の作業記録である。KAI-12の残余は未完了。
- KAI-16の2026-10-01追記は、KAI-28/32〜34の診断・表示名保存完了と残余を区別している。旧「プロフィール未実装」は現在の型付き表示名の状態を表さず、撤去した旧5項目を復活・移行する根拠にもならない。
- KAI-13の2026-10-01追記と現行package/CIを照合した。`verify`→`check`→`typecheck`/`lint`/`test`/`build`、CheckとSupabase Diagnosisが存在する。旧「基盤不足」は新規再構築の根拠にせず、残る充足監査・CI必須化判断を別作業として扱う。
- 以下の履歴にある「現在」「次作業」「未実施」は各記録時点を指す。過去の検証は今回の再実行ではなく、最新作業状態は上表と実Linearを参照する。

## 2026-10-01以前の引継ぎ記録

この節のKAI-36に関する「完了文書の監査・反映待ち」「In Review」および対応する次作業は、PR #53作成時点（2026-10-01）の記録です。文書のmain反映後のCI結果と最終完了状態は、[PR #53](https://github.com/kai02221514/Weblearningtool/pull/53)および[Linear KAI-36](https://linear.app/kai02221514/issue/KAI-36/)の最新完了記録を参照してください。

- KAI-36・PR #51（2026-10-01）: [コードmain反映・統合検証済み／完了文書の監査・反映待ち] PR [#52](https://github.com/kai02221514/Weblearningtool/pull/52)を2026-10-01T06:12:24Zに`dbb8a3b2704764929eca8c4b87419150a6e74b1e`、PR [#51](https://github.com/kai02221514/Weblearningtool/pull/51)を06:21:39Zに`908f7b76598414cf4236f44eaa52728823cae8ff`として順にmergeした。#51の競合解消headは`a7f809a5cc3b7a0d1fb408ea6ed89692c34cfaa2`。§9の主・補助復習、§4.2の主エラー／不合格だけによる仮定反証、Set整理、全テストと説明を保持する。
- 統合main検証: `908f7b76598414cf4236f44eaa52728823cae8ff`で限定46件、`npm run verify`（型検査・Lint・全248件・build）、差分検査が成功。[Check 36824363429](https://github.com/kai02221514/Weblearningtool/actions/runs/36824363429)と手動[Supabase Diagnosis 36824403211](https://github.com/kai02221514/Weblearningtool/actions/runs/36824403211)はいずれもsuccessで、head_shaと実checkoutが同main SHAに一致した。各head・base・merge日時・PR CIとmain CIのevent／実checkoutは`06-implementation-status.md`のKAI-36節に集約する。
- [KAI-36](https://linear.app/kai02221514/issue/KAI-36/)はIn Reviewを維持する。#52マージ連携による自動Doneを確認したためIn Reviewへ戻した。コードのmain反映と、別Draft PRによる完了文書の監査・main反映待ちを区別する。Done判定は文書main反映後に行う。KAI-26はDoneのまま、研究仕様・Decision Log・仕様版・カタログ版・データ版は変更しない。
- 正式RQと主張範囲: D-021により、システムレベルで回答する正式な主RQと、予備試行または本評価で扱う将来評価の副次RQを確定した。中間発表時点の主張可能範囲・主張禁止範囲も確定したが、新しい評価結果または学習効果の主張は追加していない。OQ-001は解消済みである。
- 状態: Phase 2およびPhase 2.5正式完了。KAI-12はIn Reviewを維持し、D-022を含むPR #19はmerge commit `006a89ff1fea60e2d1b62ab4033ea726d4568709`として`main`へ反映済みである。D-022だけを実装するKAI-28はPR #34の最終head `bfa3e239df6a7b9c00135dde773a0b74f20ad31b`をmerge commit `38782ebb55b0e37f98592d110b26d2afce20dd1d`として`main`へ反映し、K群3項目の本人単位保存・復元、保存成功ゲート、失敗時回答保持・再試行、版互換性、本人限定RLS、認証後UI統合テスト、独立workflow `Supabase Diagnosis`をmain上で再検証済みである。完了証跡はPR #35で同期し、Linear KAI-28はDoneとして完了コメントを登録済みである。remote deployは未実施である。KAI-14/KAI-20〜KAI-27の既存完了状態は維持する。同意、保持・撤回・削除、研究者用取得・削除・export、評価ログ、表示名・診断以外の永続化、参加者評価は未接続・対象外である
- KAI-29完了状態: PR #36をmerge commit `db6f4dc017ca062db050469e07332a9977c06a4a`として`main`へ反映し、ログイン・K群3項目の必須診断・推薦・教材→確認テスト→実践課題→振り返り→単元完了・再ログイン後の診断だけの復元と学習状態初期化を確認した。同一main上の`npm run verify`は全19 files / 213 tests、typecheck、lint、build 1725 modules transformedに成功し、main `Check` run [34021470395](https://github.com/kai02221514/Weblearningtool/actions/runs/34021470395)とmain向け`Supabase Diagnosis` run [34021577529](https://github.com/kai02221514/Weblearningtool/actions/runs/34021577529)も同一merge commitを対象に成功した。空DBのKV再現性問題は独立した調査・研究判断ゲートの[KAI-30](https://linear.app/kai02221514/issue/KAI-30/)としてBacklogを維持し、KAI-12はIn Review、OQ-009は未解決である。`clientWidth`直接値、Tab移動、実ブラウザでの教材の左矢印キー操作はLowの将来確認として残す。診断以外の永続化、認証session自動復元、同意・評価ログ・研究データ出力は対象外で、remote Supabase、実在個人情報、参加者データ、service-role keyは使用していない。新しい研究判断はなく、Decision Logは更新していない
- KAI-30完了状態: PR #38の監査済みhead `0f9ac201c4cc5b33f96c80b273a1f445d6633328`が不変で、同一headの`Check`と`Supabase Diagnosis`、mergeability、review threadを再確認した後、merge commit `9c90855010a8a430bd5713fcb398f47714244bd3`として`main`へ反映した。main pushの`Check` run [34024031887](https://github.com/kai02221514/Weblearningtool/actions/runs/34024031887)は同一merge commitを対象に成功した。KAI-30完了時点では、Linear KAI-30をmerge証跡付きコメントとともにDoneへ更新し、表示名の正本と指定remote用途を決める後続Decision Issue [KAI-31](https://linear.app/kai02221514/issue/KAI-31/)をBacklogで作成していた。当時は表示名方式、project ref `znfwkrhquegvlcmugkoe`の用途、migration・Function deploy許可が未決定で、コード・DB・remote Supabaseへ未適用だった
- KAI-31完了状態: 2026-09-06の研究者本人の明示判断をD-023として反映した。表示名は研究分析に使わない通常運用データ、唯一の正本は型付き`public.profiles.display_name`、emailの正本はSupabase Authとし、型・更新・削除・signup完了境界、KV廃止方針を確定した。project ref `znfwkrhquegvlcmugkoe`は合成データ専用の非本番remote検証環境とし、Git管理、local/CI、Draft PR監査、明示許可を満たす変更だけmigration・Function deployを許可した。研究者本人はD-023とその確定契約に基づくKAI-32〜KAI-35の着手判断を指導教員から委任されており、この範囲で追加の指導教員承認を開始条件としない。これは指導教員によるD-023の技術内容の個別確認・承認やremote変更の包括許可を意味せず、変更ごとの研究者本人の明示許可は必須である。実在参加者データ、研究データ収集、予備試行、同意、保持、撤回・削除、本人対応表、研究者access/export、評価ログ、学内手続、KAI-12/OQ-009の残余、KAI-16へ一般化しない。文書PR [#40](https://github.com/kai02221514/Weblearningtool/pull/40)のfinal head `6b36d3c03174145c42ccdec6c443db7209186a0d`をmerge commit `83dc8d4e08d29b67a249022d678e98c8b3719b58`としてmainへ反映した。PR headの`Check`と`Supabase Diagnosis`、mainの`Check` run [34026973738](https://github.com/kai02221514/Weblearningtool/actions/runs/34026973738)は成功し、main向け`Supabase Diagnosis`は未起動である。Linear KAI-31へ完了証跡を登録してDoneとした。コード・DB・remote Supabaseは未変更である
- KAI-32完了状態: PR [#42](https://github.com/kai02221514/Weblearningtool/pull/42)の最終head `525d969866e12892cfdec2997b7833c1edf20e45`を2026-09-06T12:42:45Zにmerge commit `9b73e4010da4dc7d6e8c5305696a08fb9a015ff8`として`main`へ反映した。clean worktreeの同SHAで`npm ci`、`npm run verify`（全20 files / 232 tests、build 1726 modules）、`git diff --check`、fresh local DB reset、pgTAP 94件、DB lint、診断/profile API統合に成功した。初回local起動の既定ポート競合と最初のresetのStorage health check 502は失敗として区別し、既存projectを停止せず検証専用projectを別ポート・Storage除外で再実行し、最後にそのprojectだけを停止した。main `Check` run [34033921358](https://github.com/kai02221514/Weblearningtool/actions/runs/34033921358)とmain refの手動`Supabase Diagnosis` run [34034224612](https://github.com/kai02221514/Weblearningtool/actions/runs/34034224612)は対象・checkoutとも同merge commitで全step成功だった。完了証跡PR [#43](https://github.com/kai02221514/Weblearningtool/pull/43)の最終head `9a3f93380347a93a54713d9535f88652ee801843`を2026-09-06T13:07:28Zにmerge commit `9fb625a71177c339a1c085a34de1345edca429a0`としてmainへ反映し、同SHAのmain `Check` run [34035137530](https://github.com/kai02221514/Weblearningtool/actions/runs/34035137530)も全step成功した。remote Supabaseは未接続・未変更であり、KAI-33を開始可能とする
- KAI-33完了状態: PR [#45](https://github.com/kai02221514/Weblearningtool/pull/45)のfinal head `aaec41177e35cd30190b8b57ed65c4e4aafe9510`を2026-09-06T14:46:25Zにmerge commit `f7bf8c86ebae8e23c7c8ddb9aa9fbb43bf8b1246`として`main`へ反映した。指定remoteのread-only再確認では最初のKV合計1件（`user:` 1）で停止し、研究者本人の削除完了連絡後に全区分0件を再確認した。PR段階とmerge後mainの`Check`・`Supabase Diagnosis`は最終的に成功し、完了証跡PR [#46](https://github.com/kai02221514/Weblearningtool/pull/46)をmerge commit `22ca66d662067b639c33912e41bab3a81ee78c2d`としてmainへ反映した。Linear KAI-33は完了証跡登録済み・Doneである
- KAI-34完了状態: 実行基準main `22ca66d662067b639c33912e41bab3a81ee78c2d`で監査済みmigration・Functionを再固定し、2026-09-06T15:26:49Zに研究者本人のremote変更許可を確認した。KV全区分0、旧migration履歴1件、Function version 4 / 既知hash、dry-run pending 3件だけを直前確認後、15:27:09Z〜15:27:28Zの利用停止境界で指定3 migrationとFunctionを適用した。deploy後はRLS・policy・GRANT・constraint・index・routineとFunction version 5 / `verify_jwt=false` / artifact hashを照合し、合成A/B・未認証・無効token・失敗境界を検証した。全項目成功し、合成Auth user、profiles、diagnosesは0件へcleanup済みである。Performance Advisor 0件、Security Advisorは意図したauthenticated SELECTへのGraphQL schema可視性警告2件とKAI-35対象の既知警告1件だった。rollbackは実施していない。PR #47をmerge commit `732ee28e6750468c93f72ee659cb464bc7426922`としてmainへ反映し、main `Check` run `34044874144`と手動`Supabase Diagnosis` run `34044905588`の成功後、Linearへ完了証跡を記録してDoneとした
- KAI-35終了状態: 2026-09-07の研究者本人の「SupabaseはFreeプランを使う方向で計画する」との判断をD-024として記録した。PR #49をmerge commit `a9590c82d1222cd8dca801bb3ee916e887e8bc88`としてmainへ反映し、同SHAのmain `Check`成功後、Linearへ終了証跡を登録してKAI-35を`Done`ではなく`Canceled`として終了した。対象Organizationは`free`で、公式提供条件上leaked-password protectionはPro Plan以上であるため、機能有効化・元受入条件の検証は実行していない。`password_hibp_enabled`は未変更、Security Advisorの`auth_leaked_password_protection`警告と元受入条件未達は残存する。実在参加者利用、予備試行、研究データ収集、本番化、plan・提供条件変更または代替策検討時は別Issue・別Decisionで再判断する
- 次Phase: Phase 3残仕様確定とPhase 5予備試行用実装準備
- Phase 2独立再監査: 完了。記録は`docs/archive/audit-2026-07-02/phase2-independent-review.md`。
- Linear移管: 完了。保存先はLinear `Kai02221514` / `WebLearningTool`。
- Phase 3の性質: 実装開始ではなく仕様確定作業である。
- 関連Issueの作業状態:
  1. `KAI-14`: Done。PR #20で`main`へ反映済み。
  2. `KAI-24`: Done。PR #17/#18で`main`へ反映済み。
  3. `KAI-12`: In Review。D-022対象はPR #19でmainへ反映済み。保持・削除・同意等は未確定。
  4. `KAI-25`: Done。PR #22はmain反映済み・main再検証済み。
  5. `KAI-26`: Done。PR #27の実装・受入確認、PR #28の完了証跡同期、完了コメント記録まで完了しており、再オープンは不要。
  6. `KAI-27`: Done。PR #30を`main`へ反映し、PR段階CI、main push CI、Linear完了コメントを確認済みである。再オープンは不要。
  7. `KAI-13`: Backlog。独立候補だが、CI必須化タイミングは確認対象。
  8. 保存、同意、評価ログ、研究データ利用、予備試行: 未実施。
  9. `KAI-28`: Done。D-022対象のTask AをPR #34としてmainへ反映・再検証し、PR #35で完了証跡を同期してLinearへ完了コメントを登録済みである。remote deployは未実施。
  10. `KAI-29`: Done。PR #36をmainへ反映し、ローカル検証、main Check、main向けSupabase Diagnosis、完了証跡同期を完了した。KV再現性はKAI-30へ分離済みである。
  11. `KAI-30`: Done。KV依存調査をPR #38でmainへ反映し、完了証跡をLinearへ登録済みである。後続判断はKAI-31へ分離した。
  12. `KAI-31`: Done。D-023をPR #40でmainへ反映し、PR head CI、main Check、Linear完了証跡を確認済みである。KAI-31完了時点ではprofiles、KV廃止、remote適用は未実装・未適用で、後続KAI-32〜KAI-34で実装・適用した。
  13. `KAI-32`: Done。PR #42のコードmain反映・同一merge commit再検証、main Check、main手動Supabase Diagnosis、PR #43の完了証跡main反映・main Check、Linear完了証跡を完了した。KAI-32自体ではremoteを変更せず、後続KAI-34で適用した。
  14. `KAI-33`: Done。PR #45と完了証跡PR #46はmerge済みで、mainの両CIとLinear完了証跡を確認済み。
  15. `KAI-34`: Done。指定remote適用、合成統合検証、cleanup、Advisor取得、PR #47のmain反映、main両検証、Linear完了証跡を完了した。
  16. `KAI-35`: Canceled。D-024のFreeプラン継続判断により、Freeに含まれないleaked-password protectionの有効化・検証は未実施で、元受入条件、Security Advisor警告、再判断ゲートを残したまま`Done`ではなく終了した。
- 補足: D-022の初回診断保存・復元はTask Aとして開始可能である。それ以外の研究データ保存・評価ログ・同意に関わる未確定事項を独自補完しない。
- Phase 3の成果物候補: `docs/architecture/route-generation.md`、`docs/architecture/quiz-assessment.md`、`docs/research/01-confirmed-decisions.md`更新、`docs/research/02-open-questions.md`更新、`docs/research/09-decision-log.md`更新、Linear Issue更新。
- Phase 3進行状況（2026-07-07）: KAI-9/KAI-10の研究者判断を`docs/architecture/route-generation.md`（`route-spec/1.0`、状態: 承認済み仕様）、`01-confirmed-decisions.md`、`02-open-questions.md`、`09-decision-log.md`へPR #1で反映済み。D-016でOQ-004は条件付き解消、D-017でOQ-005は解消した。KAI-11/OQ-006は`docs/architecture/quiz-assessment.md`の確認テスト規則を指導教員承認済み初期仕様として反映済みであり、D-018を正式追加済みである。KAI-11はLinear上Done。KAI-15では予備試行用3ノード9問と教材案が研究者レビュー済み・予備試行前になり、3ノード9問の型付きデータ化と構造検証テストを追加した。D-020で短いコード補完3問の許容解・正規化規則を確定し、KAI-22でUI非依存の採点・正規化純粋関数を追加した。KAI-21でQuiz UIを対象3ノードの型付きデータとKAI-22採点関数へ接続した。KAI-23でメモリ内の再受験制御と試行結果モデルを追加した。保存・同意・評価ログ・予備試行は未実施である。
- KAI-9の診断規則は確定済みである。OQ-009/KAI-12へ移管したDG-08もD-022で、初回診断必須化、保存成功後のDashboard遷移、保存失敗時の回答保持・再試行、明示的な再ログイン後の復元として確定した。
- KAI-10は内容確定。RT-02はルート生成結果の版情報必須化と`generatedAt`の保存・評価ログ記録層への分離、RT-07は原因単位の復習解除へ修正済み。
- GitHub/Linear同期状況（2026-09-06確認）: PR `#1`（`docs/phase3-route-spec-proposal` -> `main`）はmerged。merge commitは`1a6216b01e9d49315f9bee84e67c93b449b44432`。PR #24はmerge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`として`main`へ反映・再検証済みである。PR #27は最終head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`をmerge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`として`main`へ反映し、PR段階CIとmain push CIに成功した。PR #28は最終head `56ad79d82ff5cc4026dbe0c5519c8299cd041291`をmerge commit `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`として`main`へ反映し、PR段階CIとmain push CIに成功した。PR #30は最終head `3e74f087f206fc35948e0756428554349171da68`をmerge commit `101ac22f3cb645aa0727c66a6447aeb97d98accf`として`main`へ反映し、PR段階CI run `33840997363`とmain push CI run `33843351139`に成功した。PR #34は最終head `bfa3e239df6a7b9c00135dde773a0b74f20ad31b`を2026-09-05T16:36:45Zにmerge commit `38782ebb55b0e37f98592d110b26d2afce20dd1d`として`main`へ反映し、main push `Check` run `33978411853`とmain手動`Supabase Diagnosis` run `33978478230`に成功した。PR #35で完了証跡をmainへ同期し、Linear KAI-28は完了コメント登録済みのDoneである。Linear `KAI-15`は`In Progress`、`KAI-27`は完了コメント記録済みの`Done`、`KAI-9`/`KAI-10`/`KAI-11`/`KAI-26`も`Done`である。
- 未完了事項: MVP 12ノード全体の教材整備、予備試行、本実験用教材・問題の最終化、OQ-009残余、実践課題エラー履歴・振り返りのルート入力接続、同意・表示名・診断以外の永続化・評価ログ、研究データ出力、`generatedAt`、`routeId`、全63ノード対応、参加者評価、テスト基盤の継続整備、P-06/P-07/P-09の保留判断。
- 次の最小作業:
  1. KAI-36 / PR #51・#52の完了文書Draftを監査し、main反映後にKAI-36のDone判定を行う。それまではIn Reviewを維持する。コード2本のマージと統合検証は本節の固定SHAを参照する。 この項目はPR #53作成時点（2026-10-01）の記録であり、最新状態は[Linear KAI-36](https://linear.app/kai02221514/issue/KAI-36/)を参照する。
  2. Canceledで終了したKAI-35の警告と未達条件を既知の残存リスクとして維持する。実在参加者利用、予備試行、研究データ収集、本番化、plan・提供条件変更または代替策検討時は別Issue・別Decisionで認証セキュリティを再判断する。
  3. Linear上BacklogのKAI-13は独立候補だが、CI必須化タイミングを確認した範囲だけ進める。
  4. KAI-15は対象3ノード教材接続をmain反映済みだがIn Progressを維持し、MVP 12ノード全体の教材整備、本実験用教材・問題の最終化、予備試行は確定済みのゲートに従って別作業として進める。
  5. 保持・削除・同意・研究者用アクセス・評価ログ等の残るOQ-009を別ゲートで確定し、参加者データ収集と予備試行は必要な学内手続と同意を確認してから開始する。
- 指導教員確認境界: D-022対象のKAI-12判断と後続Task Aに追加承認は不要である。KAI-12全体の保持・撤回・削除・同意・研究者用アクセス等、およびKAI-15の本実験用教材・問題の最終化には、学内手続と必要な確認を別途適用する。D-021/D-022の権限確認を一般化しない。
- KAI-12判断同期状況（2026-09-06）: D-022として初回診断必須化と最小保存契約を確定し、PR #19をmainへ反映した。Linear KAI-12は残課題があるためIn Reviewを維持する。KAI-28 / PR #34でTask Aをmainへ反映・再検証済みだが、参加者データ収集、予備試行、同意・評価ログ・研究者用取得・削除・exportは開始可能と判断していない。

[禁止] OQ-009の未確定事項、保存、評価ログを、Codexまたは他AIが実装上の既定値で補完してはならない。KAI-15の予備試行用3ノード9問に関する短いコード補完の許容解・正規化規則はD-020に従い、未記載の許容解を独自に追加しない。`docs/architecture/quiz-assessment.md`の3問・2/3合格・無制限再受験・2形式限定・合格後再受験なしはD-018に基づく初期仕様だが、予備試行結果に基づいて見直し得る。Quiz UI接続はKAI-21で対象3ノードに限定して実装済みであり、KAI-23でメモリ内の再受験制御を追加済みである。純粋な`routeGenerator`実装はKAI-26 / PR #27で`main`へ反映済みだが、KAI-12未確定事項を含む保存・評価ログ層へ拡張しない。

## 文書優先順位

D-010により、研究仕様の正本は`docs/research/`配下である。`docs/references/`および`docs/archive/`と`docs/research/`配下が矛盾する場合は、`docs/research/`配下と最新の有効なDecisionを優先する。コードは現在動いている事実を示すが、研究仕様の正解とはみなさない。

研究情報源の詳細な権限設計は、D-010の正本原則を具体化する有効なD-019の対象別正本と参照原則に従う。研究目的、評価方針、正式提出内容に関わる場合は、指導教員との最新の明示的合意、履修計画書、学内提出済みの正式研究資料との整合を確認する。

## 最初に読む順序

1. `09-decision-log.md`
2. `01-confirmed-decisions.md`
3. `02-open-questions.md`
4. `03-mvp-scope.md`
5. 作業内容に応じてその他の `docs/research/` 配下の研究文書
6. 研究目的、研究方法、評価方針に関わる場合は、指導教員との最新合意、履修計画書、学内提出済みの正式研究資料
7. 作業内容に応じて `docs/architecture/` 配下の承認済み技術仕様
8. `docs/operations/ai-research-development-roadmap.md` と `docs/operations/codex-workflow.md`
9. 実装開始時はLinear Issueと対象仕様文書

## 起動確認

[未確認] 本パッケージだけではロックファイルと採用パッケージマネージャを確定しない。最新リポジトリでロックファイルを確認し、そのパッケージマネージャを使用する。

`package.json`のスクリプトをnpmで実行する場合の例:

```bash
npm install
npm run dev
npm run build
```

pnpm、Yarn、Bun等のロックファイルがある場合は、対応するコマンドへ読み替える。

[確認済み事実] `package.json`には `dev`、`typecheck`、`lint`、`test`、`build`、`check`、`verify` スクリプトがある。PR #5でESLint、Vitest、`npm run check`、GitHub Actionsの検証基盤を導入済みである。KAI-20/PR #6ではクイズデータ構造検証テストを追加・修正した。KAI-13では検証基盤の運用・拡張を継続する。

[確認済み事実] 2026-07-03時点で、Supabase Edge Function `make-server-f3d88633`のデプロイ、`/health` HTTP 200、サインイン成功、Dashboard到達、固定ルート遷移は手動確認済みである。

[未確認] デモアカウント、外部サービスの秘密情報、リロード後の認証セッション復元、プロフィール保存成功は本パッケージだけでは確定できない。秘密情報を文書へ直接記載せず、必要な設定名と取得手順だけをREADMEまたは安全な運用文書へ追記する。

## 主要ファイル

- `src/domain/mvpScope.ts`: MVP 12ノードの単一定義
- `src/domain/routeGeneration.ts`: `route-spec/1.1`準拠の公開入出力型、開始ノード決定、MVPルートカタログ境界
- `src/domain/routeGenerator.ts`: MVP 12ノード限定・UI非依存の純粋なルート生成本体
- `src/domain/routeGeneratorSupport.ts`: 入力正規化、カタログ検証、決定的比較、理由生成の内部支援
- `src/data/learningNodes.ts`: 全学習ノード
- `src/data/errorMappings.ts`: SRK分類とノード対応
- `src/features/quiz/`: MVP 12単元・各3問の型付きクイズカタログと構造検証テスト
- `src/features/material/`: 型付き教材カタログ、resolver、参照整合テスト。追加教材は内容レビュー待ち
- `src/components/LearningModule.tsx`: 正規ノードIDに応じたMVP 12単元の教材表示と未対応表示
- `src/App.tsx`: 画面遷移と状態管理
- `src/components/Dashboard.tsx`: 推薦表示
- `src/components/Quiz.tsx`: MVP 12単元の型付きクイズ表示・回答・採点接続。対象外ノードは未対応状態を表示する
- `src/features/practice/`: MVP 12単元の型付き実践課題、限定判定、参照整合テスト
- `src/components/PracticeChallenge.tsx`: MVP 12単元の実践課題UI・簡易エラー検出・未対応表示
- `docs/research/03-mvp-scope.md`: 現在有効なMVP仕様
- `docs/research/06-implementation-status.md`: 実装状態
- `docs/references/mvp-scope-initial.md`、`docs/references/research-status-legacy.md`: 参考資料・旧文書

## 作業開始前チェック

1. `main`の最新コミットを確認する。
2. `docs/research/03-mvp-scope.md`とコードの`MVP_NODE_IDS`を比較する。
3. 依存関係を導入し、`npm run build`が成功することを確認する。
4. 自動テスト用スクリプトの有無を`package.json`で確認し、存在しない場合はIssueの検証方法を手動確認だけにせず、必要最小限のテスト基盤を変更対象へ含める。
5. 最新判断と矛盾していないか確認する。
6. 確定事項、暫定仕様、未確定を混同していないか確認する。
7. コード状態を研究仕様として誤認していないか確認する。
8. 研究目的に寄与しない大規模変更ではないか確認する。
9. 受入条件と検証方法を定義する。
10. 未確定事項を実装上の既定値で補完しない。

## Claude / ChatGPTに任せる作業

- 資料横断の矛盾検出
- 研究質問・評価案の比較
- 仕様書・decision-logの更新案
- 実装タスクの目的、対象、対象外、受入条件への分解
- 結果の主張範囲とリスクの検査

## Codexに任せる作業

[確定事項] Codexは確定済み仕様に基づく実装を担当する。純粋な`routeGenerator`は独立Issueの受入条件に従って実装できるが、研究用の保存・同意・評価ログはOQ-009の該当する残余仕様が確定した範囲で扱う。

- 型定義、純粋関数、テスト
- ID参照整合性検証
- 確定済み契約に基づく`routeGenerator`
- 確定済み形式に基づく理由表示
- 決定済み保存方法に基づく永続化
- 決定済み評価計画に必要なログ・出力

Codexは確認テスト規則、保存項目、評価条件、研究質問を独自に確定してはいけない。

## 過去の推奨Issue（D-032〜D-035適用前）

Linear `WebLearningTool`プロジェクトへIssue A〜Kを登録済みである。旧Issue案と実Issue IDの対応は`docs/operations/linear-issue-backlog.md`を参照する。

`KAI-9`、`KAI-10`、`KAI-11`は研究者判断を正本文書へ反映しLinear上も完了済みである。KAI-14はDoneでPR #20、KAI-24はDoneでPR #17/#18、KAI-25はDoneでPR #22が`main`へ反映済みである。KAI-12はIn Reviewで残課題があるが、D-022とPR #19はmain反映済みである。D-022の後続Task AはKAI-28 / PR #34としてmain反映・再検証し、PR #35で完了証跡を同期してLinear上もDoneである。

- `KAI-9`: OQ-004 診断規則と開始ノード規則を確定する。状態: 完了。移管されていたDG-08もD-022で確定済み。
- `KAI-10`: OQ-005 ルート生成規則と出力契約を確定する。状態: 完了。
- `KAI-11`: OQ-006 確認テスト規則を確定する。状態: Done。D-018として初期仕様を正式追加済み。
- `KAI-12`: OQ-009 研究データ管理仕様を確定する。DG-08、同意、保存、評価ログに関係する。

### `KAI-9` / `KAI-10`: ルート生成判断規則の確定

- 状態: [完了]
- 目的:
  - 診断から開始ノードを決定する規則を確定する。
  - 診断、前提、テスト、エラー、振り返りが競合した場合の優先順位と同点処理を確定する。
  - 出力へ含める理由情報の最低限の契約を確定する。
- 実装: 行わない。
- 完了結果:
  - OQ-004は条件付き解消。DG-08のみOQ-009へ移管。
  - OQ-005は解消。
  - 入力、出力、優先順位、同点処理、理由情報の必須項目を`docs/architecture/route-generation.md`へ文書化済み。
  - 判断内容をD-016、D-017として`09-decision-log.md`へ記録済み。
  - PR #1で`main`へ反映済み。merge commitは`1a6216b01e9d49315f9bee84e67c93b449b44432`。
  - Linear `KAI-9`/`KAI-10`は`Done`へ更新済み。

### `KAI-26`: 確定済み契約に基づくrouteGenerator実装

- 前提: `KAI-9`、`KAI-10`、`KAI-11`の仕様判断とD-021が正本文書へ反映されていること。純粋な生成ロジックはKAI-12と分離し、保存・同意・評価ログ・研究データ出力を対象外とする。
- Issue分離: routeGenerator専用の独立Linear Issue KAI-26を作成し、KAI-15へ混在させていない。PR #27は最終head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`を2026-09-03T12:50:37Zにmerge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`として`main`へ反映済みである。PR #28による完了証跡同期とそのmain CI、Linearへの完了コメント記録も完了し、KAI-26はDoneである。再オープンは不要である。
- 目的: 確定仕様をMVP 12ノード限定の純粋関数として実装する。
- 変更対象: domain型、`routeGenerator`、テスト、仕様文書
- 対象外: UI全面改修、全63ノード対応、AI解析
- 受入条件:
  - 入力が同じなら出力が同じ。
  - 前提未完了ノードを直接推薦しない。
  - 全出力IDがMVP集合に属する。
  - 確定済み契約に基づく理由情報を返す。
  - 6段階優先順位と全順序の同点処理が確定仕様どおりである。
  - `specVersion`、`catalogVersion`、`dataVersion`を返す。
  - 循環・参照切れ・同点処理のテストが通る。
  - 代表シナリオで入力状態に応じたルート変化、前提関係、推薦理由、決定性を確認できる。
- 検証: 単体テスト、参照整合性検証、代表シナリオ、現在の統合検証入口
- 実装・検証状態: `main`のmerge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`で、MVP 12ノード限定・UI非依存の純粋な`routeGenerator`を実装済みである。`maxRecommendations`を整数1〜12の公開union型へ限定し、0・負数・小数・13の型拒否、下限1・上限12の提示件数、代表3シナリオ、決定性、P1〜P6、全順序の同点処理、未完了前提のroute内存在と先行順序、構造化された推薦理由、版情報、復習・異常系を検証した。対象限定2ファイル30件、`npm run verify`（全14ファイル172件を含む）、build、`git diff --check`に成功し、最終PR headのrun `33717266789`とmain push run `33757559017`も`success`である。KAI-26の受入条件は検証済みだが、Dashboard・実行時フロー接続と固定推薦置換、永続化、同意、評価ログ、研究データ出力、`generatedAt`、`routeId`、全63ノード対応、参加者評価は対象外として未実装である。

### `KAI-15`: 確認テストのノード対応

- 目的: `quiz-{nodeId}` と問題・結果を正規ノードへ接続する。
- 現在の初期仕様: `docs/architecture/quiz-assessment.md`（指導教員承認済み初期仕様）
- KAI-11の反映済み範囲: 問題数、問題形式、採点、合格判定、再受験、不合格時の主推薦、誤答と補助前提ノード、問題集合版、論理データ契約、KAI-12/KAI-15境界。
- 主要判断: MVP 12ノードへ`quiz-{nodeId}`を対応、原則3問、`score >= passScore`、3問中2問以上で合格、MVP正式形式は単一選択と短いコード補完、合格後再受験なし、同一版で`passed=true`維持。
- KAI-15の現在地: `html-010`、`html-021`、`css-011`の3ノード9問と教材案は研究者レビュー済み・予備試行前。3ノード9問の型付きデータ化と構造検証テストは追加済み。D-020で短いコード補完3問の許容解・正規化規則は確定済み。対象3ノードの固有教材は型付きデータへ分離し、`currentNodeId`により`LearningModule`へ接続した。教材、確認テスト、実践課題は同じ正規MVPノードIDを使い、未対応ノードは別教材へフォールバックしない。PR #24は最終head `6d3f6e4cfd270e38526a295208970ea70cb4ecdc`をmerge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`として`main`へ反映し、対象限定10ファイル131件、`npm run verify`の全12ファイル142件、build、`git diff --check`、main push run `33619901600`に成功した。研究者本人は2026-09-02に、同最終headを対象として実ブラウザで通常ボタンのEnter既定動作を確認済みと明示した。この手動確認は明示された範囲に限定する。KAI-15はIn Progressで完了ではない。
- KAI-15の直接の残作業: MVP 12ノード全体の教材整備、予備試行、本実験用教材・問題の最終化を、関連する研究判断と指導教員確認の要否に従って進める。保存、同意、評価ログ、研究データ利用、実行時の復習推薦生成・表示・遷移と永続化はKAI-12 / OQ-009等の別ゲートに従い、独自に補完しない。
- 予備試行準備上の外部依存: KAI-12確定後のKAI-16等による保存・同意・評価ログ実装、および3〜5名程度の予備試行。これらはKAI-15の直接スコープとは区別する。KAI-24の技術的統合検証とKAI-25の対象3ノード実践課題はmain反映・再検証済みであり、KAI-25はDoneである。
- 受入条件: 得点、合否、誤答、対象ノード、問題集合版、受験回数を取得できる。予備試行後に難易度、正答率、識別性、許容解を再確認する。
- 注意: KAI-21以前の固定3問、70%以上表示、固定HTMLクイズは研究仕様として確定したものではない。KAI-21では対象3ノードに限り、型付きデータとKAI-22の`score >= passScore`判定へ接続した。

### `KAI-12` / `KAI-16`: 評価に必要な最小履歴の取得

- 目的: 診断、進捗、テスト、エラー、振り返り、提示ルートのうち評価に必要な項目を分析可能な形式で取得する。
- 前提: 保存項目、保存先、保持期間、研究用仮名ID、仮名化と再識別性確認の扱いが確定していること。
- 注意: Supabase永続化、JSON出力、外部フォーム等の実装方法は目的に応じて選択する。

## 判断が発生した場合

1. 研究者本人または指導教員の承認状態を確認し、未承認の内容は「提案中」「未確定」「要確認」として扱う。
2. 現在の会話、Linear Issue、作業指示で新しい研究判断が明示された場合は、作業完了前に `09-decision-log.md` または対応する正本文書へ反映する。
3. AIが研究者本人や指導教員を決定者として推定してはならない。
4. `09-decision-log.md` に理由・根拠・影響・再検討条件を追記する。
5. `01-confirmed-decisions.md` に現在有効な判断を反映する。
6. `02-open-questions.md` を必要に応じて更新する。
7. 実装影響があれば `06-implementation-status.md` と対象仕様を更新する。
8. 根拠となるGitHubコミット、文書更新日、該当節を記録する。

## 禁止事項

- チャットだけで重要判断を完結させる。
- 固定値が動くことを研究仕様の妥当性とみなす。
- 比較実験なしで固定ルートより有効と断定する。
- 小規模主観評価から長期学習効果を断定する。
- 研究目的に寄与しない技術移行や機能追加を優先する。
- 未確定の合格閾値、再受験規則、保存項目、同意、評価ログ、研究質問をCodexが独自に確定する。
- 予備試行前の9問や教材案を、本実験用の最終確定教材・最終確定問題として扱う。

## 引継ぎ資料だけで開始できる作業範囲

- [確認済み事実] 新規担当者は、本パッケージだけで研究目的、MVP境界、確定事項、未確定事項、次に仕様化すべき論点を把握し、D-020に基づくKAI-22の採点処理、KAI-21のUI接続状態、KAI-23の再受験制御、またはKAI-12/OQ-009の仕様検討を開始できる。コード変更を伴う作業開始には、最新リポジトリの取得と実装状態の再確認が必要である。
- [制約] 実際のアプリ起動、Supabase接続、評価データ取得を伴う作業は、リポジトリ取得、依存関係導入、外部環境への権限確認が必要であり、本パッケージ単独では完結しない。
- [確定事項] 環境情報が不足していることを理由に未確定の研究仕様を実装者が補完してはならない。
