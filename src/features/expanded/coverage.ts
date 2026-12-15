// Source order follows the original list. Quiz numbers are 1-based.
export const requirements = [
  { subject: 'HTML', label: '基本タグ', outcome: '見出し、段落、一覧をタグで書き分ける', activities: ['tags', 'list'], chapter: 2, question: 1 },
  { subject: 'HTML', label: 'フォーム', outcome: '入力した値に名前を付け、送信前に空欄を見つける', activities: ['form'], chapter: 4, question: 3 },
  { subject: 'HTML', label: 'id', outcome: 'ラベルを押したときに移る入力欄を指定する', activities: ['id'], chapter: 4, question: 1 },
  { subject: 'HTML', label: 'class', outcome: '複数の項目に共通の目印を付ける', activities: ['class'], chapter: 3, question: 3 },
  { subject: 'CSS', label: 'セレクタ', outcome: '色を変える項目だけを選ぶ', activities: ['select'], chapter: 5, question: 1 },
  { subject: 'CSS', label: 'ボックスモデル', outcome: '枠の内外の余白を変え、全体の幅をそろえる', activities: ['space', 'width'], chapter: 5, question: 2 },
  { subject: 'CSS', label: 'Flexbox', outcome: 'ボタンの向き、間隔、位置を決める', activities: ['flex', 'axes'], chapter: 6, question: 2 },
  { subject: 'JavaScript', label: '基本文法', outcome: '型を変換し、条件分岐と繰り返しの結果を読む', activities: ['types', 'branch', 'repeat'], chapter: 7, question: 2 },
  { subject: 'JavaScript', label: '関数', outcome: '引数を渡し、戻り値を画面に表示する', activities: ['function'], chapter: 8, question: 2 },
  { subject: 'JavaScript', label: '配列', outcome: '用事を順に保存し、一件ずつ一覧に並べる', activities: ['array', 'push', 'each', 'render'], chapter: 10, question: 2 },
  { subject: 'JavaScript', label: 'オブジェクト', outcome: '名前と完了状態をまとめ、必要な値だけを変える', activities: ['object', 'update'], chapter: 8, question: 3 },
] as const
