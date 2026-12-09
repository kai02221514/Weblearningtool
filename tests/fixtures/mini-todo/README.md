# ミニTodoの合成試験

[mini-todo.html](./mini-todo.html) を作業ツリーからブラウザで直接開きます。固定コードの動作を確認するためのHTMLです。学習ノードや通常のビルドには登録していません。合成入力だけで試します。

フォームの `submit` に一つのリスナーを登録します。標準送信を止め、入力欄の `value` を取得し、空欄と空白だけの値を除きます。受け取った文字列を新しい一覧項目の `textContent` に設定します。入力は画面のDOMにだけ置きます。

| 操作 | 期待値 |
| --- | --- |
| `見本を読む` を入力して追加ボタンを押す | 一覧に1件表示され、入力欄が空になる |
| `資料を確認する` を入力して Enter を押す | 先の項目に続いて1件だけ表示され、入力欄が空になる |
| 空の入力欄で追加ボタンを押し、次に半角・全角の空白だけを入れて Enter を押す | どちらも項目数は2件のまま。入力を促すメッセージが表示される |
| `A < B` と `<b>見本</b>` をそれぞれ追加 | 文字列がそのまま表示され、太字要素は生成されない |
| `未追加の見本` を入力したまま再読み込み | 一覧と入力欄が空に戻る |

開始時と操作後の状態をブラウザの開発者ツールで比較します。Network で操作中のリクエストが0件、Application で Cookie・Local Storage・Session Storage・IndexedDB・Cache Storage に追加がないことを確認します。最初にファイルを開く操作と、意図的な再読み込みは操作中のリクエストから除きます。`file:` のストレージを表示できないブラウザでは、試験専用のローカルオリジンから当該ファイルだけを読み込み確認します。

通常の `npm run verify` を実行し、生成された `build/` に `mini-todo.html` がないことを確認します。HTML内のスクリプトを改訂した場合は、CSP に記載した SHA-256 を `<script>` タグ間の内容（改行とインデントを含む）から再計算します。

参考資料は MDN の [フォームの submit イベント](https://developer.mozilla.org/ja/docs/Web/API/HTMLFormElement/submit_event)、[Node.textContent](https://developer.mozilla.org/ja/docs/Web/API/Node/textContent)、[CSP の form-action](https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/form-action) です。
