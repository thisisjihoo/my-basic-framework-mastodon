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
 */
export function applyTextEffect(
  text: string,
  start: number,
  end: number,
  effect: TextEffect,
  placeholder: string,
): TextEffectResult {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));

  if (effect === 'quote') {
    const lineStart = text.lastIndexOf('\n', from - 1) + 1;
    const selected = text.slice(lineStart, to);
    const body = selected.length > 0 ? selected : placeholder;
    const quoted = body
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    const next = text.slice(0, lineStart) + quoted + text.slice(to);

    return {
      text: next,
      selectionStart: lineStart + 2,
      selectionEnd: lineStart + quoted.length,
    };
  }

  const marker = MARKERS[effect];
  const selected = text.slice(from, to);
  const body = selected.length > 0 ? selected : placeholder;
  const next = text.slice(0, from) + marker + body + marker + text.slice(to);

  return {
    text: next,
    selectionStart: from + marker.length,
    selectionEnd: from + marker.length + body.length,
  };
}
