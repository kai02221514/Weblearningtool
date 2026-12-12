# 実験用教材 v1　ToDoと投稿フォーム

この版は後続評価の教材候補。初学者が学習時間と進行を自分で選ぶ条件はD-038に従う。到達課題は、ブラウザー内で入力し、送信ごとに1件の項目を一覧へ表示すること。簡易SNSへの応用では、タスクを投稿文に置き換える。アカウント開発、公開、通信、データベース、投稿の永続化はこの教材で扱う制作範囲に含めていない。

## 選定した単元と理由

| ID | 内容 | 選定・改訂理由 |
| --- | --- | --- |
| html-800 | 見出し・段落とHTML／CSS／JavaScriptの役割 | 旧 html-000 を採用。作る画面を読みながら構造、見た目、操作を言葉で区別する入口にした。 |
| html-810 | 文書の骨組みと入れ子 | 旧 html-010 を採用。titleとh1、headとbodyを完成例で見比べる。旧 html-020／021 からタグの閉じ方、旧 html-031 から見出しの使い分けに絞って統合した。 |
| html-840 | ul・liで一覧を作る | 旧 html-040 を採用。箇条書きの各項目が、あとでJavaScriptから追加する1件になる。番号の要る例ではolを使う。 |
| html-880 | フォーム、ラベル、入力欄、送信ボタン | 新規。入力する部品と読み取る名前を準備する。旧スコープで属性を学ぶ際のidと、FormDataのnameの違いを比較する。 |
| css-811 | クラス指定、色、余白、フォーカス | 旧 css-011 を採用。旧 css-020／060 の必要部分を統合。不足しやすいセミコロンを実践で扱い、キーボードのフォーカス表示も確認する。 |
| js-810 | DOM参照、const、null、value、textContent | 新規。HTMLのidを使って対象を見つけ、入力値と表示先を操作する。 |
| js-820 | input／click／submit、addEventListener、preventDefault | 新規。イベントの発生と関数の登録を区別。ボタンとEnterを同じフォームの送信処理につなげる。 |
| js-830 | FormData、空白の確認、安全なリスト追加 | 新規。入力取得から表示までを統合し、フォーム欄を投稿文に置き換える応用を示す。 |

リンクや画像に特化した内容、CSSの読み込み方式の比較、網羅的なセレクタやボックスモデルは旧版に置く。フォームを使ったプログラムの制作はCSSの見た目と独立して進められる。実験版では両方を学習一覧から選ぶ。

## 教材・設問の監査

- 教育者の視点では、単元目標と教材例、各3問の確認テスト、実践課題、振り返りの概念を照合した。受験単元と異なる復習先は、その先で実際に学ぶ事項に限った。修正案内は観測できる記述や操作を説明し、学習者が何を理解していないかを判定したとは扱わない。CSSの修飾は一覧表示の実装に必須の前提にしていない。
- 学習者の視点では、同じ「やること」題材と同じフォームのID・nameを繰り返し使い、何を入力し、何が見えれば成功かを各課題に示した。titleとh1、forとid、nameとvalue、イベントの発生と関数登録、空欄と空白だけの入力を区別した。送信はボタンとEnterの両方を試し、最後に入力欄のリセットと記号を含む文字列の表示を確かめる。
- 自動条件は一部のHTML構造と、課題ひな形で判断できる限定的な誤り。プレビューでの操作と見た目は学習者が完了条件を確認する。別解で判定できないコードは、エラーと断定したり修正済みとして記録したりしない。

## 実践中の誤りと推薦

| 誤り | 直接復習 | 補助復習 |
| --- | --- | --- |
| css-811 の対象2宣言間にセミコロンがない | css-811 CSS | — |
| html-880 の入力欄の name がない／taskと一致しない | html-880 フォーム | — |
| js-810 のセレクターと実践用の入力欄IDが一致しない | js-810 DOM参照 | html-880 フォーム |
| js-820 でボタンのclickなど、フォームのsubmit以外に登録している | js-820 イベント | html-880 フォーム |
| js-820 の対象送信リスナーで既定のフォーム送信を取り消していない | js-820 イベント | — |
| js-830 の FormData.get のキーと入力欄の name が一致しない | js-830 入力取得と一覧追加 | html-880 フォーム |
| js-830 の対象表示処理が入力をHTMLとして解釈する | js-830 入力取得と一覧追加 | html-840 リスト |

「条件を確認」で発生・訂正を記録し、未解消時は直接候補をP2、補助候補をP4で扱う。完了している単元も復習先に戻り得る。通常版と同じく履歴はセッション内で使う。研究用の表示イベントは既存の同意条件に従い、ひな形・自発・由来不明を区別する。参加者のコードは送信しない。

## 設定と版

`VITE_LEARNING_CURRICULUM=experiment-v1` をビルド時に指定するとこの8単元を表示する。空欄は通常版。提出モードではD-032の4単元を使う。教材は `src/data/materials/experiment-v1.json`。通常版 `src/data/materials/active.json` をそのまま保持し、異なる単元IDで進捗・振り返りを記録する。実験版のカタログ `experiment-todo/v1` は、教材 `experiment-lessons/v6`、確認テスト `quiz-<単元ID>/v1.0`、推薦対応データ `experiment-errors/v1`、振り返り `metacognition/experiment-v1` に対応する。ルートの優先規則は `route-spec/1.2`。研究用の推薦表示にはカタログと推薦データの版を記録し、履修には実際に開いた教材と問題集合の版を記録する。

`experiment-lessons/v2` では、HTML文書・リストの案内を実践と照合し、CSSのフォーカスとJavaScriptのイベントを試せるHTMLを補った。DOM参照、ボタン・Enter、安全な文字表示を試す手順をひな形とそろえた。単元ID、確認テスト、エラー対応の版は従来どおり。旧本文 `experiment-lessons/v1` はコミット `788759d4` の同じパスで参照できる。

保存を有効にする環境では、D-044の振り返りマイグレーションと実験版の登録マイグレーションの適用を先に確認する。アンケートの回答文面や研究参加・同意の設定に変更はない。同一アカウントで評価を発行済みの場合は、発行済みの回答対象が保持される。旧版の研究ログがあるアカウントを引き継ぐと、未発行のアンケートも旧版の推薦・エラーを参照する場合がある。新しい評価では旧版の研究履歴がないアカウントか分離した研究環境を使う。切り戻しは同じ実装で `VITE_LEARNING_CURRICULUM` を空欄にしてビルドし、実験版IDを読み取れない以前のビルドへの直接切り戻しを避ける。

## 教材参照

HTMLのフォームと入力欄は、label、input、buttonおよびHTML標準の制約を参照した。 [MDN Forms and buttons](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/HTML_forms)

DOM参照、イベントの種類、フォームの既定処理、文字列表示はAPIの仕様から例を作成した。 [MDN querySelector](https://developer.mozilla.org/en-US/docs/Web/API/Document/querySelector) · [MDN addEventListener](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener) · [MDN submit](https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/submit_event) · [MDN preventDefault](https://developer.mozilla.org/en-US/docs/Web/API/Event/preventDefault) · [MDN FormData.get](https://developer.mozilla.org/en-US/docs/Web/API/FormData/get) · [MDN textContent](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent)


## 教材を先に読む構成（D-050）

`experiment-lessons/v3` は、何を学ぶか、どのように働くか、コードから何が予想できるかを先に説明する。HTMLの構造、CSSの適用範囲、JavaScriptの値・イベント・表示を小さな見本で比較し、節末で理解を確かめて実践へ進む。HTML・CSS・JavaScriptのコードと動く見本は共通の教材データから生成する。テキスト形式には目次と節の区切りを設けた。直前の `experiment-lessons/v2` はコミット `fd235117` で参照できる。

実践の「条件を確認」は、課題固有の判定に加えて、HTMLタグの対応、CSSの宣言と構文、JavaScriptの構文と静的な要素参照を調べる。実行エラーは分離されたプレビューで観測できたものを表示する。復習先は当人が開始可能な単元だけを示す。基本チェックはエディタ内の案内で、保存や推薦の根拠に使うエラーの範囲はD-041と既存対応表に従う。CSSのすべての値の妥当性、動的なJavaScriptの参照先や実行されなかった経路のエラーを保証する機能ではない。 [HTML構文](https://html.spec.whatwg.org/multipage/syntax.html) · [CSS構文](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Syntax/Introduction) · [JavaScriptエラー](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Errors)


## 未経験者向けの導入と読み解き（D-051）

`experiment-lessons/v4` は、各単元の冒頭で対象と用途を言葉にし、最初のHTML教材をWebページの表示の流れから始める。コードと表示を読んだり、見本を操作して結果を確かめたりしながら、一つずつ用語を学ぶ。各単元の末尾で理由を説明し、確認テスト・実践へ進む。前版の本文・見本はコミット `34f1aaad` で参照できる。 [二つの視点による監査](beginner-materials-review.md)

## 文章の流れを整える改訂

`experiment-lessons/v5` では、8単元の説明と見本の案内を、前の文や画面で観察したことから次の仕組みを理解できる段落に整えた。学習する概念、見本コード、確認テスト、実践課題を引き継ぐ。v4の本文・見本はコミット `3e68df61` で参照できる。 [文章の調査と推敲](material-prose-review.md)

## やることリストを題材にした改稿第2稿（D-053）

`experiment-lessons/v6` は、8単元44節の目次・本文と単元末の練習を改めた。見本01〜15のコードは維持し、16〜19は入力を段落に写す、操作ごとの変化を比べる、フォームの値を取り出す、用事を一件ずつ加える順にした。テキスト形式では単元ごとの早見表から説明へ戻れる。練習の答えとJavaScriptの長い見本コードは必要なときに開いて読める。

単元と節のID、前提関係、確認テスト24問、実践8課題、推薦の対応表は維持する。実践では現在のプレビューで実行エラーを検出した場合、修正して再度動作を確認するまで完了できない。一般診断の内容を研究ログや推薦理由に追加しない。旧版の教材はコミット `fc7b0720` を参照できる。過去の履修に記録した版は書き換えない。
