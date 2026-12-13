// Only the two inline conventions used in the lessons are styled.
// HTML entered as an example must remain text, even inside emphasis.
export function MaterialText({ children }: { children: string }) {
  return children.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((text, index) => {
    if (index % 2 === 0) return text
    if (text.startsWith('`')) return <code key={index} className="material-inline-code">{text.slice(1, -1)}</code>
    return <strong key={index}>{text.slice(2, -2)}</strong>
  })
}

export function MaterialCode({ language, children, excerpt = false, lines, highlight }: {
  language: string
  children: string
  excerpt?: boolean
  lines?: string
  highlight?: { first: number; last: number }
}) {
  const linesOfCode = children.split('\n')
  const content = highlight ? linesOfCode.map((line, index) => {
    const inRange = index + 1 >= highlight.first && index + 1 <= highlight.last
    return (
      <span key={index}>
        {inRange ? <mark>{line}</mark> : line}
        {index < linesOfCode.length - 1 && '\n'}
      </span>
    )
  }) : children

  return (
    <div className="material-example-code">
      <p>{language}{lines && <span>{lines}</span>}</p>
      <pre tabIndex={0} aria-label={language + (excerpt ? ' の抜粋' : ' のコード')}>
        <code>{content}</code>
      </pre>
    </div>
  )
}
