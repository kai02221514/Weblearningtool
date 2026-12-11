# 実装状態

## 提出版の現況（2026-12-08、D-032〜D-036）

照合対象は [main `2ef4727`](https://github.com/kai02221514/Weblearningtool/commit/2ef47270c84186c4cc9b8c46ce6f953eff05cdd3)。D-032のHTML基礎4単元デモと固定順との合成比較、D-033の通常アプリ12単元は、以下の版別の技術検証を参照する。

- [PR #66](https://github.com/kai02221514/Weblearningtool/pull/66) でD-034の本人用記録を反映した。開発モードの通常アプリで `VITE_ENABLE_LOCAL_LEARNING_PROGRESS=1` を指定し、SupabaseのURLを `http://localhost` または `http://127.0.0.1`（任意のポート）に設定すると、有効な認証セッションからローカル実DBへ完了単元と単元ごとの最新の実践チェック結果・振り返りを保存・復元する。4単元の提出版デモでは本人用の学習記録の保存を無効にする。[PR #71](https://github.com/kai02221514/Weblearningtool/pull/71) でCSSの対象宣言間の区切り欠落を本人用実践チェックの記録にも反映した。
- [PR #68](https://github.com/kai02221514/Weblearningtool/pull/68) でD-035の [推薦入力契約](../architecture/route-generation.md#通常アプリの限定推薦入力d-035) を反映した。[PR #69](https://github.com/kai02221514/Weblearningtool/pull/69) と [PR #70](https://github.com/kai02221514/Weblearningtool/pull/70) により、既存の入れ子誤りとCSS宣言間の区切り欠落、単元完了時に確定する選択式振り返りをセッション内で推薦に反映する。通常画面の接続は [App.tsx](../../src/App.tsx) を参照する。本人用に保存した振り返り・SRKチェックは推薦入力に含めない。
- 研究用の同意・評価ログ・エクスポートは未実装。実参加者評価、学習効果、教育上の優位性は未評価。追加教材の研究者内容レビュー、D-034の指導教員確認、履修計画書の変更に伴う学内手続の要否は確認待ち。Linearの現在の状態は [引継ぎ](10-handover.md) を参照する。

## D-036の確認テスト由来の補助復習推薦

[PR #77](https://github.com/kai02221514/Weblearningtool/pull/77)（KAI-52）では、最新の不合格試行と同じ問題集合版の定義に照合し、誤答問題に紐づく前提単元をP4に加える。受験単元自体の主推薦はP3を使用する。ノードごとに理由を統合し、補助理由にはテストID・試行・問題集合版・誤答IDを持たせる。合格後は同じテスト由来の理由を解除し、別の原因はその原因の規則で扱う。誤答と補助理由はセッション内で扱う。

## 提出版の初期状態・振り返りの照合（2026-12-02、PR #67時点）

照合した `main` は [`2958e04b`](https://github.com/kai02221514/Weblearningtool/commit/2958e04b5d2fa6b8328674964048317bca7a3789)。この節は当該SHAでの照合・検証記録である。現況は冒頭を参照する。

| 対象 | 提出版で確認した状態 |
| --- | --- |
| 初期状態と完了表示 | 空の進捗から開始する。前提未達の単元には開始操作を表示せず、4単元デモでは対象外の単元へ進めない。通常画面の目視課題は、ひな形のまま・空白のみの編集では確認を有効にしない。 |
| 保存と失敗時の表示 | 診断の保存に失敗した場合は入力を保持して再試行でき、学習一覧へ遷移しない。ローカル保存を使う場合は単元完了の保存成功後に完了を表示する。振り返り入力は保存に失敗しても画面に残る。セッション内で完了した場合は、その範囲を画面に表示する。 |
| 旧修了画面の仮値 | 旧 `Completion` に固定の学習時間・連続日数を表示するコードは残る。現行の学習一覧に呼び出し操作はなく、通常の単元完了は振り返りの完了表示へ進む。 |
| 入れ子誤り | `html-021` の既存ひな形にある `p` と `strong` の終了タグ交差を「条件を確認」で検出し、`E_HTML_INVALID_NESTING` に対応づける。正規の主推薦先は `html-021`、補助先は `html-040`。4単元デモでは補助先への遷移を出さない。 |
| 入れ子誤りの訂正と再発 | 正しい閉じ順を確認すると該当理由を解除する。タグの閉じ忘れなど判定不能の場合と、同じ未解消誤りの再確認では履歴を変えない。訂正後に再検出した場合は回数と最終発生時刻を更新する。別の原因による復習理由は保持する。 |
| 振り返りと本人用記録 | D-034に従い、目標達成度、つまずきと原因、次の行動計画を任意入力とし、ローカル保存では単元ごとの最新入力を再ログイン後に見返せる。SRKチェックは実践課題で確認した対応済みIDを記録する。保存した振り返りとSRKチェックは推薦の新しい入力に加えない。クイズ試行・コード下書き・推薦用の入れ子誤り履歴はセッション内で扱う。 |

根拠は [D-032・D-034](09-decision-log.md#d-032)、[通常画面と4単元デモの統合テスト](../../src/App.test.tsx)、[合成ケースの検出・解除・再発テスト](../../src/features/route/submissionEvaluation.test.ts)、[PR #65](https://github.com/kai02221514/Weblearningtool/pull/65) と [PR #66](https://github.com/kai02221514/Weblearningtool/pull/66)。参加者データ収集、学習効果、SRKの分類精度は評価していない。他のエラーの詳細契約と、選択式の振り返りを推薦に使う契約はKAI-41に残る。

今回のローカル再検証は `npm run verify`（型検査・lint・21ファイル259テスト・build）が成功。別途、振り返り画面の保存処理へ合成エラーを返す一時テストで、失敗時に完了を表示せず入力を保持し、再試行成功後に完了を表示することを確認した。保存・復元の実DBとブラウザーの確認はPR #66の既存証跡を参照する。

## 論文執筆前の再監査（2026-12-01）

- 通常のMVP学習導線とD-032の4単元デモの両方で、`html-021` の限定的な入れ子誤りを復習推薦に接続する。条件確認で既存の終了タグ交差を検出し、正しい入れ子に直したときに当該理由を解除する。振り返りの内容は引き続きルート生成器の実行時入力へ接続していない。
- 追加7単元の目視課題は、ひな形のまま、空欄、空白のみの変更では完了確認へ進めない。編集後の正しさは引き続きコードとプレビューを見て確認する。
- ローカル実DBでは、完了単元ID、実践課題で最後に確認した対応済みSRK分類ID、単元ごとの振り返り（目標達成度・つまずきと原因・行動計画）を本人の学習記録として復元する。コードとクイズ試行・回答はセッション内に限る。参加者評価と学習効果の測定は未実施。

## MVP 12単元の一貫した学習導線（D-033）

- KAI-15で未整備だった `html-022`、`html-031`、`html-040`、`css-000`、`css-010`、`css-020`、`css-060` に固有教材・各3問・実践課題を追加した。学習一覧に12単元を表示し、前提・完了・復習の操作を用意した。
- Chromeの合成環境で初学者診断から12単元の教材表示、確認テスト、各実践課題、振り返り、全単元完了、完了後の復習を確認した。不合格後の再受験を含む13試行が表示に反映された。従来のHTML基礎4単元デモも再実行した。両確認で外部リクエスト・未捕捉例外は0件だった。
- 新規7単元の実践課題は操作や見た目を目視で確認する。既存5単元は従来の限定自動判定を使う。追加教材・問題・課題の研究者内容レビューは確認待ち。参加者による評価は未実施。

## 提出版の技術検証（D-032、2026-12-01）

- ローカル合成デモの対象は `html-000`、`html-010`、`html-020`、`html-021`。新規2ノードの教材・各3問・実践課題を追加し、前提未達・範囲外の単元の開始を制限する。研究者本人は2026-12-01に提示された追加2単元の内容を確認し、現行内容を採用した。
- 入れ子誤りの発生検出は既存 `html-021` ひな形の `p` と `strong` の終了タグ交差に限定する。訂正は課題の「閉じタグの順序」の判定と共有し、属性付きの正しい入れ子でも該当する復習理由を解除する。閉じ忘れでは解除しない。条件確認時にセッション内で発生・訂正・再発を反映し、同じ未解消状態の再チェックは発生回数を増やさない。正規対応の補助復習先は12ノード生成器に維持する。
- PR #62監査修正後の `npm run verify` は型検査・lint・21ファイル257テスト・buildに成功。12ノード生成器の合成比較5ケースは評価計画の期待値と一致した。確認テストのケースでは、同じD-018採点で1/3の不合格と2/3の合格を生成し、共通の課題進行可否と両方式の推薦先を確認した。再発、同一入力の再現性、別の復習理由の保持も自動確認した。
- Chromeのローカル合成デモでは、診断・前提制限・4ノードの完遂、入れ子誤りに対する推薦、合格済みクイズからの再開、閉じ忘れ時の推薦維持、属性付きの訂正後の推薦解除を確認した。ページの外部通信・未捕捉エラーは0件だった。参加者による評価は実施していない。

- 2026-10-07の確認（KAI-48: 最終予稿・実コード・Linear・既存PR/CIの読み取り照合。アプリ検証のローカル再実行なし）
- 対象: `kai02221514/Weblearningtool`
- GitHub取得時点（2026-07-02）の`main`: `1a8efb5aa28a9ef08042a9e275cc171dccf8b6a2`
- PR #28によるKAI-26完了証跡反映時の`main`: `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`
- KAI-26アプリケーション実装の検証基準コミット: `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`
- KAI-26アプリケーション実装の検証対象: routeGeneratorのmerge commit（PR #27、`main`反映・再検証済み）
- KAI-15対象PR: PR #24（最終head `6d3f6e4cfd270e38526a295208970ea70cb4ecdc`、2026-09-02T10:31:21Zにmerge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`として`main`へ反映）
- KAI-26対象Issue / 実装PR: Linear KAI-26（Done、完了コメント記録済み）/ PR #27（merged、branch `feat/kai-26-route-generator`）
- KAI-26実装検証基準コミット: 最終PR head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`、2026-09-03T12:50:37Zにmerge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`として`main`へ反映
- KAI-26 PR段階CI: workflow `Check`、run `33717266789`、`pull_request`、対象head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`、`success`
- KAI-26 main push CI: workflow `Check`、run `33757559017`、`push`、対象SHA `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`、`success`
- KAI-26完了証跡同期PR: PR #28（merged）。最終head `56ad79d82ff5cc4026dbe0c5519c8299cd041291`を2026-09-03T13:39:07Zにmerge commit `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`として`main`へ反映
- KAI-26完了証跡同期CI: PR head run `33758471060`と、merge commit対象のmain push run `33762334541`はいずれも`success`
- KAI-27対象Issue / 実装PR: Linear KAI-27（Done、完了コメント記録済み）/ PR #30（merged、branch `feat/kai-27-route-generator-dashboard-integration`）
- KAI-27開始base: `c14c36acc192c115690691d496772ebba8afff3e`（PR #29 merge commit）
- KAI-27実装commit: `97a2df0`。監査指摘対応commit: `aafd9b142e13777eae5d48c43e1bdf14a4d4c788`。完了イベント境界の追加対応commit: `ca121d43bfbe58ed5dfcee1f9517e166af658115`。最終head `3e74f087f206fc35948e0756428554349171da68`を2026-09-04T06:11:28Zにmerge commit `101ac22f3cb645aa0727c66a6447aeb97d98accf`として`main`へ反映した。診断・進捗・確認テストに限定したブラウザ内メモリ接続であり、保存・評価ログを含まない
- KAI-27 PR段階CI: workflow `Check`、run `33840997363`、`pull_request`、対象head `3e74f087f206fc35948e0756428554349171da68`、`success`
- KAI-27 main push CI: workflow `Check`、run `33843351139`、`push`、対象SHA `101ac22f3cb645aa0727c66a6447aeb97d98accf`、`success`
- KAI-28対象Issue / 実装PR: Linear KAI-28（Done、完了コメント登録済み）/ PR #34（merged、branch `feat/kai-28-diagnosis-persistence`）。最終head `bfa3e239df6a7b9c00135dde773a0b74f20ad31b`を2026-09-05T16:36:45Zにmerge commit `38782ebb55b0e37f98592d110b26d2afce20dd1d`として`main`へ反映した。K群3項目の本人単位保存・復元、保存成功ゲート、失敗時再試行、版互換性、RLS、認証後UI統合テスト、固定版CLIによる独立workflow `Supabase Diagnosis`を実装し、同一merge commitのローカル環境とmain Actionsで再検証済みである。完了証跡はPR #35で同期済みであり、remote Supabaseへのdeploy・変更は未実施
- KAI-29対象Issue / 実装PR: Linear KAI-29（Done、完了コメント登録済み）/ PR #36（merged、branch `feat/kai-29-learning-flow-ui`）。最終head `8aa559b8f07a4f201cdef6b8a7ace8498cc1dd18`を2026-09-06T08:18:07Zにmerge commit `db6f4dc017ca062db050469e07332a9977c06a4a`として`main`へ反映した
- 追加確認日: 2026-07-05
- KAI-20作業開始時点の`main`: `233f9ac6152bc587643134f67bcfeea50be69d37`
- KAI-21作業開始時点の`main`: `461dea5e7eca532eb077f0998a4b680945ba74c8`
- KAI-24監査指摘追加確認日: 2026-07-13
- KAI-24対象PR: PR #17（2026-07-12T18:22:11Zにmainへマージ済み）
- KAI-24対象base commit: `ee375b4a78915a2e760aaaef5f3c951f0ed390b6`
- KAI-24監査開始時head commit: `dbdf6b67db7933062c82f8cf392303b106997eed`（修正後headと最新CIはPR #17を正とする）
- KAI-24再現可能UIハーネスcommit: `bea03f8`
- KAI-24確認状態: 自動検証とブラウザ手動確認を実施済み。正本文書との内容一致は自動構造確認と9問の手動原文照合を区別して記録する。
- KAI-24 merge commit / main確認SHA: `e947b3ddd62528b915bee11ca2bea89ac4c635b9`
- KAI-24 main CI: workflow `Check`、run `29203744740`、merge commit対象、`success`（2026-07-12T18:22:13Z〜18:22:44Z）
- KAI-24 main確認結果: Node v20.17.0 / npm 11.4.2で`npm ci`、対象限定5テスト、typecheck、lint、全104テスト、build、verify、`git diff --check`に成功。`npm ci`ではNode engine警告とRecharts 2系deprecated警告が発生したが、後続検証は成功した。
- KAI-14実装確認日: 2026-07-14
- KAI-14確認状態: 14エラーを初回MVP 8件とMVP外6件へ型付きデータで区分し、実行可能な参照整合性をVitestで検証する。
- KAI-25作業開始日: 2026-07-15
- KAI-25作業開始時点の`main`: `1b99f49fb8d8377cc951de363d58589ad21463cc`
- KAI-25対象PR: PR #22（merge commit `b134f8c6fe2612821fd2285899711806724fb27e`でmain反映済み）
- KAI-25 main CI: workflow `Check`、push run `29354376730`、job `check`、`success`
- KAI-25確認状態: Linear上Done。`html-010`、`html-021`、`css-011`のノード固有実践課題を型付き定義へ分離し、限定自動判定と表示確認を区別する実装はmain上で再検証済みである。2026-10-21にD-027で自動判定範囲を確定したが、12ノード全体への接続実装・検証は未完了である。

[注意] `1a8efb5aa28a9ef08042a9e275cc171dccf8b6a2`および`0f09e5b9f7ba500eaa2a2a8e33252c03d59410d4`は2026-07-02監査時点の旧スナップショットである。以下は2026-07-03に最新`main`を再確認した結果を含む。

## 実施前状態と最終予稿の対照（2026-10-07、KAI-48）

2026-10-07当時の照合対象は `main` の `d3f2bf56326bfa3cd5411b27bfbacf0efcba9d87`。以下のカタログ、ルート入力、再ログイン復元、Issue状態はその時点の照合記録である。現在の提出版は冒頭を参照する。原稿の来歴・SHA256は [研究概要](00-research-overview.md) に記録する。

| 最終予稿・比較対象 | 現行コード・実証跡との照合 | 正本の修正・残余Issue |
| --- | --- | --- |
| §2.1/2.2: MVP 12単元の技術検証 | D-016/D-017/D-021、`MVP_NODE_IDS`と純粋生成器が対象。教材完成数とは別 | 12ノードMVPを維持。比較・対象者はOQ-002/003、KAI-38で判断 |
| §4.1: 通常画面は診断・進捗・確認テストのみ接続 | [routeRuntime.ts](../../src/features/route/routeRuntime.ts)の`generate`は`errorHistory: []`、`reflections: []`を毎回渡す。生成器が5入力を処理できることと通常画面の接続は別 | 未接続表記を維持。KAI-26/27/36はDone。残余はKAI-41の判断後にKAI-43/44 |
| §4.2: 3単元の教材→確認テスト→実践→振り返り→完了 | 下表の3カタログと [App.tsx](../../src/App.tsx)の遷移が対応。振り返り内容は`progress.reflections`に保持するが、ルートへはノード完了だけを反映 | KAI-15はIn Progress。画面接続と振り返り内容のルート入力を区別 |
| §5: 残る9単元の教材・問題は未整備 | 下表の9ノードには対象教材・クイズ・実践課題カタログの定義がない。`html-000`の通常導線は未対応表示で止まる | KAI-42で前提・復習先まで整備。限定試行の採否はKAI-38、MVP 12ノード仕様は維持 |
| §4.2: 診断3項目の保存・再ログイン復元 | [auth.ts](../../src/utils/auth.ts)の診断API、[SignupSurvey.tsx](../../src/components/SignupSurvey.tsx)の保存成功ゲート、Appの`resolveDiagnosis`。KAI-28/34はDone | 05のD-022「実装前」とTask A開始前表記を実装・合成検証済みへ同期。参加者データ収集は未許可 |
| §5: 診断以外の学習情報の再ログイン復元は未完了 | Appの`handleReturnToLogin`は進捗・試行履歴・ルート状態を初期化。通常運用の表示名は別契約として保存済み | KAI-16はBacklog。研究用の保存・同意・ログ・exportはKAI-12残余確定後。表示名を学習履歴・研究用IDと混同しない |
| §4.3: 24件の自動テスト | 原稿内の当時の限定検証。現在mainの既存Checkは20ファイル248件。対象・時点が異なる | 提出原稿は変更しない。下記CIを現在の実装集合の過去証跡として参照し、今回再実行とはしない |
| §5: 参加者評価未実施・今後の条件整備 | D-021の主張境界、OQ-002/003/007/008/009、KAI-37〜47の未完了条件と一致 | 05と10へ開始条件・依存を同期。学習効果・納得感・固定ルートへの優位性は未実証 |
| Linearの旧PR #19 Draft・プロフィール未実装 | KAI-12/16の2026-10-01追記が現況。PR #19はmerged、型付き表示名はKAI-32〜34完了。旧5項目は撤去・非移行 | 過去記録は保持し、10とデータ管理文書の現在状態を同期。KAI-12はIn Review、KAI-16はBacklog |
| KAI-13の旧「基盤不足」 | packageの検証scripts、2 workflowと実CIが存在 | 基盤の存在とIssue全体の充足を区別し、充足監査・Done判定をKAI-13へ残す |

### 当時のカタログ対応範囲と保存境界

| 対象ノード | 教材 | クイズ | 実践課題 | 状態・制約 |
| --- | --- | --- | --- | --- |
| `html-010`、`html-021`、`css-011` | 3ノード分あり | 各3問、計9問、各`quiz-{nodeId}/v0.2` | 3ノード固有の定義あり | 予備試行前。限定自動判定と表示確認を併用。本評価版の最終化・参加者による内容評価は未完了 |
| `html-000`、`html-020`、`html-022`、`html-031`、`html-040`、`css-000`、`css-010`、`css-020`、`css-060` | 対象定義なし | 対象定義なし | 対象定義なし | ノードメタデータ・前提関係の存在は教材完成を意味しない |

根拠: [MVP集合](../../src/domain/mvpScope.ts)、[教材カタログ](../../src/features/material/pilotMaterials.ts)、[クイズカタログ](../../src/features/quiz/quizCatalog.ts)、[実践課題カタログ](../../src/features/practice/pilotPracticeChallenges.ts)。D-018の3問・2/3合格とD-020の既存3問題の許容解を維持し、新問題への採否を行っていない。

- **保存済みの範囲**: D-022の診断K群3項目・版・完了/更新日時は`public.user_diagnoses`、D-023の通常運用表示名は`public.profiles`、認証情報はAuthが扱う。[通常API](../../supabase/functions/make-server-f3d88633/index.ts)とKAI-28/32〜34の検証証跡が根拠であり、KAI-48でremoteの現在設定を再検査したものではない。
- **セッション内の範囲**: Quizへの再表示ではAppから試行履歴を渡す。試行履歴とコードの下書きは再ログイン後には復元しない。ローカルに保存したSRKチェックと振り返りは本人の見返し用で、ルート入力へ追加していない。
- **未確定・未実装の範囲**: 上記以外の学習情報、同意・評価ログ・研究者用取得/削除/export、保持・撤回等はKAI-12/KAI-16の残余。リロード時の認証session自動復元と、明示的再ログイン時の診断復元を区別する。

### 2026-10-07時点のPR・CI・Issue状態

2026-10-07にGitHubとLinearを再取得した。PR [#52](https://github.com/kai02221514/Weblearningtool/pull/52)、[#51](https://github.com/kai02221514/Weblearningtool/pull/51)、[#53](https://github.com/kai02221514/Weblearningtool/pull/53)はすべてmerged、KAI-36はDoneである。#51/#52の固定head・mergeと検証履歴は次節に保全する。

- PR #53: final head `11860cb10ad04f29255419156abfcee65054089b`、base `main`、2026-10-01T06:57:21Zにmerge `d3f2bf56326bfa3cd5411b27bfbacf0efcba9d87`。PR段階の[Check 36827107667](https://github.com/kai02221514/Weblearningtool/actions/runs/36827107667)・[Supabase Diagnosis 36827107727](https://github.com/kai02221514/Weblearningtool/actions/runs/36827107727)はsuccess。PR段階を実mainの検証と同一視しない。
- 同mergeのmain [Check 36827572360](https://github.com/kai02221514/Weblearningtool/actions/runs/36827572360)は2026-10-01のpush、success。ログのcheckout SHAと20ファイル248テスト成功を再確認した。このSHAのSupabase Diagnosis runは今回の一覧取得では確認されず、先行する統合main `908f7b7`の手動runとは分ける。
- KAI-26/27/28/34/36はDone、KAI-35はCanceled。KAI-35の終了は元受入条件達成・警告解消を意味せず、D-024の再判断ゲートはKAI-45へ接続する。
- [package.json](../../package.json)には`typecheck`、`lint`、`test`、`build`、`check`、`verify`、診断/profile API検証がある。`verify`→`check`→型検査・lint・test・buildの構成を確認した。[Check](../../.github/workflows/check.yml)はPR/main push/手動、[Supabase Diagnosis](../../.github/workflows/supabase-diagnosis.yml)はPR/手動でlocal DB/APIを検証する。KAI-13はBacklogのままで、受入条件全体の充足監査、CI必須化の判断、Done化は今回行わない。
- 今回は文書だけの変更のため、専用Skill §8とGit/Codex運用文書に従い、ローカルの`npm run verify`、DB/API・ブラウザ検証は省略する。Markdown専用の検証scriptはpackageにない。差分検査、リンク・Issue ID・時点表記、原本保全を確認し、PRへ証跡を残す。

## KAI-36・PR #51の統合状態（2026-10-01）

この節のKAI-36に関する「完了文書の監査・反映待ち」「In Review」および対応する次作業は、PR #53作成時点（2026-10-01）の記録です。文書のmain反映後のCI結果と最終完了状態は、[PR #53](https://github.com/kai02221514/Weblearningtool/pull/53)および[Linear KAI-36](https://linear.app/kai02221514/issue/KAI-36/)の最新完了記録を参照してください。

- 状態: [コードmain反映・統合検証済み／完了文書の監査・反映待ち] [PR #52](https://github.com/kai02221514/Weblearningtool/pull/52)で補助エラー復習欠落を修正し、続いて[PR #51](https://github.com/kai02221514/Weblearningtool/pull/51)の説明・書式・集合処理整理を統合した。検証基準mainは`908f7b76598414cf4236f44eaa52728823cae8ff`。本節を含む文書更新は別Draft PRで監査し、文書main反映後に[KAI-36](https://linear.app/kai02221514/issue/KAI-36/)のDone判定を行う。それまではIn Reviewを維持する。
- 契約: §9に従い、未解消エラーの主・補助参照先を完了・習得仮定にかかわらず候補化し、`ERROR_REMEDIATION`と`REVIEW`の根拠を保持する。§4.2の習得仮定反証は主推薦エラー・確認テスト不合格だけに限定し、補助エラーだけでは前提充足を取り消さない。

### マージ・競合解消の固定参照

| 対象 | head | base | merge commit / mergedAt（UTC） |
| --- | --- | --- | --- |
| PR #52 | `1ca59a00cee1d555961d9278b1d91cb34ef2bbaf`（開始時から不変） | `37820b66f951b0887f21d3a4525b53ee8e9f2ef9` | `dbb8a3b2704764929eca8c4b87419150a6e74b1e` / 2026-10-01T06:12:24Z |
| PR #51 | 旧`20653a4a7a3d22bbfe441ca076135c3fccd0ade7` → 更新`a7f809a5cc3b7a0d1fb408ea6ed89692c34cfaa2` | 旧`37820b66f951b0887f21d3a4525b53ee8e9f2ef9` → 更新`dbb8a3b2704764929eca8c4b87419150a6e74b1e` | `908f7b76598414cf4236f44eaa52728823cae8ff` / 2026-10-01T06:21:39Z |

- 競合解消commit `a7f809a5cc3b7a0d1fb408ea6ed89692c34cfaa2`は旧PR #51 headを第1親、PR #52反映後mainを第2親に持つ通常merge commitである。`routeGenerator.ts`の候補採用とREVIEW原因判定、`routeGenerator.test.ts`のKAI-36群挿入とP1〜P6拡張を意味単位で統合した。旧説明2箇所を現挙動へ直し、他3ファイルとSet整理を保持した。テスト削除・skip・期待値弱化はない。
- 最新baseに対するPR #51差分は従来と同じ`src/domain/`内5ファイル（781行追加・521行削除）。元baseから両PRを含むmainまでは7ファイル（1078行追加・554行削除）。4ファイルはコメント・書式・式の括弧を除く構文がPR #52反映後mainと一致し、`routeGenerator.ts`も監査した3つのSet構築・反証処理以外は一致する。

### 検証結果とCIの対象

- 更新PR #51 headと統合mainのそれぞれで、`npm run test -- src/domain/routeGeneration.test.ts src/domain/routeGenerator.test.ts`は2 files / 46 tests成功、`npm run verify`はtypecheck・lint・20 files / 248 tests・build（1726 modules）成功。各コマンド終了0。`git diff --check`、staged差分検査、統合mainと元baseの差分検査も終了0。Node v20.17.0 / npm 11.4.2、lockfile変更なし。
- ケースA/B、解消・再発、別エラーの残存、エラー／不合格の独立解除、補助だけでは仮定を反証しない境界、P1〜P6のuncompleted／completed／assumed、同点処理、前提先行、理由併合、重複排除、決定性、入力不変、版情報のアサーションを保持した。ケースBは公開入力の合成境界例であり、通常診断の習得仮定対象html-000を拡張しない。テスト名と契約の対応はPR #52本文、統合差分はPR #51本文を参照する。

| 段階 / workflow | run | event | head_sha | 実checkout SHA | 結果 |
| --- | --- | --- | --- | --- | --- |
| PR #52 / Check | [36821913598](https://github.com/kai02221514/Weblearningtool/actions/runs/36821913598) | pull_request | `1ca59a00cee1d555961d9278b1d91cb34ef2bbaf` | `d4d14942d69c6e298a55483b42e65710a64e8525` | success |
| PR #52 / Supabase Diagnosis | [36821913553](https://github.com/kai02221514/Weblearningtool/actions/runs/36821913553) | pull_request | `1ca59a00cee1d555961d9278b1d91cb34ef2bbaf` | `d4d14942d69c6e298a55483b42e65710a64e8525` | success |
| #52反映main / Check | [36823549916](https://github.com/kai02221514/Weblearningtool/actions/runs/36823549916) | push | `dbb8a3b2704764929eca8c4b87419150a6e74b1e` | `dbb8a3b2704764929eca8c4b87419150a6e74b1e` | success |
| 更新PR #51 / Check | [36823944491](https://github.com/kai02221514/Weblearningtool/actions/runs/36823944491) | pull_request | `a7f809a5cc3b7a0d1fb408ea6ed89692c34cfaa2` | `2627c7d592259995244d6c35df343ff7605d092a` | success |
| 更新PR #51 / Supabase Diagnosis | [36823944380](https://github.com/kai02221514/Weblearningtool/actions/runs/36823944380) | pull_request | `a7f809a5cc3b7a0d1fb408ea6ed89692c34cfaa2` | `2627c7d592259995244d6c35df343ff7605d092a` | success |
| 統合main / Check | [36824363429](https://github.com/kai02221514/Weblearningtool/actions/runs/36824363429) | push | `908f7b76598414cf4236f44eaa52728823cae8ff` | `908f7b76598414cf4236f44eaa52728823cae8ff` | success |
| 統合main / Supabase Diagnosis | [36824403211](https://github.com/kai02221514/Weblearningtool/actions/runs/36824403211) | workflow_dispatch | `908f7b76598414cf4236f44eaa52728823cae8ff` | `908f7b76598414cf4236f44eaa52728823cae8ff` | success |

PR CIはmerge-refの検証であり、実mainと区別する。`Supabase Diagnosis`はmain pushを起動条件に持たないため、mainへ手動実行した。DB/APIはworkflow内のローカル環境と合成データだけを使用し、remoteへ接続・変更していない。統合mainのDBは3 files / 95 tests、DB lint、合成A/Bの診断・profile API、環境停止まで全step成功した。

- 過去証跡: PR #52作成時は、base `37820b66f951b0887f21d3a4525b53ee8e9f2ef9`の実装にケースA/Bを追加して2件失敗・既存30件成功を確認し、修正後46件成功を確認した。今回の開始時にhead・base不変と両PR CIの証跡を照合したため、#52単独の同じローカル検証は再実行していない。PR #51旧headの30件／232件と旧CI成功は履歴であり、統合後の証拠へ流用しない。
- 残作業・境界: 完了文書Draftの監査・main反映とKAI-36のDone判定。#52マージ直後に連携でDoneへ自動遷移したため、計画に従ってIn Reviewへ戻した。KAI-26等の既存完了状態は変更しない。元チェックアウトは追跡205・未追跡発表資料79の計284ファイルの一覧・SHA-256、branch・HEAD・statusが開始時と一致した。隔離cloneで作業した。新規研究判断がないためDecision Log・研究仕様・版番号は変更しない。UI、保存・同意・評価ログ、参加者評価、remote変更・deploy、依存更新・資料整理は対象外。学習効果・教育的妥当性・固定ルートへの優位性は実証していない。
- ロールバック（未実施）: 別作業ブランチ・別PRで`git revert -m 1 908f7b76598414cf4236f44eaa52728823cae8ff`を行えば、PR #51だけを戻してKAI-36修正を残せる。#52も戻す場合は続けて`git revert -m 1 dbb8a3b2704764929eca8c4b87419150a6e74b1e`を行い、既知の補助復習欠落が再導入されることを明記して再検証する。mainへの直接変更、履歴書換え、資料削除は行わない。

## 技術構成の区分

|区分|構成|状態|
|---|---|---|
|現在のフロントエンド|Vite 6 + React 18 + TypeScript/TSX|[確認済み事実]|
|現在の認証・データ関連|Supabaseを利用する認証処理コード・型付き表示名と診断の保存用エンドポイント|[部分実装／local・remote合成データ検証済み] KAI-34で指定remoteへprofilesとuser_diagnosesを適用し、本人・他人・未認証境界、再ログイン復元、失敗境界、cleanupを確認済み。参加者データ利用や研究上の有効性は未確認|
|現在のAPI関連|Hono依存関係およびSupabase Functions配下のサーバーコードあり|[部分実装／local・remote合成データ検証済み] KAI-34で監査済みFunctionをversion 5としてdeployし、legacy `/profile` 404と内部Bearer認証を確認済み。`verify_jwt=false`は維持|
|履修計画書上の構想|Next.js + Deno/Hono + Supabase|[確認済み事実] 旧計画または将来構想|
|全面移行|Next.jsへの移行|[確定事項] 現行MVP対象外|

## コード存在確認済み

以下はコードまたは静的データの存在を確認した項目であり、すべての動作検証が完了したことを意味しない。

- 認証、初期アンケート、チュートリアル、ダッシュボード、教材、確認テスト、実践課題、振り返り、修了画面のコンポーネント
- HTML 32件、CSS 31件の静的学習ノード候補
- MVP 12ノードの単一定義 `MVP_NODE_IDS` と絞込処理
- 正規MVP前提関係
- SRK区分と初回MVP適用範囲を含むエラーマッピングデータ
- MVP 8エラーの正規ノード参照と、MVP外6エラーの実行可能参照からの明示的除外
- エラーID集合、MVP区分、MVPノード参照、MVP外除外理由、ランタイム取得境界の参照整合性テスト
- `route-spec/1.1`の入出力型、1〜12だけを表現する`MaxRecommendations`、開始ノード決定、MVPルートカタログ境界
- 診断、進捗、確認テスト、エラー、振り返りを統合するUI非依存の純粋な`routeGenerator`
- 診断K群3項目、完了・仮定・進行中状態、確定済み`QuizAttemptResult`を`RouteGenerationInput`へ変換するUI非依存の実行時adapter
- `routeGenerator`の生成順を維持した上位3件と、構造化理由・evidence・status・warningsのDashboard表示
- 実際のDashboardコンポーネントを描画する自動テストと、認証・保存・外部通信を使わないKAI-27専用手動確認ハーネス
- 6段階優先順位、決定的同点処理、再帰的前提挿入・トポロジカル順序、復習解除、入力警告、カタログ異常停止の単体テスト
- 初期アンケートのスコアリングとレベル判定
- 予備試行用3ノードのノード別確認テスト表示と採点接続
- 予備試行用3ノード9問の型付きクイズカタログ（`src/features/quiz/`）
- 予備試行用クイズカタログの構造検証テスト
- 予備試行用3ノード9問を対象にしたUI非依存の採点・許容解正規化純粋関数
- 予備試行用3ノード（`html-010`、`html-021`、`css-011`）のQuiz UI接続
- 予備試行用3ノードの研究者レビュー済み・予備試行前教材案を保持する型付き教材カタログとresolver（`src/features/material/`）
- `LearningModule`の対象3ノード別教材表示、および未対応ノードで別教材へフォールバックせず完了導線を出さない表示
- 予備試行用3ノードのノード固有実践課題、初期コード、学習目標、完了条件、許容条件、想定エラー対応（`src/features/practice/`）
- 対象3ノードの実践課題UI接続と、未対応ノードで汎用課題へフォールバックしない表示
- 実践課題カタログ、確認テスト参照、MVPエラーマッピング、限定判定の自動テスト
- 簡易文字列・正規表現ベースの一部エラー検出
- `practice-profile-card` のメタデータ
- 振り返り入力と簡易推薦文
- Supabaseを利用するサインアップ・サインイン処理のコード
- Supabase Edge Function `make-server-f3d88633` の標準配置（`supabase/functions/make-server-f3d88633`）

## 部分実装

- 推奨ノード表示: [実装済み／main反映・自動描画検証済み／専用ハーネス手動確認済み] KAI-27 / PR #30で固定`recommendedStartNodeIds`を推薦元から除去し、`routeGenerator`が返す生成順の上位3件をDashboardへ表示する。実Dashboardのサーバー描画テストで、各候補の順序、ノード名、決定的な日本語理由、`reasonCode`、`evidence.kind`、`evidence.refId`と、`active`、`completed`、`insufficient-input`、`error`、warningsの表示境界を確認した。KAI-27専用ハーネスでも同じ表示境界をローカルブラウザで確認した。認証後の本番相当フローは未確認である。
- ルート生成: [実装済み／main反映・検証済み] KAI-26 / PR #27で、MVP 12ノード限定・UI非依存の純粋な`routeGenerator`、順序、P1〜P6、決定的同点処理、前提補完、理由情報、版管理、異常系を実装した。KAI-27 / PR #30では、その生成器を診断確定・再回答、ノード完了、確認テスト結果確定のメモリ内イベントへ接続し、`main`へ反映した。
- エラー検出: 8エラー中、閉じタグ、入れ子、必須属性、見出し、CSS構文の一部を検出。セレクタ不一致、ボックスモデル、リソースパスは未実装。
- エラーマッピング: MVP 8エラーは正規MVPノードだけを実行可能な`nodeRefs`として保持する。MVP外6エラーは将来候補として定義を保持するが、`nodeRefs`を空配列とし、初回MVP対象外理由を必須化した。ランタイムのMVP推薦取得関数はMVP外エラーを返さない。これは新規エラー検出の実装を意味しない。
- 進捗: [実装済み／main反映・自動検証済み] KAI-27でルートへ影響する初期デモ値を除去し、空の`completedNodeIds`・`assumedNodeIds`と`inProgressNodeId: null`で開始する。未完了ノードの完了は完了集合を重複なく更新して再生成する。完了済みノードを再開していない単純な重複完了通知は同一state・同一生成結果を返す一方、完了済みノードを復習として再開した後の完了は完了集合を重複させず`inProgressNodeId`を`null`へ戻して決定的に再生成する。学習開始は進行中状態だけを更新し、それ自体やDashboard表示だけでは再生成しない。KAI-27の反映時点では進捗はブラウザーのメモリ内だけで扱った。D-034反映後は冒頭のローカル保存条件を満たす場合に完了単元IDを保存・復元する。進行中の単元、クイズ試行・コード下書き、推薦用のエラー履歴・振り返り選択は引き続きセッション内で扱う。
- 診断: [KAI-28 / PR #34でmain反映・再検証済み] 認証後は診断状態解決中を経由し、互換な`diagnosis-k/v1`の完了済みrecordだけをK群3項目として`applyDiagnosis`へ復元する。recordなし・欠損・未知値・非互換版はSurveyへ誘導し、通信障害は再試行画面へ分離する。Surveyは未経験回答時もK群3項目を必須表示し、K群だけの保存成功後にDashboardへ進む。保存失敗時は回答を保持して再送できる。S群・A群、`level`、`levelScore`は診断API payloadへ含めない
- 確認テスト入力: [実装済み／main反映・自動検証済み] `QuizAttemptResult`を親のメモリへ通知し、確定済みの`quizId`、`nodeId`、`passed`、0〜100点、`attemptNumber`、`submittedAt`を`QuizResult`へ変換する。親側で合否や試行番号を推測しない。同一`attemptId`通知を重複反映せず、不合格確定時に再生成し、後続の合格試行で最新結果に基づき不合格由来の推薦を解除する。
- 表示名profile: [KAI-32・KAI-33でmain反映／KAI-34 remote合成検証済み] 型付き`public.profiles.display_name`を正本とするsignup/signin/read/update、本人限定アクセス、Auth user削除連動を実装した。KAI-34で指定remoteへ適用し、本人成功、他人拒否、未認証拒否、再ログイン復元、profile失敗境界、cleanupを確認した。5項目は採用・移行していない。
- Supabase接続: 旧Project Reference IDがフロントエンド設定に残っていたため、現在の接続先は `VITE_SUPABASE_URL` と `VITE_SUPABASE_PUBLISHABLE_KEY` で指定する構成へ変更した。Publishable keyは `apikey` ヘッダーで送信し、ユーザーJWTのみ `Authorization: Bearer` で送信する。Supabaseプロジェクトへの接続先修正は完了し、サインインの実環境成功を確認済みである。
- Edge Function: 旧 `src/supabase/functions/server` 配置から `supabase/functions/make-server-f3d88633` へ移行した。KAI-28 / PR #34でBearer tokenを`auth.getUser`により明示検証し、user-scoped clientでRLSを通す`GET /diagnosis`と`PUT /diagnosis`を追加した。KAI-33 / PR #45でlegacy `/profile`とservice-role KV helperを撤去し、KAI-34で指定remoteへversion 5 / artifact SHA-256 `caec2a968e3899ce06fb482af6f43bd824ec93877afac574c5c2213395be7c77`としてdeployした。`verify_jwt=false`を維持し、保護APIの内部Bearer認証境界を合成データで確認済みである
- サインアップ後セッション: `admin.createUser` はセッションを返さないため、サインアップ成功後は未認証のままアンケートへ進めず、ログイン画面へ戻してログインを促す。
- 予備試行用確認テストデータ: `html-010`、`html-021`、`css-011` の3ノード9問を `src/features/quiz/` 配下の型付きデータへ変換し、ID、版、形式、出典参照、参照整合性の構造検証テストを追加した。
- KAI-22採点・正規化: `src/features/quiz/grading.ts` に、短いコード補完回答の正規化、単一問題の採点、クイズ全体の採点、提出入力の実装上の検証を行う純粋関数を追加した。実行時のコード補完判定は各問題の`acceptedAnswers`と`answerNormalization`を使用し、`researchMetadata.acceptedAnswerDecision`は説明・追跡情報として扱う。
- KAI-21 Quiz UI接続: `src/components/Quiz.tsx` は `progress.currentNodeId` から渡されたノードIDを使い、`src/features/quiz/` の型付きクイズカタログを表示する。回答はquestionId単位で保持し、単一選択はchoice ID、短いコード補完は文字列として `QuizSubmission` へ変換したうえで、KAI-22の `gradeQuizSubmission` へ採点を委譲する。未対応ノードは固定問題へフォールバックせず、未対応状態を表示する。
- KAI-24統合検証: `src/features/quiz/pilotQuizIntegration.test.ts` に、対象3ノードについてUI回答状態、提出変換、採点、D-020境界値、試行追加、再受験可否、合格後試行拒否を横断する統合テストを追加した。これは検証証跡であり、問題内容、許容解、合格基準、再受験規則、保存仕様は変更していない。
- KAI-25実践課題: `src/features/practice/`に対象3ノード固有の課題定義とUI非依存の限定判定関数を追加した。課題は研究者レビュー済みの`docs/content/pilot-material-draft.md`と対象9問の概念・用語の範囲内に限定する。見た目・意味の妥当性は表示確認とし、AI評価や高精度HTML/CSS解析は行わない。想定エラーはKAI-14の既存MVP 8件・MVP外6件の境界を再利用し、対応IDがないDOCTYPE等の配置誤りは新規IDを作らず`unsupported`として保持する。
- KAI-15教材接続: `docs/content/pilot-material-draft.md`の対象3ノード教材案を`src/features/material/`の型付きデータへ分離し、`currentNodeId`から`LearningModule`へ接続した。教材、確認テスト、実践課題は同じ正規MVPノードIDを使用する。未対応ノードは固定HTML教材や別ノード教材へフォールバックせず、学習完了コールバックを実行できない。`App`ではノードIDを`LearningModule`のkeyに使い、ノード切替時にフェーズ、タブ、スライド位置を初期化する。原稿参照元、原稿節、レビュー状態、状態注記は型付き教材データに追跡情報として保持するが、通常の学習画面には表示しない。PR #24をmerge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`として`main`へ反映し、同一SHAで再検証済みである。対象は予備試行用3ノードに限定され、教材の指導教員承認、本実験用教材の最終確定、予備試行実施を意味しない。

## 過去の手動確認（2026-07-03）

[履歴] この節は2026-07-03時点の確認結果であり、現在状態ではない。KAI-26 / PR #27とKAI-27 / PR #30反映後の現在状態は、前節「部分実装」と後節「検証状態」を参照する。

### 認証状態

- [確認済み事実] Supabaseプロジェクトへの接続先修正が完了した。
- [確認済み事実] Edge Functionがデプロイされ、`/health`と認証APIへ到達できる状態になった。
- [確認済み事実] サインインが実環境で成功した。
- [確認済み事実] 認証後にDashboardへ到達できた。
- [未確認] 認証状態のリロード後復元は確認していない。現行コード上もReact state中心であり、完成済みとは扱わない。
- [未確認] プロフィール保存は、実際の保存成功を確認していない。`saveProfile`と`/profile`は存在するが、初期アンケート完了フローからの確実な接続は確認できていない。

### 当時のDashboard手動確認

- [確認済み事実] Dashboard上で「開発中の固定ルート」が表示された。
- [確認済み事実] 「診断結果に基づく個別ルート生成は未実装」と表示された。
- [確認済み事実] 固定ルートの開始ノードへ遷移できた。
- [確認済み事実] `recommendedStartNodeIds`は固定値であり、現状は`html-010`を使用している。
- [当時の確認済み事実] P-02は固定推薦を診断結果から算出済みと誤認させない表示是正の手動確認まで完了した。
- [当時の注意] この時点では個別ルート生成機能が完成していなかった。

### 当時のアンケート未経由問題

#### 確認済み事実

- サインイン成功後は、初期アンケート完了状態を確認せずDashboardへ直接遷移する。
- 診断回答が未保存または未確認でも固定ルートを開始できる。
- 当時のDashboard推薦は固定値であり、診断結果には依存していなかった。

#### 未実装

- 初期アンケート完了状態の保存。
- アンケート完了状態の復元。
- 未回答ユーザーをアンケートへ誘導する制御。
- 診断未回答時の開始ルート規則。
- 診断回答とユーザープロファイル保存の確実な接続。
- 診断結果とルート生成の接続。

#### 影響

- OQ-004の開始ノード規則を実装する前提が不足している。
- 将来の個別ルート生成では、診断未回答ユーザーの扱いを定義する必要がある。
- 現行動作を研究仕様として確定してはならない。

## 過去の未実装一覧（D-032〜D-035適用前）

以下は当時の3単元構成を基準とする記録である。現況は冒頭を参照する。

- MVP 12ノード全体の固有教材UI接続（KAI-15のPR #24では予備試行対象3ノードだけを扱う）
- MVP 12ノード全体のノード対応済み確認テストデータ `quiz-{nodeId}`（予備試行用3ノード9問の型付きデータ化のみ追加済み）
- MVP 12ノード全体の再受験処理・試行履歴管理（KAI-23で予備試行用3ノードのメモリ内制御のみ追加済み）
- MVP 12ノード全体の実践課題（KAI-25は予備試行対象3ノードだけを扱う）
- 学習進捗、テスト、実践、エラー、振り返り、ルート履歴の永続化・復元
- サインアップ後の自動セッション作成
- ページ更新時の認証セッション復元
- 評価用事前・事後アンケートまたは外部フォームとの運用接続
- 評価に必要なログ取得・分析可能形式での出力
- 比較条件を含む評価フロー
- 実践課題エラー履歴と正規`struggledNodeIds`による振り返りの実行時接続
- `routeGenerator`入力・出力の永続化と評価ログを含む統合テスト
- 参加者による利用評価

[注意] D-023で不採用となった`profile:{id}`のage、occupation、pace、level、levelScoreは未実装一覧へ含めない。これらの必要性と保存先は未確定であり、将来実装すべき確定仕様ではない。表示名は型付き`public.profiles.display_name`、診断K群3項目は`public.user_diagnoses`を使用する。

## モック・研究上の注意

- 画面が存在しても、正規データと研究仕様へ接続されていない場合は「実装済み」とみなさない。
- [過去の実装状態] KAI-27以前のデモ進捗・固定推薦はモックまたは仮実装だった。
- [現在状態] KAI-27 / PR #30でルートへ影響するデモ進捗を除去し、ブラウザ内メモリの進捗を接続した。Dashboardの推薦元も固定値から`routeGenerator`の生成順上位3件へ置換済みである。
- 型付きクイズカタログ、UI非依存の採点・正規化関数、KAI-21のQuiz UI接続、KAI-23のメモリ内再受験制御が存在しても、永続的な受験履歴保存、同意、評価ログ、予備試行はまだ完了していない。
- [過去の表示是正] P-02対応では、当時のDashboard上の固定推薦を明示し、診断結果から算出済みと誤認させる文言を修正した。この表示是正自体は個別ルート生成機能の実装ではなく、後続のKAI-26 / PR #27とKAI-27 / PR #30で生成器実装と限定的なメモリ内UI接続を別段階として完了した。
- 簡易エラー検出を汎用HTML/CSS解析器として説明しない。
- KAI-25の課題完了は、対象構造の限定自動判定合格に加えて、既存の全`display-only`条件を学習者がプレビューで目視し明示確認した場合にだけ可能とする。表示確認を自動判定済みと扱わない。OQ-007は後続のD-027で解消したが、KAI-25の既存実装だけで12ノード全体または本実験用課題が完成したとは扱わない。

## 検証状態

- コード状態の最新対象コミット: `db6f4dc017ca062db050469e07332a9977c06a4a`（KAI-29 / PR #36のmerge commit、main反映・確認済み）
- KAI-26アプリケーション実装の検証済み`main`: `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`
- KAI-27限定的Dashboard接続の検証済み`main`: `101ac22f3cb645aa0727c66a6447aeb97d98accf`
- `npm run build`: [確認済み] 2026-07-02、Supabase接続復旧後に成功（Vite CJS deprecation warningあり）
- Supabase Edge Function deploy: [確認済み] `make-server-f3d88633`が対象プロジェクトでACTIVEとして確認済み
- Health endpoint: [確認済み] `https://znfwkrhquegvlcmugkoe.supabase.co/functions/v1/make-server-f3d88633/health` がHTTP 200を返すことを確認済み
- OPTIONS: [確認済み] `make-server-f3d88633`へのOPTIONSがHTTP 204を返すことを確認済み
- サインアップ・サインイン: [部分確認済み] サインイン成功を実環境で確認済み。サインアップ成功は今回の手動確認対象としては明記しない
- 2026-07-03のDashboard手動確認（過去時点）: [確認済み] 認証後にDashboardへ到達し、当時の固定ルート表示と個別ルート生成未実装表示を確認済み
- 2026-07-03の固定ルート遷移（過去時点）: [確認済み] 当時の固定ルートの開始ノードへ遷移できることを確認済み
- 2026-07-03のアンケート未経由（過去時点）: [確認済み] サインイン成功後、初期アンケート完了状態を確認せずDashboardへ直接遷移することを確認済み
- 自動テスト: [部分確認済み] PR #5で `typecheck`、`lint`、`test`、`build`、`check` スクリプトとGitHub Actionsによる `npm run check` を導入済み。PR #6ではMVPノード定義と予備試行用クイズカタログの構造検証テストのみを追加・修正した。
- KAI-22自動検証: [確認済み] 2026-07-06に `npm ci`、`npm run typecheck`、`npm run lint`、`npm run test`、`npm run build`、`npm run check`、`npm run verify`、`git diff --check` を実行し成功した。`npm run test`では3ファイル67件が成功した。`npm ci`ではNode 20.10.0に対して一部依存がNode 22以上を要求する警告が出たが、インストール自体は成功した。
- KAI-21自動検証: [確認済み] 2026-07-06に `npm ci`、`npm run typecheck`、`npm run lint`、`npm run test`、`npm run build`、`npm run check`、`npm run verify`、`git diff --check` を実行し成功した。`npm run test`では4ファイル75件が成功した。`npm ci`ではNode 20.17.0に対して一部依存がNode 22以上等を要求する`EBADENGINE`警告が出たが、インストール自体は成功した。
- KAI-23自動検証: [確認済み] PR #12を2026-07-09に`main`へマージした後、`npm run typecheck`、`npm run lint`、`npm run test`、`npm run build`、`npm run check`、`npm run verify`を実行し成功した。`npm run test`では5ファイル99件が成功した。メモリ内の試行結果モデル、再受験可否、合格後の試行追加拒否、不正日時・時刻逆転・`attemptId`重複拒否、対象3ノードと採点関数の整合を単体テストで確認した。永続化、同意、評価ログ、KAI-24の統合検証は未実施である。
- KAI-24統合検証: [確認済み] 2026-07-09に `npm ci`、`npm run test -- src/features/quiz/pilotQuizIntegration.test.ts`、`npm run typecheck`、`npm run lint`、`npm run test`、`npm run build`、`npm run check`、`npm run verify`、`git diff --check` を実行し成功した。`npm run test`では6ファイル104件が成功した。対象3ノードについて、UI回答状態から提出、採点、試行追加、再受験制御までを横断して確認した。ブラウザ手動確認では、初回合格、不合格後再受験、回答初期化、試行番号増加、D-020代表境界値、合格後再受験導線なし、実践課題イベント、未対応ノード表示を確認した。初回PR head `dbdf6b67db7933062c82f8cf392303b106997eed`のGitHub Actions `check`はrun `29202826108`で成功した。
- KAI-24最新main再検証: [確認済み] 2026-07-13にmain `ee375b4a78915a2e760aaaef5f3c951f0ed390b6`へrebase後、対象限定テスト、`npm run typecheck`、`npm run lint`、`npm run test`、`npm run build`、`npm run verify`、`git diff --check`を実行し成功した。ブラウザでは対象3ノードの固有問題、3/3・2/3合格、1/3不合格、不合格後の回答初期化と試行2、D-020代表境界、合格後再受験導線なし、未対応ノード表示、コンソールwarn/errorなしを再確認した。
- KAI-24 main反映後検証: [確認済み] PR #17をmerge commit方式でmainへ反映し、merge commit `e947b3ddd62528b915bee11ca2bea89ac4c635b9`上でローカル検証とGitHub Actions run `29203744740`が成功した。再現可能な非プロダクションUIハーネス`manual/kai-24/index.html`もmainに存在する。KAI-24の技術的統合検証は完了したが、保存、同意、評価ログ、研究データ利用、予備試行は未実施である。
- KAI-25ローカル検証: [確認済み] 対象限定10テスト、`npm run typecheck`、`npm run lint`、全9ファイル121テスト、`npm run build`、`npm run verify`、`git diff --check`に成功した。`npm install`ではNode 20.10.0に対する既存依存の`EBADENGINE`警告が出たが、依存修復と後続検証は成功した。
- KAI-25ブラウザ確認: [確認済み] 非プロダクションハーネス`manual/kai-25/index.html`で、対象3ノードの固有タイトル・初期コード・修正後完了導線を確認した。プレビューで`html-010`の本文、`html-021`の`p > strong`、`css-011`の青色・20pxを確認した。`html-000`はエディタを表示せず未対応状態を表示し、汎用課題へフォールバックしない。コンソールwarning/errorは0件だった。
- KAI-25本番build境界: [確認済み] 手動ハーネスは通常の`src/main.tsx`から参照せず、`npm run build`の出力は通常entryの`index.html`とそのassetsだけであり、`manual/kai-25/`は本番bundleへ混入していない。
- KAI-25監査修正: [確認済み] 2026-07-15に、限定自動判定と表示確認を組み合わせる完了ゲート、コード変更・初期状態復帰時の確認解除、`html-010`のhead/body直下兄弟構造、`html-021`の直接の`p > strong`構造、`css-011`のstyle要素内p規則へ限定した判定を確認した。対象限定3ファイル18件、全10ファイル129件、typecheck、lint、build、verify、`git diff --check`に成功した。ブラウザでは代表解、誤受理ケース、表示確認前後、状態解除、CSS上書き境界、未対応ノード、console warning/errorなしを確認した。PR段階のGitHub Actions証跡は次項に記録し、main push runとは分離する。
- KAI-25 PR段階検証: [確認済み] PR head `cd56ce91e54f450dc41de661f476d0c3f7e4b68f`に対するrun `29353631105`はPR merge-refを検証した`pull_request`段階の`Check/check`で`success`だった。main push runとは分離して扱う。
- KAI-25 main反映後検証: [確認済み] PR #22をmerge commit `b134f8c6fe2612821fd2285899711806724fb27e`としてmainへ反映後、同一SHAで`npm ci`、対象限定3ファイル18件、`npm run verify`（typecheck、lint、全10ファイル129件、build）、`git diff --check`に成功した。ブラウザでは3ノードの代表解、表示確認前後、誤受理境界、コード変更・初期状態復帰時の解除、CSS上書き境界、未対応`html-000`、console warning/error 0件、通常buildへのハーネス非混入を確認した。main pushのworkflow `Check` / job `check`はrun `29354376730`で`success`だった。KAI-25はLinear上Doneだが、保存、同意、評価ログ、研究データ利用、予備試行、KAI-15全体は未完了である。
- KAI-15教材接続ローカル検証: [確認済み] 2026-07-16の監査修正後に、教材単体1ファイル6件、教材・クイズ・実践課題の対象限定9ファイル124件、`npm run typecheck`、`npm run lint`、全11ファイル135件、`npm run build`、`npm run verify`を実行し成功した。原稿と実装の表示対象内容を順序込みで照合し、段落、list item、code block、table rowの欠落が不一致になることもテストで確認した。非プロダクションハーネス`manual/kai-15/index.html`では、対象3ノードの固有教材と相互非混在、通常学習画面でのレビュー状態・状態注記・原稿パス・原稿節の非表示、未対応`html-000`の開始・完了導線なしと完了コールバック未実行、ノード切替後の導入フェーズ・スライド先頭・既定タブへの初期化、`html-010`の固有確認テストと固有実践課題への遷移を確認した。console warning/errorは0件で、通常buildには手動ハーネスが混入していない。
- KAI-15監査修正前PR段階検証: [確認済み] PR head `6ce5dda42a2a6c49c6ce48e84bc0cb61876f15ec`に対し、ActionsがcheckoutしたPR merge-refは`b920b2558c0f0f8c517ee464eb0be27086535b87`だった。`pull_request`のworkflow `Check` / job `check` / run `29476756109`は`success`であり、PR head SHAとcheckout対象のmerge-ref SHAは別の証跡として扱う。
- KAI-15最終PR段階検証: [確認済み] PR #24の最終head `6d3f6e4cfd270e38526a295208970ea70cb4ecdc`に対する`pull_request` workflow `Check` / job `check` / run `33618388057`は`success`だった。Actions checkout対象PR merge-refは`0eb620ddc27e2b0ee99c1ac94b1ddfa6fa6b36b8`であり、PR headとmerge-refを区別して記録する。CIでは全12ファイル142件、typecheck、lint、buildが成功した。annotationは`actions/checkout@v4`と`actions/setup-node@v4`に対するNode.js 20 deprecation警告1件だった。
- KAI-15原稿・キー操作検証: [確認済み] 教材原稿一致テストは本文トークンとコードトークンを区別し、原稿全体のCRLF/CRを解析前にLFへ正規化する一方、コード内部の改行、連続空白、インデントを保持する。LF版とCRLF版の同一性、コードインデント変更、段落、list item、code block、table rowの欠落を負例込みで検証する。対話要素またはその子要素では教材のグローバルショートカットを抑止し、非対話要素では左矢印、右矢印、Enterによる既存操作を維持することを単体テストで確認した。研究者本人は2026-09-02に、最終head `6d3f6e4cfd270e38526a295208970ea70cb4ecdc`を対象として、実ブラウザで通常ボタンのEnter既定動作を確認済みと明示した。この手動確認は明示された範囲に限定し、自動テストと混同しない。
- KAI-15 main反映後ローカル検証: [確認済み] PR #24を2026-09-02T10:31:21Zにmerge commit方式で`main`へ反映した。merge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`と同一のローカル`main`上で、教材・確認テスト・実践課題の対象限定10ファイル131件、`npm run verify`（typecheck、lint、全12ファイル142件、build 1718 modules transformed）、`git diff --check`に成功した。
- KAI-15 main push CI: [確認済み] merge commit `bb8b172a3726a5a2612edaac2436fdc9518a1631`を対象とする`push` workflow `Check` / job `check` / run `33619901600`（job `100214272558`）は`success`だった。全12ファイル142件、typecheck、lint、build 1718 modules transformedが成功した。annotationはNode.js 20 deprecation警告1件で、install logにはSupabase関連依存のNode 22以上要件、Recharts 2.15.4 deprecated、7 vulnerabilities（moderate 1、high 6）が表示された。依存・Node版は本作業の対象外として更新していない。
- KAI-26 main反映後ローカル検証: [確認済み] PR #27を2026-09-03T12:50:37Zにmerge commit方式で`main`へ反映した。最終PR headは`3f1dc06628e25511f7ee31ece0a3f6d609c868a2`、merge commitは`c47c807214803e2cf4f117bccf7b4e6ac245f3d7`である。同一のローカル`main`上で対象限定2ファイル30件、`npm run verify`（typecheck、lint、全14ファイル172件、build 1718 modules transformed）、`git diff --check`に成功した。
- KAI-26受入確認: [確認済み] MVP 12ノード限定・UI非依存の純粋な`routeGenerator`について、`MaxRecommendations`の整数1〜12型境界、代表3シナリオ、同一入力と入力配列順変更時の決定性、P1〜P6、全順序の同点処理、未完了前提のroute内存在と先行順序、構造化された推薦理由、版情報、復習・異常系を検証し、KAI-26の受入条件を満たすことを確認した。
- KAI-26 CI: [確認済み] 最終PR head `3f1dc06628e25511f7ee31ece0a3f6d609c868a2`に対する`pull_request` workflow `Check` / run `33717266789`と、merge commit `c47c807214803e2cf4f117bccf7b4e6ac245f3d7`に対する`push` workflow `Check` / run `33757559017`はいずれも`success`だった。
- KAI-26完了証跡同期: [確認済み] PR #28の最終head `56ad79d82ff5cc4026dbe0c5519c8299cd041291`を2026-09-03T13:39:07Zにmerge commit `3ca325b2c2738db0869d6b8e391ed09e91a13eeb`として`main`へ反映した。PR headの`pull_request` workflow `Check` / run `33758471060`と、merge commit対象の`push` workflow `Check` / run `33762334541`はいずれも`success`だった。Linear KAI-26には完了コメントを記録済みで、状態はDoneである。
- KAI-26対象外の後続状況: Dashboard・実行時フロー接続と固定推薦置換はKAI-27 / PR #30で実装・自動検証し、`main`へ反映済みである。永続化、同意、評価ログ、研究データ出力、`generatedAt`、`routeId`、全63ノード対応、参加者評価は引き続き未実装である。
- KAI-27監査指摘対応の自動検証: [確認済み] 対象commit `aafd9b142e13777eae5d48c43e1bdf14a4d4c788`で、routeGenerator関連3ファイル42件、実Dashboard描画と実行時adapterの2ファイル14件、全16ファイル186件、`npm run verify`（typecheck、lint、全186件、build 1723 modules transformed）、`git diff --check`に成功した。未診断、DG-RULE-1/2/3、K群限定、再回答、学習開始時の非再生成、完了時の再生成と重複排除、確認テスト変換、不合格と前提補完、再受験合格による解除、同一試行通知の重複排除、Dashboardの上位3件・理由・evidence・全status・warnings、未知nodeId/quizId/errorIdの中立な警告文言を自動検証した。
- KAI-27手動確認ハーネス: [確認済み] 2026-09-04にhead `4b5dc35802ae2f6972dc43a34cab8c6faa317d86`を対象として、`http://127.0.0.1:3000/manual/kai-27/`をローカルブラウザで操作した。初期状態の`insufficient-input`・`html-000`・`DIAGNOSIS_MISSING`・生成順の上位3件、DG-RULE-1/2の`html-000`、DG-RULE-3の`html-010`と`html-000` assumed、再回答、Dashboardからの学習開始時に推薦内容を再生成しないこと、不合格時の`QUIZ_FAILED`と前提補完、同一通知再送時の件数不変、合格再試行時の不合格由来推薦解除、ノード完了後の再生成、`completed`、`error`と警告表示を確認した。一連の操作後のconsole error/warningは0件だった。認証、保存、外部通信は使用しておらず、認証後の本番相当フローは未確認である。ハーネスは通常entryから参照されず、`npm run build`成果物にハーネス固有entry・表示文・試行IDが含まれないことを確認した。
- KAI-27完了イベント境界の追加検証: [確認済み] 対象commit `ca121d43bfbe58ed5dfcee1f9517e166af658115`で、routeGenerator関連3ファイル44件、全16ファイル188件、`npm run verify`（typecheck、lint、全188件、build 1723 modules transformed）、`git diff --check`に成功した。完了済みノードを再開していない単純重複完了は同一state・同一生成結果を維持し、復習開始後の完了は完了IDを一意に保ったまま進行中状態を解除し、MVPノード限定・前提順序・構造化理由を維持して決定的に再生成することを検証した。テストと手動ハーネスの確認テスト試行値は、型付きクイズデータの実値`questionSetVersion: v0.2`等を直接参照する。2026-09-04に同commitとなる作業内容を`http://127.0.0.1:3000/manual/kai-27/`で操作し、`html-000`通常完了、復習開始、復習完了、単純重複通知の順に、完了IDが1件のまま、復習開始時だけ`inProgress: html-000`、復習完了後は`inProgress: なし`、推薦順が`html-010`、`html-020`、`html-021`で安定することを確認した。console error/warningは0件で、本番buildへのハーネス固有文字列の混入もなかった。認証後の本番相当フローは引き続き未確認である。
- KAI-27完了証跡: [確認済み] PR #30の最終head `3e74f087f206fc35948e0756428554349171da68`に対する`pull_request` workflow `Check` / run `33840997363`と、merge commit `101ac22f3cb645aa0727c66a6447aeb97d98accf`に対する`push` workflow `Check` / run `33843351139`はいずれも`success`だった。PRは2026-09-04T06:11:28Zにmergedとなり、Linear KAI-27は変更前のIn ReviewからDoneへ遷移した。LinearにはPR URL、最終head、merge commit、PR CI、main CI、対象外・未確認事項を含む完了コメントを記録済みである。
- KAI-27対象外維持: [未接続] 実践課題エラー履歴、振り返り、保存、同意、評価ログ、研究データ出力、`generatedAt`、`routeId`、全63ノード対応、参加者評価は含めていない。
- KAI-28ローカルDB検証: [確認済み] Supabase CLI 2.65.5と別ポートの専用local projectを使用し、`supabase db reset --local --no-seed`で空DBからmigrationを再現した。`supabase test db`は1 file / 24 testsで成功し、anon拒否、本人SELECT/INSERT/UPDATE、他人SELECT/INSERT/UPDATE拒否、authenticated DELETE拒否、upsert後も本人1行、K群・版・DB時刻更新を確認した。`supabase db lint --local --fail-on error`はschema error 0件だった
- KAI-28 API・UI検証: [確認済み] 合成利用者A/Bだけを作成する`npm run test:diagnosis-api`で、未認証・不正token拒否、本人read/upsert、body/queryのowner指定拒否、strict validation、他人read/insert/update拒否、DELETE・anon拒否、再回答時の同一行更新、`diagnosis-k/v1`と両時刻更新、非互換版の`incomplete`応答を確認した。ローカルブラウザでは未診断時Survey、未経験時もK群3項目表示、保存障害時の全回答保持・Dashboard遷移拒否・再送可能化、復旧後の保存成功遷移、明示的再ログイン後のDG-RULE-1復元、非互換版の再診断を確認した。監査指摘対応のUI統合テストでは、取得中のDashboard非表示、recordなし・非互換版のSurvey遷移、取得失敗からの再試行・互換record復元、保存失敗時の回答保持と遷移拒否、同一回答での再送、保存成功応答のK群を既存routeGeneratorへ渡したDashboard表示を実コンポーネント境界で確認した
- KAI-28アプリ回帰検証: [確認済み] 2026-09-06の監査指摘対応後に`npm run verify`（typecheck、lint、全19 files / 210 tests、build 1724 modules transformed）と`git diff --check`に成功した。参加者データ・実在個人情報・remote Supabaseは使用していない
- KAI-28 PR段階CI: [確認済み] 最終head `bfa3e239df6a7b9c00135dde773a0b74f20ad31b`に対し、Actions checkout merge-refは`dfa490f64b96a4e98e290a6271ec956dcc341913`だった。`pull_request`のworkflow `Check` / run `33977438869`と`Supabase Diagnosis` / run `33977438906`はいずれも`success`であり、PR headとmerge-refを区別して記録する
- KAI-28 main反映後検証: [確認済み] merge commit `38782ebb55b0e37f98592d110b26d2afce20dd1d`と同一のローカル`main`上で、`npm ci`、UI統合1 file / 5 tests、`npm run verify`（typecheck、lint、全19 files / 210 tests、build 1724 modules transformed）、`git diff --check`に成功した。CLI 2.65.5と別ポートの合成データ専用local projectでは、フル構成の初回DB resetがmigration適用後の未使用Storage再起動待ちで502となったため、診断APIに不要なサービスを除外して再実行し、DB reset、pgTAP 1 file / 24 tests、DB lint schema error 0件、合成利用者A/Bの診断API統合テスト、stopに成功した。失敗した初回コマンドも成功扱いしない
- KAI-28 main Actions: [確認済み] merge commit `38782ebb55b0e37f98592d110b26d2afce20dd1d`を対象とする`push` workflow `Check` / run `33978411853`と、同じmain refを対象に手動実行した`workflow_dispatch` workflow `Supabase Diagnosis` / run `33978478230`はいずれも`success`だった。後者はフル構成でDB reset、pgTAP、DB lint、合成利用者A/Bの診断API統合テスト、常時stopを含む全stepに成功した。remote project、GitHub Secrets、参加者データ、実在個人情報は使用していない
- KAI-29学習導線UI整理: [main反映・確認済み] PR #36の最終head `8aa559b8f07a4f201cdef6b8a7ace8498cc1dd18`をmerge commit `db6f4dc017ca062db050469e07332a9977c06a4a`として`main`へ反映した。ログイン・アカウント作成の状態表示、K群3項目だけの必須診断、推薦を主導線にしたDashboard、教材・確認テスト・実践課題・振り返りの共通4段階表示、振り返り確定後の明示的な単元完了、ログイン画面へ戻る導線と保存済み診断からの推薦再生成表示を接続した。固定の週次目標、連続日数、総学習時間、実践課題の固定Lesson表示、保存・最適化・学習効果を示唆する未接続文言は表示対象から除外した
- KAI-29監査指摘対応の自動検証: [main反映・確認済み] 2026-09-06のcommit `b7509680b3eb1f5abb6cae415813ddd4560acaca`で、保存済みK群診断から`html-010`を開始し、3問クイズ、実践課題、振り返り、単元完了、`html-020`開始まで実際に状態を作るApp UI統合テストへ強化した。ログイン画面へ戻った後の同一合成利用者の再ログインで、診断再取得とDG-RULE-3による`html-010`再生成、初回診断の非表示、`completedNodeIds`、クイズ履歴、振り返り、`inProgressNodeId`の空状態、セッション進捗・テスト回数0、`unit-completed`通知の消去と`diagnosis-restored`通知を安定した識別子で確認した。対象UI 2 files / 10 tests、routeGenerator・quiz・practice 9 files / 142 tests、`npm run verify`（typecheck、lint、全19 files / 213 tests、build 1725 modules transformed）、`git diff --check`に成功し、通常production buildに`manual/kai-29/`固有entry・制御文言がないことも確認した
- KAI-29第2回監査指摘対応: [main反映・確認済み] commit `3a07eb9f8c90c3e94169bde047ed6508ff4a2373`で、再ログイン後に再生成された`html-010`から確認テストへ進み、以前の合格結果と合格済み導線がなく、問題1 / 3、未回答の選択肢4件、`試行 1 / 進捗: 33%`から開始することを直接検証した。新しい全問正解後も結果識別子が`quiz-html-010 / quiz-html-010/v0.2 / 試行1`となる。`setQuizAttemptHistory([])`だけを一時的に除去する変異確認では対象テストが期待どおり失敗し、復元後は対象UI 2 files / 10 tests、routeGenerator・quiz・practice 9 files / 142 tests、`npm run verify`（typecheck、lint、全19 files / 213 tests、build 1725 modules transformed）、`git diff --check`、production build境界確認に成功した。空DBで通常entryのsignupが前提とするKVテーブルは実装せず、調査Issue [KAI-30](https://linear.app/kai02221514/issue/KAI-30/)をBacklogに作成してKAI-29・KAI-12へ関連付けた
- KAI-29 local Supabase実APIブラウザ検証: [main反映・確認済み] remote linkのない専用一時projectを`127.0.0.1:55321`へ起動し、空DBから診断migrationを再構築した。pgTAP 1 file / 24 tests、DB lint schema error 0件、合成利用者A/Bの診断API統合に成功した。通常アプリentryで合成`.test`アカウントを作成し、ログイン、K群3項目だけの初回診断、未回答時のDashboard遷移拒否と`role=alert`、`yes / confident / structure_style`保存、DG-RULE-3、教材、3問全問正解、実践課題の限定自動判定と表示確認、振り返り、単元完了、推薦更新、`html-020`途中状態作成、ログイン画面復帰、同一利用者の再ログイン、診断だけの復元、完了・クイズ・振り返り・進行中状態の0件化を一続きに確認した。1920×1080は`scrollWidth=1920 / innerWidth=1920`、390×844は`scrollWidth=390 / innerWidth=390`で横スクロールなしだった。可視outline、教材の右矢印とEnter、読み上げ可能な保存エラー、ログイン送信中のdisabledを確認し、console warning/errorは0件だった。開発サーバーとlocal Supabaseを停止し、合成DB volumeと`.env.local`を削除した
- KAI-29 main反映後検証: [確認済み] merge commit `db6f4dc017ca062db050469e07332a9977c06a4a`と同一の専用clean worktreeで、依存未導入の初回`npm run verify`はglobal TypeScript 4.5.5を参照して失敗した。`npm ci`でlockfileどおりの依存を導入後、`npm run verify`（typecheck、lint、全19 files / 213 tests、build 1725 modules transformed）と`git diff --check`に成功した。`npm ci`ではNode 20.10.0に対する既存のengine警告、Recharts 2系deprecated、7 vulnerabilities（moderate 1、high 6）が表示されたが、依存・Node版は変更していない
- KAI-29 main Actions: [確認済み] merge commit `db6f4dc017ca062db050469e07332a9977c06a4a`を対象とする`push` workflow `Check` / run [34021470395](https://github.com/kai02221514/Weblearningtool/actions/runs/34021470395)と、同じmain refを対象に手動実行した`workflow_dispatch` workflow `Supabase Diagnosis` / run [34021577529](https://github.com/kai02221514/Weblearningtool/actions/runs/34021577529)はいずれも`success`だった。後者はDB reset、pgTAP、DB lint、合成利用者API検証、stopを含む全stepに成功した。KAI-30のKV再現性問題は未解決の独立Issueであり、解消済みと扱わない。`clientWidth`直接値、Tab移動、実ブラウザでの教材の左矢印キー操作はLowの将来確認として維持する。remote Supabase、実在個人情報、参加者データ、secret/service-role keyは使用していない
- KAI-30 KV依存調査: [調査完了・未実装] PR #38の最終head `0f9ac201c4cc5b33f96c80b273a1f445d6633328`をmerge commit `9c90855010a8a430bd5713fcb398f47714244bd3`としてmainへ反映し、main `Check` run [34024031887](https://github.com/kai02221514/Weblearningtool/actions/runs/34024031887)が成功した。現行signupがAuth user作成後にmigration未管理のKV tableへ必須書込みしてfresh環境でHTTP 500となること、signinがKV nameを優先しAuth metadataへfallbackするため表示名の正本が重複すること、localと指定remote候補のschemaが異なることを確認した。KAI-30完了時点では、Linear KAI-30をDoneとし、後続Decision Issue [KAI-31](https://linear.app/kai02221514/issue/KAI-31/)をBacklogで作成していた。当時は表示名の正本・型契約・KV廃止範囲とproject ref `znfwkrhquegvlcmugkoe`の用途・deploy許可が未決定で、schema、migration、Edge Function、frontend、remote Supabaseへ未適用だった
- KAI-31研究者判断: [仕様確定・main反映・完了証跡登録済み・未実装・remote未適用] D-023により、表示名を研究分析に使わない通常運用データ、型付き`public.profiles.display_name`を唯一の正本、emailをSupabase Authの正本とした。trim後1〜50文字、空文字・改行・制御文字拒否、Unicode・本人変更許可、Auth user削除連動、DB時刻、signup完了境界、KV廃止方針を確定した。project ref `znfwkrhquegvlcmugkoe`は合成データ専用の非本番remote検証環境とし、監査済み・明示許可済み変更だけdeploy可能とした。研究者本人はD-023とその確定契約に基づくKAI-32〜KAI-35の着手判断を指導教員から委任されており、追加の指導教員承認を開始条件としない。これはD-023の技術内容の個別承認やremote変更の包括許可を意味せず、変更ごとの研究者本人の明示許可は必須である。文書PR [#40](https://github.com/kai02221514/Weblearningtool/pull/40)のfinal head `6b36d3c03174145c42ccdec6c443db7209186a0d`をmerge commit `83dc8d4e08d29b67a249022d678e98c8b3719b58`としてmainへ反映し、Linear KAI-31へ完了証跡を登録してDoneとした。PR headでは`Check` run [34026445041](https://github.com/kai02221514/Weblearningtool/actions/runs/34026445041)と`Supabase Diagnosis` run [34026445044](https://github.com/kai02221514/Weblearningtool/actions/runs/34026445044)が成功した。mainでは同merge commitを対象とする`Check` run [34026973738](https://github.com/kai02221514/Weblearningtool/actions/runs/34026973738)の全stepが成功し、main向け`Supabase Diagnosis`は未起動である。現行コード、schema、migration、RLS、GRANT、Edge Function、frontend、remoteは変更しておらず、profilesとKV廃止は未実装、remoteは未適用である。後続はKAI-32〜KAI-35へ分離した
- KAI-32 local実装: [完了／remote未適用] PR [#42](https://github.com/kai02221514/Weblearningtool/pull/42)の最終head `525d969866e12892cfdec2997b7833c1edf20e45`を、base `7906f32778251b13cff0a6a6c6560209ec55cb37`から2026-09-06T12:42:45Zにmerge commit `9b73e4010da4dc7d6e8c5305696a08fb9a015ff8`として`main`へ反映した。PR段階の最終merge-ref `153eb01b0ca83ff4e585fe9ace19fc9e3db17830`をcheckoutした`Check` run [34032277250](https://github.com/kai02221514/Weblearningtool/actions/runs/34032277250)と`Supabase Diagnosis` run [34032277253](https://github.com/kai02221514/Weblearningtool/actions/runs/34032277253)は全step成功だった。同merge commitのclean worktreeで`npm ci`、`npm run verify`の全20 files / 232 tests、build 1726 modules、`git diff --check`に成功した。別ポートの合成データ専用local projectでは、既定DBポート競合による初回`supabase start`失敗と、未使用Storageの再起動health check 502による最初のDB reset失敗を成功扱いせず記録し、既存projectを停止せずStorageを一時除外してfresh reset、pgTAP 2 files / 94 tests、DB lint、診断/profile API統合を再実行して成功し、使用したlocal projectだけを停止した。merge commitを対象・checkoutしたmain `Check` run [34033921358](https://github.com/kai02221514/Weblearningtool/actions/runs/34033921358)と、同じmain refで手動実行した`Supabase Diagnosis` run [34034224612](https://github.com/kai02221514/Weblearningtool/actions/runs/34034224612)も全step成功だった。完了証跡PR [#43](https://github.com/kai02221514/Weblearningtool/pull/43)の最終head `9a3f93380347a93a54713d9535f88652ee801843`を2026-09-06T13:07:28Zにmerge commit `9fb625a71177c339a1c085a34de1345edca429a0`としてmainへ反映し、同SHAのmain `Check` run [34035137530](https://github.com/kai02221514/Weblearningtool/actions/runs/34035137530)も全step成功した。remote Supabaseへの接続・変更、remote secret、実在個人情報、研究参加者データの使用はない。legacy `profile:{id}`全面撤去、KV廃止、remote schema差はKAI-33へ残し、KAI-33を開始可能とする
- KAI-29検証時の失敗・部分確認: [記録済み] 最初の`supabase start`は既存の別projectが54322番を使用中だったため失敗し、既存projectを停止せず専用ポートへ分離した。専用設定の初回起動も一時configのsection配置誤りでparseに失敗し、修正後に成功した。空DBには既存Edge Functionが前提とする`kv_store_f3d88633`がmigration化されておらず、通常entryの初回signupはAuth user作成後のprofile保存でHTTP 500となったため、合成検証DBだけに同テーブルをRLS有効・policyなしで作成し、新しい合成アカウントで完走した。この一時前提はcommitしていない。限定UIテストの初回修正では問題2のaccessible name完全一致が改行差で2件失敗し、曖昧な配列位置参照へ戻さずroleと先頭文字列の一意照合に修正して再実行成功した。ブラウザ計測は`innerWidth`比較であり、指定された`documentElement.clientWidth`値の直接記録とTabキーによるフォーカス移動は未取得である。実APIの診断保存失敗・回答保持・再試行は安全な障害注入を行わず、既存App UI統合テストと合成ハーネスの証跡に限定した
- KAI-29対象外・未検証: [未接続] 学習進捗、確認テスト、実践課題、振り返り、ルート履歴の永続化、ページ更新時の認証session復元、同意、保持・撤回・削除、評価ログ、研究データ出力、remote Supabase変更は対象外である。remote Supabase、参加者データ、実在個人情報、service-role keyは使用していない
- セッション復元: [未確認] リロード後の認証状態復元は確認していない
- D-023表示名profile: [local・remote合成検証済み／main反映済み] KAI-32 / PR #42でsignup/signin/read/update、本人限定アクセス、Auth削除連動を実装し、KAI-33 / PR #45でlegacy `profile:{id}` 5項目APIとfrontend helper/typeを撤去した。KAI-34で指定remoteへ適用し、合成A/B・未認証・失敗境界とcleanupを確認した。証跡PR #47はmerge commit `732ee28e6750468c93f72ee659cb464bc7426922`としてmainへ反映済みである

[注意] 本書で「コード存在確認済み」とした項目は、コードまたは定義の存在確認に基づく。動作・受入条件の検証完了後にのみ「実装済み」へ変更する。

## 当時の次作業（D-032〜D-035適用前）

1. OQ-004、OQ-005、OQ-006は初期仕様として解消済みである。
2. KAI-34はremote適用、監査、PR #47 merge、main両検証、Linear完了証跡を完了しDoneである。
3. KAI-35はD-024のFreeプラン継続判断により、leaked-password protectionを有効化・検証する元受入条件を実行せず、未達を維持したまま研究者本人の明示判断により`Canceled`として終了した。
4. 研究判断ゲートとしてKAI-12 / OQ-009の残余を解消し、研究データ管理、同意、保存、削除、アクセス権限、評価ログを確定する。
5. KAI-13はLinear上Backlogであり、独立実装候補として扱う場合もCI必須化タイミングを確認した範囲だけ進める。
6. KAI-14はDoneでPR #20、KAI-25はDoneでPR #22、KAI-15の対象3ノード教材接続はPR #24としてmainへ反映・再検証済みである。ただしKAI-15全体、MVP 12ノード全体、実践課題エラー履歴・振り返り・永続化を含む全入力のルート接続は完了していない。
7. 予備試行は関連準備と研究者判断を確認した後に実施する。

[注意] Phase 3は仕様確定作業であり、未確定の診断重み、ルート生成優先順位、確認テスト閾値、保存項目を実装上の既定値で補完してはならない。

## KAI-33 KV廃止・remote差分整理

- 状態: [完了／remote適用はKAI-34で実施済み] 開始基準main `68f50a2784073a09c7733fc9171a94dc942da597`からbranch `refactor/kai-33-remove-legacy-kv`を作成し、PR [#45](https://github.com/kai02221514/Weblearningtool/pull/45)のfinal head `aaec41177e35cd30190b8b57ed65c4e4aafe9510`を2026-09-06T14:46:25Zにmerge commit `f7bf8c86ebae8e23c7c8ddb9aa9fbb43bf8b1246`として`main`へ反映した。完了証跡PR #46はmerge commit `22ca66d662067b639c33912e41bab3a81ee78c2d`として反映され、Linear KAI-33はDoneである
- remote read-only: project ref `znfwkrhquegvlcmugkoe`を厳密照合した。最初の正確なKV集計は合計1件（`user:` 1、`profile:` 0、その他0）だったため内容を取得せず停止した。研究者本人の削除完了連絡後、同じ集計で全区分0件を確認して再開した。remote migration、deploy、削除、更新、設定変更はCodexから実行していない
- remote差分: migration履歴は`20251204051132_create_kv_table_f3d88633`のみ、public tableはKVのみ、RLS有効・policy 0、anon/authenticated/service_roleの広いtable GRANT、PK＋同一prefix index 3件、public routine 0件だった。Edge Function `make-server-f3d88633`はACTIVE version 4、`verify_jwt=false`だった
- 実装: 起点commit `b4211f9`からfinal head `aaec41177e35cd30190b8b57ed65c4e4aafe9510`までで、remote履歴version/nameをrepositoryへ整合し、非空時に例外停止して空の場合だけKV tableをdropするmigrationをCLI `supabase migration new`で生成した。legacy `/profile`、frontend `saveProfile` / `ProfileData`、KV helper、未使用legacy `Onboarding`を撤去し、`/profile` 404とKV table不存在を回帰テストへ追加した。5項目は別の保存先へ移行していない
- local検証: `npm ci`成功。`npm run verify`はtypecheck、lint、全20 files / 232 tests、build 1726 modulesに成功した。fresh DBは4 migrationを順番に適用し、pgTAP 3 files / 95 tests、DB lint、診断API、profile/signup/signin/display-name回帰に成功した。合成KV 1件では撤去migrationがerrorで停止して行を保持し、0件ではdrop成功した
- rollback: KV最小互換table、RLS、service_role DML、単一prefix indexの逆向きmigrationをlocal確認した。初回はコマンド引用ミスでSQL実行前に失敗し、修正後に成功した。Functionのremote rollback先はversion 4 / bundle SHA-256 `9494c89b52f9e9994e7c7098bad6462dc835a2f7ce16965d52ee5ffb490a6c58`
- PR・main検証: PR段階はmerge-ref `f95437dc8c34b5e78db03a88cd1434968fa08a71`をcheckoutした`Check` run [34038608451](https://github.com/kai02221514/Weblearningtool/actions/runs/34038608451)が成功した。`Supabase Diagnosis` run [34038608454](https://github.com/kai02221514/Weblearningtool/actions/runs/34038608454)はattempt 1のlocal DB schema初期化時container exit 1を成功扱いせず、attempt 2で同merge-refの全stepが成功した。unresolved review threadは0、mergeabilityはcleanだった。merge後は同merge commitを対象・checkoutしたmain `Check` run [34040215920](https://github.com/kai02221514/Weblearningtool/actions/runs/34040215920)と手動`Supabase Diagnosis` run [34040249439](https://github.com/kai02221514/Weblearningtool/actions/runs/34040249439)が全step成功した
- KAI-34引継ぎ: `docs/operations/kai-34-remote-application-plan.md`に差分表、適用順、停止条件、rollback、合成データ検証計画を記録した。remote適用はKAI-33のLinear Done後、KAI-34の独立した監査・明示許可ゲートでのみ行う

## KAI-34 指定remote適用・統合検証

- 状態: [完了／main反映・両検証・Linear完了証跡済み] 実行基準main `22ca66d662067b639c33912e41bab3a81ee78c2d`で固定した3 migrationとFunctionだけを、研究者本人の明示許可後にproject `znfwkrhquegvlcmugkoe`へ適用した
- preflight: project health、旧migration 1件、Function version 4 / 既知hash、KVの値なし正確集計全区分0、dry-runのpending 3件だけを確認した
- 結果: migration履歴は予定した4件、public tableはRLS有効なprofilesとuser_diagnosesだけ、Functionはversion 5 / `verify_jwt=false`。RLS、operation別policy、role・column別GRANT、constraint、index、routine owner/security/EXECUTEを計画と照合した
- 統合検証: 合成A/Bでsignup、signin、表示名load/update、D-022診断save/load/update、明示的再ログイン後復元、本人成功、他人拒否、未認証・無効token拒否、owner ID拒否、legacy `/profile` 404、trigger失敗、欠損profile account拒否、Auth削除連動を確認した
- cleanup: 作成した合成Auth user、profiles、diagnosesは対象集合0件で、独立確認でもprofiles 0 / diagnoses 0だった
- Advisor: Performance 0件。Securityは意図したauthenticated SELECTへのGraphQL schema可視性警告2件と、KAI-35対象の既知leaked-password protection警告1件。重大なRLS・GRANT・Function認証境界失敗はない
- rollback: 実施していない。適用版、時刻、status別結果、Advisor分類、rollback候補の詳細は`docs/operations/kai-34-remote-application-plan.md`を正とする
- PR・main・Linear: PR [#47](https://github.com/kai02221514/Weblearningtool/pull/47)のfinal head `2070f9b3fb8ba38a395aaa44807b1ea118ab4ae6`で両CI成功、mergeability clean、未解決review thread 0件を確認し、merge commit `732ee28e6750468c93f72ee659cb464bc7426922`としてmainへ反映した。同merge commitのmain `Check` run [34044874144](https://github.com/kai02221514/Weblearningtool/actions/runs/34044874144)と手動`Supabase Diagnosis` run [34044905588](https://github.com/kai02221514/Weblearningtool/actions/runs/34044905588)は成功し、Linearへ完了証跡を記録してDoneとした
- 研究境界: 合成データ専用非本番環境の技術確認であり、参加者データ、予備試行、研究上の有効性主張へ一般化しない。新しい研究判断はなくDecision Logを更新しない。5項目、OQ-009残余、KAI-12/KAI-16、同意・保持・撤回・削除・評価ログ・参加者利用は対象外

## KAI-35 Freeプラン継続による未実施境界

- 状態: [Canceled／未実装・未検証／元受入条件未達] 2026-09-07の研究者本人の判断をD-024として記録し、当面はSupabase Freeプランを継続する。PR [#49](https://github.com/kai02221514/Weblearningtool/pull/49)のfinal head `68d109b3ea579b690a68b9f6bbd15442611b3ad9`をmerge commit `a9590c82d1222cd8dca801bb3ee916e887e8bc88`としてmainへ反映し、同SHAのmain `Check` run [34049330384](https://github.com/kai02221514/Weblearningtool/actions/runs/34049330384)成功後、Linearへ終了証跡を登録してKAI-35を`Done`ではなく`Canceled`とした。main向け`Supabase Diagnosis`は自動起動せず、独自dispatchしていない
- read-only確認: project ref `znfwkrhquegvlcmugkoe`は`ACTIVE_HEALTHY`、Organization `httvbvgmiboypecuoyqy`のplanは`free`、Security Advisorに`auth_leaked_password_protection`警告1件が存在する。KAI-34で分類済みのGraphQL schema可視性警告2件とは別件である
- 公式提供境界: 2026-09-07確認時点のSupabase公式Password securityではleaked-password protectionはPro Plan以上、PricingではFreeは「Not included」である。Auth関連changelogにこの提供境界を覆す関連breaking changeは確認していない
- Auth状態: `password_hibp_enabled`は変更していない。既知漏えいpassword拒否、妥当なpassword受付、既存利用者への影響、rollbackは実行・検証していない。Advisor警告を誤検知または解消済みと扱わない
- 非変更: Supabase plan、課金、請求、Auth config、remote、schema、migration、RLS、GRANT、Edge Function、アプリコード、テスト、依存関係、CIは変更していない。合成Auth userを含むsignup/signin実験も行っていない
- 研究境界: 指定projectは合成データ専用非本番のまま維持し、実在個人情報・研究参加者データ・本番データを投入しない。実在参加者利用、予備試行、研究データ収集または本番化の前に認証セキュリティを再判断する
- 終了境界: KAI-35の最終Linear状態は`Canceled`で確定した。Free継続期間、将来のPro移行、独自代替策、minimum length、required characters、MFA、rate limit、CAPTCHA等の追加見直しは未確定である
