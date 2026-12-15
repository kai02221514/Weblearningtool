import { useState } from 'react'
import './cssDiagram.css'

function BoxDiagram() {
  return <figure className="css-diagram">
    <figcaption>「買い物」の文字から外側までをたどる</figcaption>
    <div className="box-parts">
      <div className="box-surround" aria-hidden="true">
        <div className="box-card"><div>買い物</div></div>
      </div>
      <ul>
        <li><code>content</code> 「買い物」の表示領域</li>
        <li><code>padding</code> 内側の余白 12px</li>
        <li><code>border</code> 枠線 2px</li>
        <li><code>margin</code> 外側の余白 8px</li>
      </ul>
    </div>
    <div>見本では「買い物」の背景も水色です。ここでは内容の範囲を白で示し、枠の外の透明な余白に斜線を引きました。</div>
  </figure>
}

function AxesDiagram() {
  const [column, setColumn] = useState(false)
  return <figure className="css-diagram">
    <figcaption>並べる向きと二つの軸の関係</figcaption>
    <div className="axis-switch" role="group" aria-label="flex-direction の切り替え">
      <button type="button" aria-pressed={!column} onClick={() => setColumn(false)}>横並び（row）</button>
      <button type="button" aria-pressed={column} onClick={() => setColumn(true)}>縦並び（column）</button>
    </div>
    <div className="axis-map" aria-hidden="true">
      <span className="axis-horizontal">{column ? '交差軸' : '主軸'} →</span>
      <span className="axis-vertical">{column ? '主軸' : '交差軸'}<br />↓</span>
      <div className="axis-preview" style={{ flexDirection: column ? 'column' : 'row' }}>
        <span>追加</span>
        <span>取消</span>
      </div>
    </div>
    <div aria-live="polite" aria-atomic="true">
      {column ? '縦並びでは主軸が上下、交差軸が左右です。' : '横並びでは主軸が左右、交差軸が上下です。'}
      <div><code>justify-content: space-between</code> で「追加」は{column ? '上端' : '左端'}に、「取消」は{column ? '下端' : '右端'}に寄ります。</div>
      <div><code>align-items: center</code> で二つのボタンが{column ? '左右' : '上下'}の中央にそろいます。</div>
    </div>
  </figure>
}

export function CssDiagram({ id }: { id: string }) {
  if (id === 'space') return <BoxDiagram />
  if (id === 'axes') return <AxesDiagram />
  return null
}
