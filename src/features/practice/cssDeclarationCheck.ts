export const CSS_MISSING_SEMICOLON_ERROR_ID = 'E_CSS_SYNTAX_MISSING_SEMICOLON'

// The exercise recognises one simple style block and exactly the two taught declarations.
export function checkCssDeclarationSeparator(code: string): 'detected' | 'corrected' | 'indeterminate' {
  if (/<!--|<script\b|\/\*/i.test(code)) return 'indeterminate'
  const styles = [...code.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/gi)]
  if (styles.length !== 1) return 'indeterminate'
  const rule = /^\s*p\s*\{([^{}]*)\}\s*$/i.exec(styles[0][1])
  if (!rule) return 'indeterminate'

  const declarations = rule[1]
  const colorFirst = /^\s*color\s*:\s*blue\s*(;?)\s*font-size\s*:\s*20px\s*;?\s*$/i
  const sizeFirst = /^\s*font-size\s*:\s*20px\s*(;?)\s*color\s*:\s*blue\s*;?\s*$/i
  const match = colorFirst.exec(declarations) ?? sizeFirst.exec(declarations)
  if (!match) return 'indeterminate'
  return match[1] ? 'corrected' : 'detected'
}
