// Only the two inline conventions used in the lessons are styled.
// HTML entered as an example must remain text, even inside emphasis.
export function MaterialText({ children }: { children: string }) {
  return children.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((text, index) => {
    if (index % 2 === 0) return text
    if (text.startsWith('`')) return <code key={index} className="material-inline-code">{text.slice(1, -1)}</code>
    return <strong key={index}>{text.slice(2, -2)}</strong>
  })
}
