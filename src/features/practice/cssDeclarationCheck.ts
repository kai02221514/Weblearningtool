export const CSS_MISSING_SEMICOLON_ERROR_ID = 'E_CSS_SYNTAX_MISSING_SEMICOLON'

// The exercise recognises one simple style block and exactly the two taught declarations.
export function checkCssDeclarationSeparator(code: string): 'detected' | 'corrected' | 'indeterminate' {
  if (/<!--|<script\b|\/\*/i.test(code)) return 'indeterminate'
  // Limit recognition to a real style element in the exercise's simple document head.
  // Text resembling a style tag in an attribute, title or example is not a stylesheet.
  const document = /^\s*(?:<!doctype\s+html\s*>\s*)?<html\s*>\s*<head\s*>\s*(?:<title\s*>[^<]*<\/title>\s*)?<style\s*>([^<]*)<\/style>\s*<\/head>\s*<body\s*>[\s\S]*<\/body>\s*<\/html>\s*$/i.exec(code)
  if (!document || [...code.matchAll(/<style\b/gi)].length !== 1) return 'indeterminate'
  const rule = /^\s*p\s*\{([^{}]*)\}\s*$/i.exec(document[1])
  if (!rule) return 'indeterminate'

  const declarations = rule[1]
  const colorFirst = /^\s*color\s*:\s*blue\s*(;?)\s*font-size\s*:\s*20px\s*;?\s*$/i
  const sizeFirst = /^\s*font-size\s*:\s*20px\s*(;?)\s*color\s*:\s*blue\s*;?\s*$/i
  const match = colorFirst.exec(declarations) ?? sizeFirst.exec(declarations)
  if (!match) return 'indeterminate'
  return match[1] ? 'corrected' : 'detected'
}
