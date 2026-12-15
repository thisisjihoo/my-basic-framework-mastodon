// 글쓰기 상자의 "텍스트 효과" 버튼이 쓰는 순수 함수.
// 서버(PR #18)가 바꿔 주는 표기와 같은 기호를 넣는다.
// 굵게 **…**, 기울임 *…*, 밑줄 __…__, 취소선 ~~~…~~~, 코드 `…`, 인용 "> " 줄머리.

export type TextEffect =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'quote';

export const TEXT_EFFECTS: TextEffect[] = [
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'quote',
];

const MARKERS: Record<Exclude<TextEffect, 'quote'>, string> = {
  bold: '**',
  italic: '*',
  underline: '__',
  strike: '~~~',
  code: '`',
};

export interface TextEffectResult {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * 선택한 부분에 효과를 씌운다. 선택이 없으면 placeholder를 넣고
 * 그 글자를 선택해 둬서 바로 고쳐 쓸 수 있게 한다.
 *
 * 서버 규칙(app/lib/text_effects.rb)에 맞춘다.
 * - 기호 바로 안쪽에 공백이 있으면 효과가 안 되므로, 앞뒤 공백은 기호 밖으로 뺀다.
 * - 효과는 한 줄 안에서만 되므로, 여러 줄을 고르면 줄마다 따로 감싼다(빈 줄은 그대로).
 * - 인용은 고른 줄 전체 앞에 "> "를 붙인다. 선택 끝의 줄바꿈은 다음 줄을 끌어들이지 않는다.
 */
export function applyTextEffect(
  text: string,
  start: number,
  end: number,
  effect: TextEffect,
  placeholder: string,
): TextEffectResult {
  let from = Math.max(0, Math.min(start, end, text.length));
  let to = Math.min(text.length, Math.max(start, end));

  // 줄 단위로 고를 때(세 번 클릭 등) 따라오는 마지막 줄바꿈은 빼고 본다.
  while (to > from && text[to - 1] === '\n') to -= 1;

  if (effect === 'quote') {
    return applyQuote(text, from, to, placeholder);
  }

  // 앞뒤 공백은 기호 밖에 둔다.
  while (from < to && /\s/.test(text.charAt(from))) from += 1;
  while (to > from && /\s/.test(text.charAt(to - 1))) to -= 1;

  const marker = MARKERS[effect];

  if (from === to) {
    const next =
      text.slice(0, from) + marker + placeholder + marker + text.slice(to);
    return {
      text: next,
      selectionStart: from + marker.length,
      selectionEnd: from + marker.length + placeholder.length,
    };
  }

  const selected = text.slice(from, to);
  const wrapped = selected
    .split('\n')
    .map((line) => wrapLine(line, marker))
    .join('\n');
  const next = text.slice(0, from) + wrapped + text.slice(to);

  // 한 줄이면 기호 안쪽 글자를, 여러 줄이면 감싼 전체를 선택해 둔다.
  const singleLine = !selected.includes('\n');
  return {
    text: next,
    selectionStart: singleLine ? from + marker.length : from,
    selectionEnd: singleLine
      ? from + marker.length + selected.length
      : from + wrapped.length,
  };
}

function wrapLine(line: string, marker: string) {
  const match = /^(\s*)(.*?)(\s*)$/.exec(line);
  if (!match?.[2]) return line;
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`;
}

function applyQuote(
  text: string,
  from: number,
  to: number,
  placeholder: string,
): TextEffectResult {
  const lineStart = text.lastIndexOf('\n', from - 1) + 1;
  let lineEnd = to;

  // 선택이 없으면 커서가 있는 줄 전체를 인용한다. 빈 줄이면 예시 글을 넣는다.
  if (from === to) {
    const nextBreak = text.indexOf('\n', from);
    lineEnd = nextBreak === -1 ? text.length : nextBreak;
  }

  const selected = text.slice(lineStart, lineEnd);
  const usePlaceholder = selected.trim().length === 0;
  const body = usePlaceholder ? placeholder : selected;
  const quoted = body
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
  const next = text.slice(0, lineStart) + quoted + text.slice(lineEnd);

  return {
    text: next,
    selectionStart: lineStart + 2,
    selectionEnd: lineStart + quoted.length,
  };
}
