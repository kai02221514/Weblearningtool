# Web Learning Tool

プログラミング初学者向けの個別ルート提示学習モデルを検証する研究MVPです。元のFigmaプロジェクトは <https://www.figma.com/design/F16zQGxYolIMdeeIVAUpfz/Web-Learning-Tool> です。

## Research Source of Truth

研究仕様の正本は `docs/research/` 配下です。コードは現在の実装状態を示す確認材料であり、研究仕様の正解とはみなしません。

矛盾がある場合は、`docs/research/09-decision-log.md` の最新有効Decisionを優先し、D-019の対象別正本と参照原則に従って解釈します。D-019はD-010の正本原則を具体化する有効なDecisionです。

作業前に次を確認してください。

- `AGENTS.md`
- `docs/research/09-decision-log.md`
- `docs/operations/codex-workflow.md`
- `docs/operations/ai-research-development-roadmap.md`
- `docs/README.md`
- `docs/research/10-handover.md`

## Running the Code

別PCの新規クローンから、Docker上の合成専用DBで通常アプリ `/` を起動する場合は、[合成専用ローカルDBで通常アプリを起動する](docs/operations/supabase-setup.md#合成専用ローカルdbで通常アプリを起動する)を参照してください。

CIと同じ Node.js 24.x を使います。`node --version` で確認してから、依存関係とローカル設定ファイルを準備します。

```bash
npm ci
```

`.env.local` がない初回だけ、`.env.example` をコピーして作成します。既存の `.env.local` はコピーで上書きしません。

[Supabaseのローカル設定](docs/operations/supabase-setup.md#ローカル設定)に従い、`.env.local` に接続先URLと公開用キーを設定してから `npm run dev` を実行します。表示されたURLの `/` が通常アプリの入口です。合成データを使う場合は、下記の提出版デモを参照してください。

## Verification

### 提出版デモ（D-032）

CIと同じ Node.js 24.x を使用する（`node --version` で確認）。依存関係を `npm ci` で準備し、デモ専用のダミー値で開発サーバーを起動する。

```sh
VITE_SUPABASE_URL=https://synthetic.invalid VITE_SUPABASE_PUBLISHABLE_KEY=synthetic-only npm run dev -- --host 127.0.0.1 --no-open
```

表示されたローカルURLの `/manual/kai-29/?submission=1` を開き、例示用アドレス `synthetic@example.invalid` と任意の入力用パスワードでログインする。この入口は合成応答をメモリ内で返す。ログイン→診断→教材→各3問の確認テスト→実践課題の順に、HTML基礎4単元を進められる。入れ子構造の実践課題では、ひな形のまま条件を確認してから「推薦を確認する」を押すと、復習理由を確認できる。

再現用の自動検証は `npm run verify`。合成比較に絞る場合は `npm test -- src/features/route/submissionEvaluation.test.ts`。ケースと主張の範囲は [評価計画](docs/research/05-evaluation-plan.md) を参照する。

MVP 12単元を通しで確認する場合は、同じ合成デモをクエリなしの `/manual/kai-29/` で開く。各単元の教材・確認テスト・実践課題・振り返りを経て、学習一覧で前提の解除・完了・復習を確認できる。追加7単元の実践課題は画面上の条件を見て自己確認する。

診断保存の失敗や診断の初期化を検証するときだけ `/manual/kai-29/?debug=1` を使う。

現在の検証入口は次の通りです。

```bash
npm run typecheck
npm run lint
npm run test
npm run verify
```

`verify` は `check` を実行します。`check` は `typecheck`、`lint`、`test`、`build` をまとめて実行します。

## Codex Workflow

Codexでの作業はIssue単位で行い、未確定の研究仕様を実装者判断で補完しないでください。詳細は `docs/operations/codex-workflow.md` を参照してください。

Git/GitHub運用では、デフォルトブランチへの直接作業を禁止し、ブランチ名、コミット形式、Pull Request作成手順を `docs/development/git-workflow.md` に従って統一してください。
