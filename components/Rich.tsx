import { Fragment, type ReactNode } from 'react'

function inline(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\b_[^_\n]+_\b|\*[^*\n]+\*)/g
  let last = 0
  let match: RegExpExecArray | null
  let index = 0

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    const keyed = `${key}-${index}`
    if (token.startsWith('**')) {
      nodes.push(<strong key={keyed}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('`')) {
      nodes.push(<code key={keyed}>{token.slice(1, -1)}</code>)
    } else {
      nodes.push(<em key={keyed}>{token.slice(1, -1)}</em>)
    }
    last = match.index + token.length
    index += 1
  }

  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

type Block =
  | { kind: 'h'; text: string }
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

function splitRow(line: string): string[] {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function parse(text: string): Block[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ kind: 'h', text: trimmed.slice(4) })
      i += 1
      continue
    }

    if (trimmed.startsWith('#')) {
      const depth = Math.min(trimmed.match(/^#+/)![0].length, 4)
      blocks.push({ kind: 'h', text: trimmed.slice(depth).trim() })
      i += 1
      continue
    }

    if (trimmed === '---') {
      i += 1
      continue
    }

    if (trimmed.startsWith('|')) {
      const table: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const row = splitRow(lines[i].trim())
        if (!row.every((cell) => /^:?-{2,}:?$/.test(cell))) table.push(row)
        i += 1
      }
      if (table.length) {
        blocks.push({ kind: 'table', head: table[0], rows: table.slice(1) })
      }
      continue
    }

    if (/^[-*]\s/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*]\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, '').replace(/^\[[ x]\]\s*/i, ''))
        i += 1
      }
      blocks.push({ kind: 'ul', items })
      continue
    }

    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ kind: 'ol', items })
      continue
    }

    const paragraph: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*]\s/.test(lines[i].trim()) &&
      !/^\d+\.\s/.test(lines[i].trim())
    ) {
      paragraph.push(lines[i].trim())
      i += 1
    }
    blocks.push({ kind: 'p', lines: paragraph })
  }

  return blocks
}

export function Rich({ text }: { text: string }) {
  const blocks = parse(text)

  return (
    <div className="rich">
      {blocks.map((block, index) => {
        const key = `b${index}`
        if (block.kind === 'h') return <h3 key={key}>{inline(block.text, key)}</h3>
        if (block.kind === 'p') {
          // Models break lines inside a block (headline, subhead, bullets they
          // forgot to mark). Keep those breaks; a space makes the reply soup.
          return (
            <p key={key}>
              {block.lines.map((line, j) => (
                <Fragment key={`${key}-${j}`}>
                  {j > 0 && <br />}
                  {inline(line, `${key}-${j}`)}
                </Fragment>
              ))}
            </p>
          )
        }
        if (block.kind === 'ul') {
          return (
            <ul key={key}>
              {block.items.map((item, j) => (
                <li key={`${key}-${j}`}>{inline(item, `${key}-${j}`)}</li>
              ))}
            </ul>
          )
        }
        if (block.kind === 'ol') {
          return (
            <ol key={key}>
              {block.items.map((item, j) => (
                <li key={`${key}-${j}`}>{inline(item, `${key}-${j}`)}</li>
              ))}
            </ol>
          )
        }
        return (
          <table key={key}>
            <thead>
              <tr>
                {block.head.map((cell, j) => (
                  <th key={`${key}-h-${j}`}>{inline(cell, `${key}-h-${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, j) => (
                <tr key={`${key}-r-${j}`}>
                  {row.map((cell, k) => (
                    <td key={`${key}-r-${j}-${k}`}>{inline(cell, `${key}-r-${j}-${k}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )
      })}
    </div>
  )
}
