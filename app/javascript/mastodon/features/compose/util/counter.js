import { urlRegex } from './url_regex';

const urlPlaceholder = '$2xxxxxxxxxxxxxxxxxxxxxxx';

export function countableText(inputText) {
  return inputText
    .replace(urlRegex, urlPlaceholder)
    .replace(/(^|[^/\w])@(([a-z0-9_]+)@[a-z0-9.-]+[a-z0-9]+)/ig, '$1@$3');
}

// 커뮤 서버: 답글 맨 앞의 받는 사람 @아이디(답글 상자가 미리 넣어 주는 것)는 글자 수에 넣지 않는다.
// 같은 아이디는 한 번만 뺀다. 서버는 원글 쓴 사람과 원글에서 멘션된 사람만 빼서 더 엄격하다.
const leadingReplyMentionRegex = /^@([a-z0-9_]+)(?:\s+|$)/i;

export function withoutReplyMentions(inputText) {
  const seen = new Set();
  let rest = inputText;

  for (;;) {
    const match = leadingReplyMentionRegex.exec(rest);
    if (!match) break;

    const username = match[1].toLowerCase();
    if (seen.has(username)) break;

    seen.add(username);
    rest = rest.slice(match[0].length);
  }

  return rest;
}
